# Release report: p17-v2

Project: service-desk · Previous release: p17-v1 · Generated: 2026-12-27T16:01:44.436Z

## Result

**FAIL**: 3 regression(s), 0 pending review(s), latest run failed.

## Runs

| Run | Release | Run ID | Finished | Run status | Report | Clean |
|---|---|---|---|---|---|---|
| Latest | p17-v2 | 2026-12-27T16-00-53-267Z | 2026-12-27T16:01:11.055Z | failed | complete | yes |
| Baseline | p17-v1 | 2026-12-27T15-52-48-454Z | 2026-12-27T15:53:00.084Z | passed | complete | yes |

## Tests

| Test | Scenario | Baseline | Latest | Classification |
|---|---|---|---|---|
| SCN-0001.spec.ts > SCN-0001: J01-C — Invalid booking values | SCN-0001 | passed | passed | still passing |
| SCN-0002.spec.ts > SCN-0002: J01-E — Auditor opens an admin request address | SCN-0002 | passed | failed | **newly failing: regression** |
| SCN-0005.spec.ts > SCN-0005: J01 main: Submit, approve, accept, book, and verify the request | SCN-0005 | passed | failed | **newly failing: regression** |
| SCN-0007.spec.ts > SCN-0007: J02-A — Reject with a reason made only of spaces | SCN-0007 | passed | passed | still passing |
| SCN-0008.spec.ts > SCN-0008: J02-B — Submit an incomplete request and an invalid preferred date | SCN-0008 | passed | passed | still passing |
| SCN-0010.spec.ts > SCN-0010: J02 main — Reject a request and verify its visibility, notification, and history | SCN-0010 | passed | failed | **newly failing: regression** |
| SCN-0011.spec.ts > SCN-0011: Customer is denied access to the admin area | SCN-0011 | passed | passed | still passing |
| SCN-0012.spec.ts > SCN-0012: Admin is denied access to the worker area | SCN-0012 | passed | passed | still passing |
| SCN-0013.spec.ts > SCN-0013: Worker is denied access to the customer area | SCN-0013 | passed | passed | still passing |
| SCN-0015.spec.ts > SCN-0015: Signed-out visitor opening a non-login address is redirected to sign-in | SCN-0015 | passed | passed | still passing |
| SCN-0017.spec.ts > SCN-0017: Customer is denied access to a request number that does not exist | SCN-0017 | passed | passed | still passing |

- REGRESSION: SCN-0002.spec.ts > SCN-0002: J01-E — Auditor opens an admin request address (failed at step: auditor1: expect text "Access denied")
- REGRESSION: SCN-0005.spec.ts > SCN-0005: J01 main: Submit, approve, accept, book, and verify the request (failed at step: admin1: expect text "Job {{saved:number}} has been accepted by worker1." in listitem containing "{{saved:number}}")
- REGRESSION: SCN-0010.spec.ts > SCN-0010: J02 main — Reject a request and verify its visibility, notification, and history (failed at step: customer1: expect text "Your request {{saved:number}} has been rejected. Reason: We do not cover your area." in listitem containing "{{saved:number}}", opening the page again while waiting)

## Requirement changes

| Requirement | Classification | Content version | Review |
|---|---|---|---|

Unchanged requirements: 25

## Pending reviews

None.

## Needs tests

- SD-006
- SD-023
- SD-024
