# Lending Library — User Journeys

**Document type:** End-to-end journeys (made-up example)
**Audience:** Testers who use the website through a browser only
**Companion document:** `screen-requirements.md` — every ID in square brackets (for example [LOAN-02]) is defined there.
**Version:** 0.3 — January 2027

---

## 1. How to use this document

Each journey lists its actors, preconditions, numbered steps with expected results and cited IDs, an expected outcome and alternative paths.

**Environment:** `/sign-in` on the address where the app runs. Card numbers and PINs are supplied separately.

**Accounts referred to below:**

| Name | Role | Notes |
|---|---|---|
| **member1** | member | Borrows books. |
| **member2** | member | A second member; must not see member1's loans. |
| **librarian1** | librarian | Works the loan desk. |

**Data:** loans created by earlier runs may exist. Refer to "the loan number from step N", never to a fixed number.

**Journey index**

| ID | Journey | Actors |
|---|---|---|
| J01 | Find a book and ask to borrow it | member1 |
| J02 | The desk lends a book | member1, librarian1 |
| J03 | Two members keep their loans apart | member1, member2 |

---

## J01 — Find a book and ask to borrow it

**Actor:** member1
**Goal:** Find a book and leave a loan request for the desk.
**Preconditions:** Signed out. "The Quiet Harbour" has at least one free copy.

**Steps and expected results:**
1. Open `/sign-in`. → The heading "Library sign-in", the fields "Library card" and "PIN" and the button "Enter" are shown. [MEMBER-01]
2. Sign in. → `/my-loans` opens with the heading "My loans". [MEMBER-02]
3. Click "Catalogue".
4. Type "zzzz" into "Search titles" and click "Search". → "No books match zzzz." [SHELF-02]
5. Type "Harbour" into "Search titles" and click "Search". → "The Quiet Harbour" by "M. Okafor" is listed with a "Borrow" button. [SHELF-01, SHELF-04]
6. Click "Borrow". → The loan page shows "Loan {number} is waiting for the desk." and "Status: Waiting". [SHELF-03, LOAN-01]

**Expected outcome:** A waiting loan exists for member1 with a loan number shown on screen. [SHELF-03]

**Alternative / negative paths:**
- **J01-A Wrong PIN:** at step 2, a wrong PIN keeps the page at `/sign-in` with "That card and PIN do not match." [MEMBER-02]

---

## J02 — The desk lends a book

**Actors:** member1 (asks), librarian1 (lends)
**Preconditions:** Signed out. "The Quiet Harbour" has at least one free copy.

**Steps and expected results:**
1. As member1, sign in, search for "Harbour" and click "Borrow" on "The Quiet Harbour". → "Loan {number} is waiting for the desk." [SHELF-01, SHELF-03]
2. Click "Sign out". → "You are signed out." [MEMBER-04]
3. As librarian1, sign in. → `/desk` with the heading "Loan desk" lists the loan number from step 1 with status "Waiting". [MEMBER-02]
4. Click the loan number from step 1 and click "Lend" with "Due date" empty. → "Enter the due date as YYYY-MM-DD."; the status stays "Waiting". [LOAN-03]
5. Type "2027-05-01" into "Due date" and click "Lend". → "Loan {number} is lent until 2027-05-01."; "Status: Lent" and "Due: 2027-05-01". [LOAN-02]
6. Click "Sign out". → "You are signed out." [MEMBER-04]
7. As member1, sign in. → My loans shows the loan number from step 1 with "Lent" and the due date "2027-05-01". [MEMBER-03]

**Expected outcome:** The loan is lent until the typed due date, and member1 sees the due date on My loans.

**Alternative / negative paths:**
- **J02-A Wrongly written date:** at step 5, "01/05/2027" shows "Enter the due date as YYYY-MM-DD." [LOAN-03]
- **J02-B Return:** after step 5, librarian1 clicks "Mark returned" → "Loan {number} is returned." (that criterion has no ID in the screen document, so nothing is cited here).

---

## J03 — Two members keep their loans apart

**Actors:** member1, member2 (both role member)
**Preconditions:** Signed out.

**Steps and expected results:**
<!-- deliberate: step 1 of this several-actor journey names no actor; an importer must report it -->
1. Sign in, search for "Harbour" and click "Borrow". → "Loan {number} is waiting for the desk." [SHELF-03]
2. Click "Sign out". → "You are signed out." [MEMBER-04]
3. As member2, sign in. → My loans has no row with the loan number from step 1. [MEMBER-03]
4. Open `/loans/{number}` with the loan number from step 1 by typing the address. → The heading "Not your loan" and none of the loan's lines. [LOAN-04]
5. Click "Sign out". → "You are signed out." [MEMBER-04]

**Expected outcome:** member2 can neither list nor open member1's loan. [MEMBER-03, LOAN-04]

---

## Appendix — Traceability: criteria covered by journeys

| Screen | Criterion IDs | Journeys |
|---|---|---|
| S1 Sign-in and My loans | MEMBER-01…04 | J01, J02, J03 |
| S2 Catalogue | SHELF-01…04 | J01, J02, J03 |
| S3 Loan page | LOAN-01…04 | J01, J02, J03 |

Criteria not walked by any journey step should be tested directly from the screen document: none.
