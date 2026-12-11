# Rehearsal notes: Phase 8 task T2 (The Internet, live AI)

**Date:** 2026-12-11 · **Run by:** Yasas (Windows, PowerShell) · **Model:** OpenAI `gpt-6-luna` · **Platform commit:** `4b97c5f` (after Phase 7.5 S0–S7)
**Project:** `project-data/the-internet` (https://the-internet.herokuapp.com), requirements INT-001 to INT-003 (5 cases: 3 expected results and 2 negative cases).

## Result

**All 5 cases became approved tests, and all of them pass.** Before Phase 7.5, audit D predicted that only 1 of these 5 would work (`docs/audit/D-generality.md`, part 3). That prediction failed for two reasons: messages share their element with a "×" close link, and the role rule blocked the "unknown username" case. Tasks S5 and S5b fixed both.

| Step | Command | Outcome |
|---|---|---|
| Safety check | `run` | 1 passed (smoke test); no missing-credential warning |
| Explore | `explore --requirement INT-001,INT-002,INT-003` | Visited `/`, `/login` and `/secure` (signed in through placeholders only). 19/30 tool calls, 7 snapshots. Stopped at `ai_request_limit` (20/20). Tokens: 79,947 in, 3,127 out. Record `exp-20261211T115200Z-4e9b73` |
| Plan | `plan … --observations exp-20261211T115200Z-4e9b73` | 5 scenarios, 0 rejected, nothing not covered. Tokens: 5,163 in, 2,721 out (1 request). Plan `plan-20261211T115507Z-d45e2b` |
| Generate | `generate --plan …` | 5 written, 0 skipped |
| Validate | `validate --plan …` | 5/5 `validated`, each with 3 recorded passes (about 1.5 minutes) |
| Approve | `approve --scenario SCN-0001…SCN-0005 --reviewer Yasas` | 5 approved, after reviewing each test file (`e232374`, `45af0ac`) |
| Run | `run` | 6 passed: the 5 new tests and the smoke test (22 s, 4 workers) |

## What each approved test checks

- **SCN-0001 (INT-001):** the heading "Login Page", and the textboxes "Username" and "Password". **It doesn't check the "Login" button** that the requirement also names; see finding 2.
- **SCN-0002 (INT-002):** signs in with the role's credentials (read from the environment), then checks the URL `/secure`, the heading "Secure Area" and the text "You logged into a secure area!".
- **SCN-0003 (INT-002, wrong password):** the real username plus the literal `wrong-password`. The page stays on `/login` and shows "Your password is invalid!".
- **SCN-0004 (INT-002, unknown username):** only the literals `unknown-user` and `wrong-password`; it uses **no real credential**. The page stays on `/login` and shows "Your username is invalid!".
- **SCN-0005 (INT-003):** signs in, clicks "Logout", and checks the URL `/login` and the text "You logged out of the secure area!".

No real credential value appears in any candidate file, approved file or plan file (checked by search).

## Findings

1. **Exploration's AI-request limit is tight for bigger apps.** Three pages used all 20 AI requests, 19 tool calls and about 80K input tokens. A client app with about 20 screens will need several exploration runs, one per area, or a higher `maxTotalRequests` in `config/ai-budget.json`. This is input for Phase 9.
2. **Coverage is counted per expected result, not per element.** SCN-0001 checks 3 of the 4 elements that INT-001 names, and the planner still counted INT-001 as covered. The missing button is shown indirectly, because SCN-0002, SCN-0003 and SCN-0005 click it. The lesson: **the human review before approval matters.** A possible improvement is to report the quoted elements that no check uses. Consider it for Phase 9, where the client's criteria name many elements.
3. **The site's button has a leading space in its accessible name (`" Login"`, from an icon glyph).** The tests match it exactly and passed 3 out of 3. If the site changes that markup, the tests would fail, which is a real UI change, not a false pass.
4. **T1 finding (full test run):** one MCP cleanup check timed out once on Windows, only while all integration test files ran in parallel. It passed twice on its own, and also on Linux. CI therefore runs the integration tests one file at a time (DEC-046).
5. **Operating note:** twice, a line went missing when console output was copied by hand: "Execution 3/3", and one of SCN-0004's two checks in the `approve` summary. The records were complete both times. Saving the output to a file avoids this: `<command> 2>&1 | Tee-Object -FilePath "$env:TEMP\qa-step.txt"`.
6. **Wrong input is refused safely:** a mistyped plan ID gave "Validation refused: no plan file at …" and changed nothing.

## Conclusion

The single-role pipeline works end to end on a real public website, with live AI: explore, plan, generate, validate, approve and run. The next risks are scale (finding 1) and coverage reporting (finding 2), which matter for the client's larger documents in Phase 9.
