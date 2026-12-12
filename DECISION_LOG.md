# Decision log

Format: `HH:MM: I chose X over Y because Z.` Add a line whenever you make a real choice or change course.

1. 12:40: Put flags in a claim_flags table instead of inside the decision JSON. I'd planned to filter on flags, and a JSON array makes that awkward. SLA breach is computed at query time, not stored, so it's never stale.
2. 12:50: PO confirmed no auto re-triage when docs arrive, so the engine runs once at filing and ops owns the claim after that. Added backoff escalation for SLA breaches so the ops lead isn't spammed.
3. 
4. 
5. 
6. 
7. 
8. 
