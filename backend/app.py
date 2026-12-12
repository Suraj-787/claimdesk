"""ClaimDesk FastAPI app: read endpoints, reset, and a stub claim filing endpoint.

The Level 2 rules engine is not built yet, so POST /api/claims only echoes
a TODO. Timestamps are naive IST strings; SLA math is done in Python.
"""

import json
import sqlite3
from datetime import datetime, timedelta

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import db

app = FastAPI(title="ClaimDesk")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",  # customer app
        "http://localhost:3001",  # ops app
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    db.init_db()


def row_to_claim(row: sqlite3.Row, conn: sqlite3.Connection) -> dict:
    """Turn a claim row into the API shape, with flags from the child table."""
    flags = [
        r["flag"]
        for r in conn.execute(
            "SELECT flag FROM claim_flags WHERE claim_id = ? ORDER BY flag", (row["claim_id"],)
        )
    ]
    return {
        "claim_id": row["claim_id"],
        "policy_no": row["policy_no"],
        "claim_type": row["claim_type"],
        "incident_date": row["incident_date"],
        "reported_at": row["reported_at"],
        "garage_id": row["garage_id"],
        "description": row["description"],
        "declarations": json.loads(row["declarations_json"]),
        "documents_submitted": json.loads(row["documents_submitted_json"]),
        "estimate": json.loads(row["estimate_json"]),
        "status": row["status"],
        "status_updated_at": row["status_updated_at"],
        "reminders_sent": row["reminders_sent"],
        "last_reminder_at": row["last_reminder_at"],
        "approved_amount_inr": row["approved_amount_inr"],
        # Queue display rule: approved amount if present, else the engine estimate.
        "displayed_payout_inr": row["approved_amount_inr"] or row["estimated_payable_inr"],
        "estimated_payable_inr": row["estimated_payable_inr"],
        "decision": json.loads(row["decision_json"]) if row["decision_json"] else None,
        "sla_alerts_sent": row["sla_alerts_sent"],
        "last_sla_alert_at": row["last_sla_alert_at"],
        "flags": flags,
    }


def sla_alert_cutoff(alerts_sent: int) -> timedelta:
    """PO answer: alert at 48h, then exponential backoff since the last alert."""
    return timedelta(hours=48 * (2 ** alerts_sent))  # 48h, 96h, 192h ...


def now_ist() -> datetime:
    """The brief's clock is IST; data timestamps carry no suffix, so parse naively."""
    return datetime.now()


def is_sla_breach(row: sqlite3.Row, now: datetime) -> bool:
    """SLA breach is derived, not stored.

    S3 (48h after status_updated_at) escalates via backoff: each already-sent
    alert doubles the wait before the next one is due.
    """
    if row["status"] not in ("MANUAL_REVIEW", "SENIOR_REVIEW"):
        return False
    since_update = now - datetime.fromisoformat(row["status_updated_at"])
    if row["last_sla_alert_at"] is None:
        return since_update > sla_alert_cutoff(row["sla_alerts_sent"])
    since_alert = now - datetime.fromisoformat(row["last_sla_alert_at"])
    return since_alert > sla_alert_cutoff(row["sla_alerts_sent"])


@app.get("/api/claims")
def list_claims(
    status: str | None = None,
    flag: str | None = None,
    sla_breach: bool | None = None,
    sort: str = "age",
) -> dict:
    """Ops queue: filter by status, flag or SLA breach; sort by claim age (default)."""
    conn = db.get_conn()
    query = "SELECT * FROM claims"
    where, params = [], []
    if status:
        where.append("status = ?")
        params.append(status)
    if flag:
        where.append(
            "claim_id IN (SELECT claim_id FROM claim_flags WHERE flag = ?)"
        )
        params.append(flag)
    if where:
        query += " WHERE " + " AND ".join(where)
    query += " ORDER BY reported_at" if sort == "age" else " ORDER BY claim_id"
    rows = conn.execute(query, params).fetchall()

    now = now_ist()
    breaches = {r["claim_id"]: is_sla_breach(r, now) for r in rows}
    claims = [c for c in (row_to_claim(r, conn) for r in rows)]
    if sla_breach is not None:
        claims = [c for c in claims if breaches[c["claim_id"]] == sla_breach]
    conn.close()
    return {"claims": claims}


@app.get("/api/claims/{claim_id}")
def get_claim(claim_id: str) -> dict:
    """Claim detail: everything in the queue row plus the audit history."""
    conn = db.get_conn()
    row = conn.execute("SELECT * FROM claims WHERE claim_id = ?", (claim_id,)).fetchone()
    if row is None:
        conn.close()
        raise HTTPException(status_code=404, detail="Claim not found")
    claim = row_to_claim(row, conn)
    claim["audit_log"] = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM audit_log WHERE claim_id = ? ORDER BY at", (claim_id,)
        )
    ]
    conn.close()
    return claim


@app.get("/api/policies/{policy_no}")
def get_policy(policy_no: str) -> dict:
    conn = db.get_conn()
    row = conn.execute("SELECT * FROM policies WHERE policy_no = ?", (policy_no,)).fetchone()
    conn.close()
    if row is None:
        raise HTTPException(status_code=404, detail="Policy not found")
    vehicle = json.loads(row["vehicle_json"])
    return {
        "policy_no": row["policy_no"],
        "holder_first_name": row["holder_first_name"],
        "city": row["city"],
        "vehicle": vehicle,
        "idv_inr": row["idv_inr"],
        "start_date": row["start_date"],
        "end_date": row["end_date"],
        "zero_dep_addon": bool(row["zero_dep_addon"]),
        "ncb_percent": row["ncb_percent"],
        "base_od_premium_inr": row["base_od_premium_inr"],
    }


@app.get("/api/garages")
def list_garages() -> dict:
    conn = db.get_conn()
    rows = conn.execute("SELECT * FROM garages ORDER BY garage_id").fetchall()
    conn.close()
    return {
        "garages": [
            {
                "garage_id": r["garage_id"],
                "name": r["name"],
                "city": r["city"],
                "network": bool(r["network"]),
            }
            for r in rows
        ]
    }


class ResetBody(BaseModel):
    pass  # contract sends {}; nothing to read


@app.post("/api/admin/reset")
def admin_reset(body: ResetBody) -> dict:
    db.reset_db()
    return {"status": "reset"}


class NewClaim(BaseModel):
    claim_id: str
    policy_no: str
    claim_type: str
    incident_date: str
    reported_at: str
    garage_id: str
    description: str
    declarations: dict
    documents_submitted: list[str]
    estimate: list[dict]


@app.post("/api/claims")
def create_claim(claim: NewClaim) -> dict:
    """Stub: the Level 2 rules engine (R1-R8, flags, payout, outbox) goes here."""
    raise HTTPException(status_code=501, detail="Rules engine not implemented yet")
