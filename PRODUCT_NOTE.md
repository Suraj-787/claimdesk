# Product note: ClaimDesk
Name: Suraj Kumar

## 1. Who I'm building for
- **Customer:** Arjun, standing next to his dented i20 an hour after a fender-bender, on his phone, stressed. He wants to know three things: is this covered, how much will I get, and what do I do next.
- **Ops:** Priya, a claims handler on claim #200 of the day. She needs to clear simple claims in seconds and spend her time on the risky ones.

## 2. My bet
**"Know before you claim."** As the customer files, ClaimDesk shows the estimated payout line by line (depreciation, deductible) and the NCB they'd lose. If claiming costs more than it pays, we tell them before they commit. You'll see it on the filing summary and the claim tracker. On the ops side, every claim shows the rule that decided it, e.g. "R7: payout ₹6,750 ≤ ₹25,000, network garage → fast track".

## 3. My two screens
Customer (mobile-first)               Ops desk
+---------------------------+         +---------------------------------------------+
| Claim CL-0120  ● Docs due |         | Queue [status▾][flag▾][SLA breach▾] sort:age |
| ✓ Filed ✓ Checked ○ Repair|         | CL-0120 SENIOR  HIGH_VALUE  ₹3,99,000  52h ⚠ |
| You still need: [FIR]     |         | CL-0121 FAST    —           ₹6,750     1h   |
| Est. payout ₹6,750  (why?)|         |---------------------------------------------|
| Next: garage calls you    |         | Detail: Why → R4 HIGH_VALUE | payout table  |
+---------------------------+         | docs | timeline/audit | [status▾][note]    |
Most important: "what you need to do next". Most important: "why the engine decided this".

## 4. My assumptions
1. Payout is still calculated for DOCS_PENDING claims; only R1/R2 force it to 0.
2. Zero-dep limit counts approved claims (FAST_TRACK_APPROVED/APPROVED/SETTLED) on the same policy within its policy year, **before** this claim. Total-loss candidates use the normal estimate capped at IDV; only theft uses IDV − ₹1,000.
3. "Within 3 days" for duplicates is inclusive (|Δ| ≤ 3). "Less than 15 days" for early claims is strict (<15).

## 5. Plan & cuts
Stack: FastAPI + SQLite backend (:8000), two React/Vite apps (customer :3000, ops :3001).
Order: rules engine + API until check_practice shows 7/7 → customer app → ops app → polish → Level 3 (3B reviewer copilot) after PO go-ahead.
Cuts: no auth, no file upload (documents are checkboxes), no real SMS/email (outbox only).  