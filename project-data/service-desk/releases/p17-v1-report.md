# Release report: p17-v1

Project: service-desk · Previous release: v2 · Generated: 2026-12-27T15:53:40.366Z

## Result

**PASS**: 0 regression(s), 0 pending review(s), latest run passed.

## Runs

| Run | Release | Run ID | Finished | Run status | Report | Clean |
|---|---|---|---|---|---|---|
| Latest | p17-v1 | 2026-12-27T15-52-48-454Z | 2026-12-27T15:53:00.084Z | passed | complete | yes |
| Baseline | v2 | none | | | | |

No baseline: release v2 has no run.

## Tests

| Test | Scenario | Baseline | Latest | Classification |
|---|---|---|---|---|
| SCN-0001.spec.ts > SCN-0001: J01-C — Invalid booking values | SCN-0001 | - | passed | new |
| SCN-0002.spec.ts > SCN-0002: J01-E — Auditor opens an admin request address | SCN-0002 | - | passed | new |
| SCN-0005.spec.ts > SCN-0005: J01 main: Submit, approve, accept, book, and verify the request | SCN-0005 | - | passed | new |
| SCN-0007.spec.ts > SCN-0007: J02-A — Reject with a reason made only of spaces | SCN-0007 | - | passed | new |
| SCN-0008.spec.ts > SCN-0008: J02-B — Submit an incomplete request and an invalid preferred date | SCN-0008 | - | passed | new |
| SCN-0010.spec.ts > SCN-0010: J02 main — Reject a request and verify its visibility, notification, and history | SCN-0010 | - | passed | new |
| SCN-0011.spec.ts > SCN-0011: Customer is denied access to the admin area | SCN-0011 | - | passed | new |
| SCN-0012.spec.ts > SCN-0012: Admin is denied access to the worker area | SCN-0012 | - | passed | new |
| SCN-0013.spec.ts > SCN-0013: Worker is denied access to the customer area | SCN-0013 | - | passed | new |
| SCN-0015.spec.ts > SCN-0015: Signed-out visitor opening a non-login address is redirected to sign-in | SCN-0015 | - | passed | new |
| SCN-0017.spec.ts > SCN-0017: Customer is denied access to a request number that does not exist | SCN-0017 | - | passed | new |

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
