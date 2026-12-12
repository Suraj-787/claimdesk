"""SLA job (B5): reminders, auto-close and breach alerts.

run_sla(now) is pure scheduling logic against the database: it takes an
explicit `now` so the judges' script (and tests) can freeze time.
The 5-minute background thread in app.py calls it with the real clock.

Per claim, at most one action per run, checked in order S1 → S2 → S3.
"""

import json
from datetime import datetime, timedelta

from . import db

REMINDER_LIMIT = 3
REMINDER_AFTER = timedelta(hours=72)
AUTO_CLOSE_AFTER = timedelta(days=15)
BREACH_AFTER = timedelta(hours=48)


def sla_alert_interval(alerts_sent: int) -> timedelta:
    """PO answer (S3 only): alerts back off exponentially — 48h, 96h, 192h
    since the last alert. A breached claim STAYS breached; this only decides
    when the next alert goes out."""
    return timedelta(hours=48 * (2 ** alerts_sent))


def _parse(s: str) -> datetime:
    return datetime.fromisoformat(s)


def run_sla(now: str | datetime, conn=None) -> list[dict]:
    """Apply S1/S2/S3 to every claim as of `now`. Returns the actions taken."""
    own_conn = conn is None
    conn = conn or db.get_conn()
    now_dt = _parse(now) if isinstance(now, str) else now
    now_s = now_dt.isoformat() if isinstance(now_dt, datetime) else str(now)

    actions = []
    for row in conn.execute("SELECT * FROM claims").fetchall():
        cid, status = row["claim_id"], row["status"]

        # S1: nudge for missing documents, up to 3 reminders, 72h apart.
        if (status == "DOCS_PENDING" and row["reminders_sent"] < REMINDER_LIMIT):
            base = row["last_reminder_at"] or row["status_updated_at"]
            if now_dt - _parse(base) >= REMINDER_AFTER:
                conn.execute("UPDATE claims SET reminders_sent = reminders_sent + 1, last_reminder_at = ? WHERE claim_id = ?",
                             (now_s, cid))
                _outbox(conn, cid, "customer", "REMINDER", now_s)
                _audit(conn, cid, "SLA_JOB", f"S1: reminder {row['reminders_sent'] + 1} of {REMINDER_LIMIT} sent", now_s)
                actions.append({"claim_id": cid, "action": "REMINDER_SENT"})
                continue

        # S2: three reminders and 15 days stuck → close it automatically.
        if (status == "DOCS_PENDING" and row["reminders_sent"] >= REMINDER_LIMIT
                and now_dt - _parse(row["status_updated_at"]) >= AUTO_CLOSE_AFTER):
            conn.execute("UPDATE claims SET status = 'AUTO_CLOSED', status_updated_at = ? WHERE claim_id = ?",
                         (now_s, cid))
            _outbox(conn, cid, "customer", "AUTO_CLOSED", now_s)
            _audit(conn, cid, "SLA_JOB", "S2: auto-closed after 3 reminders and 15 days in DOCS_PENDING",
                   now_s, from_status="DOCS_PENDING", to_status="AUTO_CLOSED")
            actions.append({"claim_id": cid, "action": "AUTO_CLOSED"})
            continue

        # S3: review queue breaching the 48h SLA. Backoff decides when the
        # next alert is due; after 2 alerts it escalates to the manager.
        if status in ("MANUAL_REVIEW", "SENIOR_REVIEW"):
            breached = now_dt - _parse(row["status_updated_at"]) > BREACH_AFTER
            alert_due = (row["last_sla_alert_at"] is None
                         or now_dt - _parse(row["last_sla_alert_at"]) > sla_alert_interval(row["sla_alerts_sent"]))
            if breached and alert_due:
                to_role = "ops_lead" if row["sla_alerts_sent"] < 2 else "claims_manager"
                conn.execute("UPDATE claims SET sla_alerts_sent = sla_alerts_sent + 1, last_sla_alert_at = ? WHERE claim_id = ?",
                             (now_s, cid))
                _outbox(conn, cid, to_role, "SLA_BREACH", now_s)
                nth = row["sla_alerts_sent"] + 1
                _audit(conn, cid, "SLA_JOB",
                       f"S3: SLA breach alert {nth} sent ({now_dt - _parse(row['status_updated_at'])} in {status}) → {to_role}",
                       now_s)
                actions.append({"claim_id": cid, "action": "SLA_BREACH"})

    if own_conn:
        conn.commit()
        conn.close()
    return actions


def _outbox(conn, claim_id: str, to_role: str, template: str, at: str) -> None:
    conn.execute("INSERT INTO outbox (claim_id, to_role, template, payload_json, created_at) VALUES (?,?,?,?,?)",
                 (claim_id, to_role, template, json.dumps({}), at))


def _audit(conn, claim_id: str, actor: str, note: str, at: str,
           from_status: str | None = None, to_status: str | None = None) -> None:
    conn.execute("INSERT INTO audit_log (claim_id, actor, action, from_status, to_status, note, at) VALUES (?,?,?,?,?,?,?)",
                 (claim_id, actor, "SLA_ACTION", from_status, to_status, note, at))
