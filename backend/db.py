"""Database setup for ClaimDesk: tables, seeding, reset.

SQLite is used as a single file owned by the backend.
Timestamps are naive IST strings, stored as TEXT so they sort correctly.
"""

import json
import os
import sqlite3

DB_PATH = os.path.join(os.path.dirname(__file__), "claimdesk.db")
DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")

SCHEMA = """
CREATE TABLE IF NOT EXISTS policies (
    policy_no TEXT PRIMARY KEY,
    holder_first_name TEXT NOT NULL,
    city TEXT NOT NULL,
    vehicle_json TEXT NOT NULL,          -- make_model, reg_no, first_registration_date
    idv_inr INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    zero_dep_addon INTEGER NOT NULL,     -- 0/1
    ncb_percent INTEGER NOT NULL,
    base_od_premium_inr INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS garages (
    garage_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    network INTEGER NOT NULL             -- 0/1, network garage = cashless eligible
);

CREATE TABLE IF NOT EXISTS claims (
    claim_id TEXT PRIMARY KEY,
    policy_no TEXT NOT NULL REFERENCES policies(policy_no),
    claim_type TEXT NOT NULL,            -- accident | theft | flood | glass
    incident_date TEXT NOT NULL,         -- YYYY-MM-DD
    reported_at TEXT NOT NULL,           -- IST, no timezone suffix
    garage_id TEXT NOT NULL REFERENCES garages(garage_id),
    description TEXT NOT NULL,
    declarations_json TEXT NOT NULL,     -- licence / alcohol / commercial / cause
    documents_submitted_json TEXT NOT NULL,
    estimate_json TEXT NOT NULL,         -- list of {item, part_type, amount_inr}
    status TEXT NOT NULL,                -- incl. WITHDRAWN
    status_updated_at TEXT NOT NULL,
    reminders_sent INTEGER NOT NULL DEFAULT 0,
    last_reminder_at TEXT,
    approved_amount_inr INTEGER,         -- set once approved/settled
    estimated_payable_inr INTEGER,       -- computed by the rules engine; NULL on seeds
    decision_json TEXT,                  -- rule id, reason, per-line breakdown; NULL on seeds
    sla_alerts_sent INTEGER NOT NULL DEFAULT 0,
    last_sla_alert_at TEXT
);

CREATE TABLE IF NOT EXISTS claim_flags (
    claim_id TEXT NOT NULL REFERENCES claims(claim_id),
    flag TEXT NOT NULL,
    PRIMARY KEY (claim_id, flag)
);

CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL REFERENCES claims(claim_id),
    actor TEXT NOT NULL,                 -- "customer" | "ops:Suraj" | "system"
    action TEXT NOT NULL,                -- STATUS_CHANGE | NOTE | PAYOUT_OVERRIDE | ...
    from_status TEXT,
    to_status TEXT,
    note TEXT,                           -- mandatory for payout overrides
    at TEXT NOT NULL                     -- IST, no timezone suffix
);

CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL REFERENCES claims(claim_id),
    to_role TEXT NOT NULL,               -- customer | ops_lead | claims_manager
    template TEXT NOT NULL,              -- ACK | DOCS_MISSING | APPROVED | ...
    payload_json TEXT NOT NULL,          -- amounts, doc lists, etc.
    created_at TEXT NOT NULL
);
"""


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    """Create tables and seed from data/ only if the DB is empty."""
    conn = get_conn()
    conn.executescript(SCHEMA)
    count = conn.execute("SELECT COUNT(*) FROM policies").fetchone()[0]
    if count == 0:
        _seed(conn)
    conn.commit()
    conn.close()


def _load(name: str):
    with open(os.path.join(DATA_DIR, name), encoding="utf-8") as f:
        return json.load(f)


def _seed(conn: sqlite3.Connection) -> None:
    """Load policies, garages and seed claims exactly as they are in data/."""
    for p in _load("policies.json")["policies"]:
        conn.execute(
            "INSERT INTO policies VALUES (?,?,?,?,?,?,?,?,?,?)",
            (
                p["policy_no"], p["holder_first_name"], p["city"],
                json.dumps(p["vehicle"]), p["idv_inr"], p["start_date"], p["end_date"],
                int(p["zero_dep_addon"]), p["ncb_percent"], p["base_od_premium_inr"],
            ),
        )
    for g in _load("garages.json")["garages"]:
        conn.execute(
            "INSERT INTO garages VALUES (?,?,?,?)",
            (g["garage_id"], g["name"], g["city"], int(g["network"])),
        )
    for c in _load("seed_claims.json")["claims"]:
        conn.execute(
            """INSERT INTO claims (
                   claim_id, policy_no, claim_type, incident_date, reported_at,
                   garage_id, description, declarations_json, documents_submitted_json,
                   estimate_json, status, status_updated_at, reminders_sent,
                   last_reminder_at, approved_amount_inr
               ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                c["claim_id"], c["policy_no"], c["claim_type"], c["incident_date"],
                c["reported_at"], c["garage_id"], c["description"],
                json.dumps(c["declarations"]), json.dumps(c["documents_submitted"]),
                json.dumps(c["estimate"]), c["status"], c["status_updated_at"],
                c["reminders_sent"], c["last_reminder_at"], c.get("approved_amount_inr"),
            ),
        )


def reset_db() -> None:
    """Wipe claims, flags, audit and outbox, then reseed exactly from seed_claims.json.

    Policies and garages are reference data; they are cleared and reloaded too so the
    database is reproducible from data/ alone. Nothing survives a reset.
    """
    conn = get_conn()
    for table in ("claim_flags", "outbox", "audit_log", "claims", "garages", "policies"):
        conn.execute(f"DELETE FROM {table}")
    _seed(conn)
    conn.commit()
    conn.close()
