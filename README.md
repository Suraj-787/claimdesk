# ClaimDesk

"Know before you claim." A car-insurance claims product: the customer sees their estimated payout — depreciation, deductible, NCB at stake — **before** submitting, and the claims handler sees exactly which rule decided every claim. No black box.

## Run it (3 commands or fewer)

```bash
npm install                # one-time: installs concurrently (runs everything below)
npm run setup              # one-time: venv + pip install + npm install in both apps
npm start                  # backend :8000 + customer :3000 + ops :3001 together (no venv activation needed)
```

Then open **http://localhost:3000** (customer) or **http://localhost:3001** (ops). Judges: `python3 check_practice.py http://localhost:8000` → 7/7.

## Architecture

```mermaid
flowchart LR
  C[Customer app :3000] -->|REST/JSON| B[Backend API :8000]
  O[Ops app :3001] -->|REST/JSON| B
  subgraph B[Backend API :8000]
    E[Rules engine\npure Python, no LLM]
    S[SLA job\n5-min thread + on demand]
    X[(Outbox\nnotifications)]
    A[Reviewer copilot\nLLM + read-only tools]
  end
  A -->|reads only| E
  B --> D[(SQLite\nbackend/claimdesk.db)]
```

| Part | Port | What it is |
|---|---|---|
| Customer app | 3000 | Mobile-first filing + tracking (Vite + React + Tailwind) |
| Ops app | 3001 | Claims queue, decision detail, actions (Vite + React + Tailwind) |
| Backend API | 8000 | FastAPI; rules engine, SLA job and outbox live inside it |
| SQLite | — | One file (`backend/claimdesk.db`) owned by the backend; IST timestamps, no suffix |

## How the engine decides

Plain Python in `backend/engine.py` — **no LLM calls**, one small pure function per rule, all deterministic and testable:

1. **Payout first.** Per-line depreciation (part-type table; metal by car age in full months; unknown part types → 0%), theft = IDV − ₹1,000, subtract the ₹1,000 deductible, clamp to [0, IDV], round half-up once at the end. Zero-dep applies only while the policy has < 2 approved claims in its policy year (counted at filing time).
2. **Flags.** EARLY_CLAIM, LATE_INTIMATION, DUPLICATE_SUSPECTED (same policy, ≤ 3 days, inclusive), TOTAL_LOSS_CANDIDATE, HIGH_VALUE, ZERO_DEP_EXHAUSTED.
3. **Triage, first match wins: R1** policy inactive → **R2** exclusion → **R3** docs missing → **R4** theft/total-loss/high-value → senior review → **R5** early/late/duplicate → manual review → **R6** payout < NCB at stake → customer decides → **R7** ≤ ₹25,000 at a network garage → fast track → **R8** anything else → manual review. R1/R2 force payout to 0; only a human confirmation ever tells the customer about a rejection.

## API documentation

Base URL: `http://localhost:8000` · All timestamps are IST, no timezone suffix.

### The judges' contract endpoints

### POST /api/admin/reset
- What it does: wipes claims, flags, audit log and outbox, then reseeds exactly from `data/seed_claims.json`.
- Request body: `{}`
- Response: `{"status": "reset"}`
- Example:
```bash
curl -X POST http://localhost:8000/api/admin/reset -H 'Content-Type: application/json' -d '{}'
```

### POST /api/claims
- What it does: runs the rules engine on a new claim, persists it with its decision, writes flags, outbox messages and an audit entry, and returns the triage result.
- Request body: same shape as `data/practice_claims.json`. `claim_id` optional (auto-generated CL-xxxx), `reported_at` optional (backend stamps IST). Loose: unknown fields/part types don't cause errors.
- Response: the five contract fields plus `rule_id` and `reason`.
- Example:
```bash
curl -X POST http://localhost:8000/api/claims -H 'Content-Type: application/json' -d '{
  "claim_id": "PC-1",
  "policy_no": "MP-1006",
  "claim_type": "accident",
  "incident_date": "2026-12-01",
  "reported_at": "2026-12-01T20:00:00",
  "garage_id": "G-01",
  "description": "Reversed into a pole; rear bumper cracked.",
  "declarations": {"driver_had_valid_licence": true, "alcohol_involved": false,
                    "commercial_use": false, "cause": "collision"},
  "documents_submitted": ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
  "estimate": [{"item": "Rear bumper", "part_type": "plastic", "amount_inr": 7000},
                {"item": "Paint", "part_type": "paint", "amount_inr": 3000},
                {"item": "Labour", "part_type": "labour", "amount_inr": 2000}]
}'
```
```json
{"claim_id": "PC-1", "status": "FAST_TRACK_APPROVED", "flags": [],
 "estimated_payable_inr": 6750, "missing_documents": [],
 "notifications": ["ACK", "APPROVED"],
 "rule_id": "R7",
 "reason": "R7: payout ₹6,750 ≤ ₹25,000, network garage → fast track"}
```

### POST /api/admin/run-sla
- What it does: applies the B5 SLA rules (S1 reminders after 72h, S2 auto-close after 3 reminders + 15 days, S3 breach alerts after 48h with 48→96→192h backoff, escalating to the claims manager after 2 alerts). Freezes the clock when `now` is given; otherwise uses current IST time. Also runs automatically every 5 minutes (skipping 10 minutes after a reset so it can never race the judges' script).
- Request body: `{"now": "2026-12-12T18:00:00"}` (optional)
- Response: `{"actions": [{"claim_id", "action": "REMINDER_SENT" | "AUTO_CLOSED" | "SLA_BREACH"}]}`
- Example:
```bash
curl -X POST http://localhost:8000/api/admin/run-sla -H 'Content-Type: application/json' \
  -d '{"now": "2026-12-12T18:00:00"}'
```
```json
{"actions": [{"claim_id": "CL-0111", "action": "REMINDER_SENT"},
              {"claim_id": "CL-0113", "action": "AUTO_CLOSED"},
              {"claim_id": "CL-0115", "action": "SLA_BREACH"}]}
```

### Customer endpoints

### POST /api/customer/lookup
- What it does: verifies policy number + car registration and returns the policy, vehicle, and garages (customer's city first). Friendly error messages on mismatch.
- Request body: `{"policy_no", "reg_no"}`
- Response: `{"policy", "vehicle", "garages", "customer_city"}`
- Example:
```bash
curl -X POST http://localhost:8000/api/customer/lookup -H 'Content-Type: application/json' \
  -d '{"policy_no": "MP-1001", "reg_no": "ka01 ab 1234"}'
```
```json
{"policy": {"policy_no": "MP-1001", "holder_first_name": "Arjun", "idv_inr": 650000, ...},
 "vehicle": {"make_model": "Hyundai i20", "reg_no": "KA-01-AB-1234", ...},
 "garages": [{"garage_id": "G-01", "name": "Silk Board Motors", "city": "Bengaluru", "network": true}, ...],
 "customer_city": "Bengaluru"}
```

### POST /api/claims/preview
- What it does: runs the engine on a draft claim **without saving anything** — the customer's payout preview before submitting.
- Request body: same as POST /api/claims (everything optional except policy/claim type/date/garage).
- Response: same fields as POST /api/claims plus the full `decision` (per-line breakdown, NCB at stake).
- Example: same body as POST /api/claims minus `claim_id`/`reported_at` →
```json
{"status": "FAST_TRACK_APPROVED", "estimated_payable_inr": 6750,
 "decision": {"rule_id": "R7", "gross_inr": 12000, "deductible_inr": 1000,
               "ncb_at_stake_inr": 4000, "payout_breakdown": [...]}}
```

### POST /api/claims/{id}/customer-decision
- What it does: the customer's answer to R6. `proceed: true` → triage continues from R7 (fast track if it fits, else manual review). `proceed: false` → WITHDRAWN, payout 0, NCB preserved. Both audited.
- Request body: `{"proceed": true}` or `{"proceed": false}`
- Response: `{"claim_id", "status"}`
- Example:
```bash
curl -X POST http://localhost:8000/api/claims/PC-7/customer-decision -H 'Content-Type: application/json' -d '{"proceed": false}'
```
```json
{"claim_id": "PC-7", "status": "WITHDRAWN"}
```

### POST /api/claims/{id}/documents
- What it does: the customer marks documents they now have. Acknowledges (DOCS_RECEIVED outbox message) and audits, but does **not** re-triage — only ops moves the claim forward (per PO).
- Request body: `{"received": ["REPAIR_ESTIMATE", ...]}`
- Response: `{"received": [...], "status": "<unchanged>"}`
- Example:
```bash
curl -X POST http://localhost:8000/api/claims/PC-2/documents -H 'Content-Type: application/json' \
  -d '{"received": ["REPAIR_ESTIMATE"]}'
```
```json
{"received": ["REPAIR_ESTIMATE"], "status": "DOCS_PENDING"}
```

### Read endpoints

### GET /api/claims
- What it does: claim list. Filters: `status`, `flag`, `policy_no`, `sla_breach` (derived: 48h+ in review; stays breached until acted on). `sort=age` (default) orders oldest first.
- Example:
```bash
curl 'http://localhost:8000/api/claims?status=DOCS_PENDING'
```

### GET /api/claims/{id}
- What it does: full claim — engine decision, payout breakdown, documents, flags, outbox messages and the audit trail.
- Example:
```bash
curl http://localhost:8000/api/claims/CL-0115
```

### GET /api/policies/{policy_no} · GET /api/garages
- What they do: reference data for the filing flow. Policy includes IDV, dates, zero-dep flag, NCB; garages include the `network` flag (cashless vs reimbursement).

### Ops action endpoints

### PATCH /api/claims/{id}/status
- What it does: move a claim's status. Note required when rejecting. **Any human rejection tells the customer** (REJECTED outbox message with the note as the reason) — the engine is the only thing that stays silent. Approving with `amount_inr` stores `approved_amount_inr` and sends APPROVED.
- Request body: `{"status", "note", "actor", "amount_inr"?}`
- Response: `{"claim_id", "from_status", "status", "notifications"}`
- Example:
```bash
curl -X PATCH http://localhost:8000/api/claims/CL-0115/status -H 'Content-Type: application/json' \
  -d '{"status": "APPROVED", "amount_inr": 5000, "note": "verified with garage", "actor": "priya"}'
```
```json
{"claim_id": "CL-0115", "from_status": "MANUAL_REVIEW", "status": "APPROVED", "notifications": ["APPROVED"]}
```

### POST /api/claims/{id}/notes
- What it does: adds a note to the audit trail. Notes never change the status.
- Request body: `{"note", "actor"}` → Response: `{"claim_id", "at"}`

### PATCH /api/claims/{id}/payout
- What it does: overrides the estimated payout. Note **mandatory**, change fully audited (per PO).
- Request body: `{"amount": 5500, "note": "post-strike labour rate", "actor": "priya"}`
- Response: `{"claim_id", "estimated_payable_inr": 5500}`

## Level 3 option chosen: 3B (reviewer copilot)

### POST /api/claims/{id}/copilot
- What it does: Level 3B reviewer copilot for claims in MANUAL_REVIEW / SENIOR_REVIEW. An LLM (`vultr/glm-5.3` via an OpenAI-compatible gateway, key in `LLM_API_KEY`) investigates the claim with **read-only tools** — `get_claim`, `get_policy`, `get_claim_history`, `calculate_payout`, `check_flags`, `get_rule_clause` — and recommends. It cannot write anything; the officer decides.
- Grounding, enforced in code: tools take ids only (no amounts can be injected); every tool returns explicit empties (`{"claims": []}`) or `{"error": ...}`; any tool error, exhausted step budget (10 rounds), or malformed JSON after one retry → ESCALATE, never a guess; a number check flags any figure in a reason that no tool result contained.
- Request body: `{}` · Response: `{recommendation: "APPROVE"|"REJECT"|"REQUEST_INFO"|"ESCALATE"|"UNAVAILABLE", amount, reasons: [{text, clause}], draft_message, tool_calls, steps, escalated_reason}`
- Missing key or dead gateway → `UNAVAILABLE` with "copilot unavailable, review manually" — never a crash.
- Example:
```bash
curl -X POST http://localhost:8000/api/claims/CL-0115/copilot
```
```json
{"recommendation": "APPROVE", "amount": 21600,
 "reasons": [{"text": "…payout recomputed by the engine: ₹21,600…", "clause": "R7"}, ...],
 "draft_message": "Dear Sneha, we have good news about the claim for your Maruti Swift…",
 "tool_calls": [{"step": 1, "name": "get_claim", "args": {"claim_id": "CL-0115"}, "result": "…"}, ...],
 "steps": 5, "escalated_reason": null}
```

## What's done, what isn't
- [x] Level 1 (product note, decision log)
- [x] Level 2 — rules engine + APIs (`python3 check_practice.py http://localhost:8000` → **7/7**), customer app, ops app
- [x] Level 3 (3B reviewer copilot — PO-approved, built; strictly read-only, human decides)

Out of scope by design: authentication, real document uploads (checkboxes), real SMS/email (outbox table).
