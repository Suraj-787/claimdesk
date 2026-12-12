"""Level 2 rules engine: one small pure function per rule, no LLM, no I/O.

Everything here takes plain dicts in and returns plain values out, so every
rule can be tested and explained on its own. app.py does the DB lookups and
hands the engine a `ctx` with the two things that need the database:
how many approved claims the policy already has this policy year, and
whether a duplicate-suspect claim exists.

Rounding: half-up, once, at the very end of the payout sum (M-4 + estimate).
"""

import math
from datetime import date

DEDUCTIBLE = 1000
FAST_TRACK_LIMIT = 25000
HIGH_VALUE_LIMIT = 100000
TOTAL_LOSS_PERCENT = 75

# M-4 fixed depreciation per part type. Unknown types (e.g. "total") → 0%.
DEP_RATES = {"plastic": 50, "fibreglass": 30, "glass": 0, "paint": 25, "labour": 0}

# M-6 exclusions by cause string.
EXCLUDED_CAUSES = {"mechanical_breakdown", "electrical_breakdown", "wear_and_tear"}

# M-5: these statuses count as "approved" for the zero-dep limit.
APPROVED_STATUSES = ("FAST_TRACK_APPROVED", "APPROVED", "SETTLED")

# B1: documents required per claim type.
REQUIRED_DOCS = {
    "accident": ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
    "theft": ["RC", "DRIVING_LICENCE", "FIR", "BOTH_KEYS"],
    "flood": ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
    "glass": ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
}


def round_half_up(x: float) -> int:
    """Half-up rounding (Python's round() is banker's rounding — avoid it)."""
    return math.floor(x + 0.5)


def parse_date(s: str) -> date:
    return date.fromisoformat(s[:10])


def full_months(start: date, end: date) -> int:
    """Full months between two dates; a month counts once the day is reached."""
    months = (end.year - start.year) * 12 + (end.month - start.month)
    if end.day < start.day:
        months -= 1
    return months


def metal_dep(age_months: int) -> int:
    """M-4 metal depreciation by car age in full months."""
    if age_months <= 6:
        return 0
    if age_months <= 12:
        return 5
    if age_months <= 24:
        return 10
    if age_months <= 36:
        return 15
    if age_months <= 48:
        return 25
    if age_months <= 60:
        return 35
    return 40


def ncb_at_stake(policy: dict) -> int:
    """M-9: NCB the customer loses at next renewal if this claim is paid."""
    return round_half_up(policy["ncb_percent"] * policy["base_od_premium_inr"] / 100)


def compute_payout(policy: dict, claim: dict, zero_dep_applies: bool) -> dict:
    """Payout estimate: per-line depreciation, minus deductible, clamped to IDV.

    Theft (M-2) skips the estimate entirely: IDV minus the ₹1,000 deductible.
    Otherwise: add up lines after depreciation, subtract the deductible,
    keep the result between ₹0 and the IDV, round half-up ONCE at the end.
    """
    idv = policy["idv_inr"]
    if claim["claim_type"] == "theft":
        return {
            "basis": "theft: IDV minus deductible",
            "lines": [],
            "gross_inr": sum(l["amount_inr"] for l in claim["estimate"]),
            "payable_inr": idv - DEDUCTIBLE,
        }

    metal = metal_dep(full_months(parse_date(policy["vehicle"]["first_registration_date"]),
                                  parse_date(claim["incident_date"])))
    lines, total = [], 0.0
    for l in claim["estimate"]:
        if zero_dep_applies:
            pct = 0
        elif l["part_type"] == "metal":
            pct = metal
        else:
            pct = DEP_RATES.get(l["part_type"], 0)
        after = l["amount_inr"] * (100 - pct) / 100
        total += after
        lines.append({**l, "dep_percent": pct, "after_dep_inr": after})

    payable = round_half_up(max(0.0, min(total - DEDUCTIBLE, idv)))
    return {"basis": "estimate", "lines": lines,
            "gross_inr": sum(l["amount_inr"] for l in claim["estimate"]),
            "payable_inr": payable}


def compute_flags(policy: dict, claim: dict, payout: dict, ctx: dict) -> list[str]:
    """B2 flags. NCB_ADVISORY is NOT here — R6 sets it."""
    flags = []
    incident = parse_date(claim["incident_date"])
    start = parse_date(policy["start_date"])
    if (incident - start).days < 15:
        flags.append("EARLY_CLAIM")
    reported = parse_date(claim["reported_at"])
    if (reported - incident).days > 7:
        flags.append("LATE_INTIMATION")
    if ctx["has_duplicate"]:
        flags.append("DUPLICATE_SUSPECTED")
    if (claim["claim_type"] != "theft"
            and payout["gross_inr"] > TOTAL_LOSS_PERCENT / 100 * policy["idv_inr"]):
        flags.append("TOTAL_LOSS_CANDIDATE")
    if payout["payable_inr"] > HIGH_VALUE_LIMIT:
        flags.append("HIGH_VALUE")
    if policy["zero_dep_addon"] and ctx["approved_count"] >= 2:
        flags.append("ZERO_DEP_EXHAUSTED")
    return flags


def missing_documents(claim: dict) -> list[str]:
    """B1 required documents for this claim type, minus what was submitted.

    Works for engine-decided claims AND seed claims (which have no stored
    decision) — it's computed from the claim itself, never stored state.
    """
    required = REQUIRED_DOCS.get(claim.get("claim_type"), REQUIRED_DOCS["accident"])
    submitted = claim.get("documents_submitted") or []
    return [d for d in required if d not in submitted]


def policy_is_active(policy: dict, claim: dict) -> bool:
    """M-7: incident date within [start_date, end_date], inclusive."""
    return (parse_date(policy["start_date"]) <= parse_date(claim["incident_date"])
            <= parse_date(policy["end_date"]))


def exclusion_reason(claim: dict) -> str | None:
    """M-6: which exclusion applies, if any."""
    d = claim.get("declarations") or {}
    if d.get("driver_had_valid_licence") is False:
        return "driver had no valid licence"
    if d.get("alcohol_involved") is True:
        return "alcohol or drugs involved"
    if d.get("commercial_use") is True:
        return "private car used commercially"
    if d.get("cause") in EXCLUDED_CAUSES:
        return f"cause was {d['cause']}"
    return None


# B3 triage. First matching rule wins; each rule sees the same facts dict.
def r1(f):
    if not policy_is_active(f["policy"], f["claim"]):
        return "REJECT_RECOMMENDED", f"R1: policy {f['policy']['policy_no']} not active on {f['claim']['incident_date']} (valid {f['policy']['start_date']}..{f['policy']['end_date']}) → reject recommended, payout 0"


def r2(f):
    reason = exclusion_reason(f["claim"])
    if reason:
        return "REJECT_RECOMMENDED", f"R2: exclusion — {reason} → reject recommended, payout 0"


def r3(f):
    if f["missing"]:
        return "DOCS_PENDING", f"R3: missing documents {', '.join(f['missing'])} → docs pending"


def r4(f):
    claim = f["claim"]
    if claim["claim_type"] == "theft":
        return "SENIOR_REVIEW", "R4: theft → senior review"
    if "TOTAL_LOSS_CANDIDATE" in f["flags"]:
        return "SENIOR_REVIEW", f"R4: TOTAL_LOSS_CANDIDATE (gross ₹{f['payout']['gross_inr']:,} > 75% of IDV) → senior review"
    if "HIGH_VALUE" in f["flags"]:
        return "SENIOR_REVIEW", f"R4: HIGH_VALUE (payout ₹{f['payout']['payable_inr']:,} > ₹1,00,000) → senior review"


def r5(f):
    triggered = [x for x in ("EARLY_CLAIM", "LATE_INTIMATION", "DUPLICATE_SUSPECTED")
                 if x in f["flags"]]
    if triggered:
        return "MANUAL_REVIEW", f"R5: {', '.join(triggered)} → manual review"


def r6(f):
    if f["ncb"] > 0 and f["payout"]["payable_inr"] < f["ncb"]:
        return "CUSTOMER_CONFIRMATION_PENDING", f"R6: payout ₹{f['payout']['payable_inr']:,} < NCB at stake ₹{f['ncb']:,} → customer confirmation pending"


def r7(f):
    if f["payout"]["payable_inr"] <= FAST_TRACK_LIMIT and f["garage"]["network"]:
        return "FAST_TRACK_APPROVED", f"R7: payout ₹{f['payout']['payable_inr']:,} ≤ ₹25,000, network garage → fast track"


def r8(f):
    return "MANUAL_REVIEW", "R8: no earlier rule matched → manual review"


RULES = (r1, r2, r3, r4, r5, r6, r7, r8)


def decide(claim: dict, policy: dict, garage: dict, ctx: dict) -> dict:
    """Run the whole Level 2 decision for one new claim.

    ctx must contain: approved_count (approved claims this policy year,
    at filing time) and has_duplicate (a non-rejected, non-auto-closed claim
    on the same policy with an incident date within 3 days, inclusive).
    """
    zero_dep_applies = policy["zero_dep_addon"] and ctx["approved_count"] < 2
    payout = compute_payout(policy, claim, zero_dep_applies)
    flags = compute_flags(policy, claim, payout, ctx)
    missing = missing_documents(claim)
    ncb = ncb_at_stake(policy)

    facts = {"claim": claim, "policy": policy, "garage": garage,
             "payout": payout, "flags": flags, "missing": missing, "ncb": ncb}
    status, reason = next(r(facts) for r in RULES if r(facts) is not None)

    # Assumption: only R1 and R2 force the payout to zero (even for a
    # REJECT_RECOMMENDED claim the breakdown is kept for the handler to see).
    if reason.startswith("R1:"):
        payout["payable_inr"] = 0
        flags.append("POLICY_INACTIVE")
    elif reason.startswith("R2:"):
        payout["payable_inr"] = 0
        flags.append("EXCLUSION")
    if status == "CUSTOMER_CONFIRMATION_PENDING":
        flags.append("NCB_ADVISORY")

    notifications = ["ACK"]  # B4: every new claim is acknowledged
    if status == "DOCS_PENDING":
        notifications.append("DOCS_MISSING")
    elif status == "FAST_TRACK_APPROVED":
        notifications.append("APPROVED")
    elif status == "CUSTOMER_CONFIRMATION_PENDING":
        notifications.append("NCB_ADVISORY")

    return {
        "status": status,
        "flags": flags,
        "estimated_payable_inr": payout["payable_inr"],
        "missing_documents": missing,
        "notifications": notifications,
        "rule_id": reason.split(":")[0],
        "reason": reason,
        "decision": {  # stored on the claim for the ops "why" view
            "rule_id": reason.split(":")[0],
            "reason": reason,
            "payout_basis": payout["basis"],
            "payout_breakdown": payout["lines"],
            "gross_inr": payout["gross_inr"],
            "deductible_inr": DEDUCTIBLE,
            "estimated_payable_inr": payout["payable_inr"],
            "ncb_at_stake_inr": ncb,
            "zero_dep_applied": zero_dep_applies,
        },
    }
