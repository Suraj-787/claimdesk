# Decision log

Format: `HH:MM: I chose X over Y because Z.` Add a line whenever you make a real choice or change course.

1. 12:40: Put flags in a claim_flags table instead of inside the decision JSON. I'd planned to filter on flags, and a JSON array makes that awkward. SLA breach is computed at query time, not stored, so it's never stale.
2. 12:50: PO confirmed no auto re-triage when docs arrive, so the engine runs once at filing and ops owns the claim after that. Added backoff escalation for SLA breaches so the ops lead isn't spammed.
3. 12:58: Caught the AI mixing the alert backoff into the "is breached" check. Breach is a state (more than 48h without action); backoff only controls how often we re-alert. Otherwise breached claims would drop out of the ops filter.
4. 13:08: AI's duplicate walkthrough for PC-1 compared against CL-0114, a different policy. Told it the duplicate check must filter by the same policy_no and exclude the claim itself. Using half-up rounding, because Python's round() is banker's rounding.
5. 13:14: Engine passes 7/7. Kept it as pure functions with no LLM, so every decision can be traced to a rule ID.
6. 13:20: Scheduled SLA runs are paused for 10 min after a reset, so the background job can't race the on-demand run-sla call the judges use.
7. 13:21: Level 2 complete. 7/7 practice claims, SLA run matches my hand-worked result, and a repeat run correctly returns nothing.
8. 14:05: The customer never sees REJECT_RECOMMENDED. It shows as "under review", because B4 says a human confirms rejections before the customer is told.
9. 14:06: Added a declarations step with neutral wording ("we ask everyone this"). Without it, exclusions could never trigger from the app.
10. 14:17: Found the NCB card leaking a rejection (₹0 payout) to the customer. It now shows only when R6 actually fires. Fixed timestamps from UTC to IST.
11. 14:28: The end-to-end test caught a preview crash. The CORS error was misleading; the server traceback showed reported_at arriving as a list. Now the backend always sets reported_at itself.
12. 14:33: Root cause of the preview crash: missing fields defaulted to [] and only submit stamped reported_at. One normalize helper now feeds both preview and submit.
13. 14:37: Verified the full loop. A ₹2,500 claim against ₹4,000 NCB triggered the advisory, the customer chose to proceed, R7 fast-tracked it, and ops sees it with the NCB_ADVISORY flag kept as history.
14. 14:48: Testing showed returning customers couldn't reach their existing claims, because lookup went straight into filing. Added a "your claims" home screen after lookup.
15. 14:53: Seed DOCS_PENDING claims showed no missing documents because they have no stored decision. Missing documents are now computed from B1 every time.
16. 15:08: PO review: new claims were at the bottom of the queue. Kept "needs action" as oldest-waiting first (that's SLA priority) but made the other views newest first, with a "new" badge.
17. 15:08: PO review: a reload mid-filing lost all answers. The draft now saves to the browser as you go, because a stressed customer on a phone shouldn't have to start over.
18. 15:14: Run steps are npm install → npm run setup → npm start, so the judges need only 3 commands, and concurrently starts the backend and both apps together.
19. 15:20: Testing the README in a fresh terminal showed npm start depended on an activated venv. The start script now calls .venv/bin/uvicorn directly.
20. 15:26: Tested the gateway with curl. glm-5.3 returns native tool_calls, so I'm using real tool calling rather than a hand-parsed JSON loop. It's more reliable and every call is structured and loggable.
21. 15:29: For the copilot I took the AI's critique but cut it down. Tools take IDs only (the model can't inject numbers), escalation is enforced in code rather than left to the model, and the copilot stays strictly read-only with no audit writes. Skipped snapshots for time.
22. 15:44: Copilot verified on CL-0115 (₹21,600 matches my hand calculation). On CL-0116 it escalated after spotting a later accident claim on a stolen car, instead of guessing.
23. 15:45: Caught the copilot citing R1 (policy not active) for a payout reason. Reasons now have to cite a clause the copilot actually fetched.
