# ClaimDesk — context for the coding assistant

## What this is
A car-insurance claims product with two separate apps that share one backend and one database:
- Customer app (policyholder files and tracks a claim): http://localhost:3000
- Ops app (claims officer works the queue): http://localhost:3001
- Backend API + SQLite: http://localhost:8000

## Source of truth
- `docs/rules.md`: policy rules (Part A), ops playbook (Part B), API contract (Part C).
- `data/`: policies, garages, seed claims, practice claims and expected results.
- `check_practice.py`: run `python3 check_practice.py http://localhost:8000`. Target 7/7.

## My decisions
- Stack: FastAPI + SQLite (`backend/claimdesk.db`). Two Vite + React + Tailwind apps. No shared database per app.
- The Level 2 rules engine is plain Python with **no LLM calls**: one small pure function per rule so each one can be tested and explained.
- Never rename API contract fields.
- Every claim keeps the engine's decision: rule id, a human-readable reason (e.g. "R7: payout ₹6,750 ≤ ₹25,000, network garage → fast track"), flags, and a per-line payout breakdown.
- Every status change and note goes to an `audit_log` table (who, from, to, note, at).
- Notifications go to an `outbox` table. Nothing is sent automatically for REJECT_RECOMMENDED.
- Timestamps are IST strings without a timezone suffix.
- The LLM key lives in the `LLM_API_KEY` env var, never in code. The repo is public.

## How I want you to work
- Do small steps. Don't build things I didn't ask for.
- Tell me before you change any rule logic or my decisions above.
- Keep code short and readable. I must explain every line in a viva.


## PO answers (12:45)
- Docs uploaded after filing: notify customer, NO auto re-triage; ops moves it forward.
- Garage estimate change: recalculate payout. Ops can override payout with a mandatory note (audited).
- Rejections stay REJECT_RECOMMENDED; ops UI shows all computed flags.
- Total-loss candidate (not theft): estimate capped at IDV.
- Zero-dep: count approved claims in the policy year that exist at filing time.
- NCB advisory: proceed → R7/R8; withdraw → WITHDRAWN, payout 0 (my call).
- SLA breach: alert at 48h, then exponential backoff (48h, 96h, 192h since last alert); escalate to claims manager after 2nd alert.