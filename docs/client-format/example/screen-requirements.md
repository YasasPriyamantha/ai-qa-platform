# Lending Library — Screen Requirements

**Document type:** Business requirements, written per screen (made-up example)
**Audience:** Testers who use the website through a browser only
**Companion document:** `journeys.md` (journeys that cite the IDs below)
**Version:** 0.3 — January 2027

<!-- This is a made-up example for the document format. Together with journeys.md it contains three deliberate problems (two here, one there), each marked with an HTML comment that starts with "deliberate". -->

---

## 1. Introduction

### 1.1 What the lending library app is

Members of a small lending library find books in the catalogue and ask to borrow them. A librarian at the loan desk lends the book with a due date and later marks it returned.

### 1.2 Roles in scope

| Role ID | Accounts | Summary of rights |
|---|---|---|
| **member** | member1, member2 | Searches the catalogue, asks to borrow a book, and sees **their own** loans only. |
| **librarian** | librarian1 | Sees every loan, lends a waiting loan with a due date, and marks a lent book returned. |

### 1.3 Test environment

- **Entry point:** `/sign-in` on the address where the app runs.
- **Accounts:** member1 and member2 (role member) and librarian1 (role librarian). Card numbers and PINs are supplied separately.
- **Data assumed to exist:** at least one book with free copies (for example "The Quiet Harbour" by "M. Okafor") and one book with no free copy. Other loans may already exist; never expect a fixed loan number.
- **Test data:** search text "Harbour"; search text with no match "zzzz"; due date "2027-05-01"; invalid due date "01/05/2027".

### 1.4 Conventions used in this document

- Exact visible texts are in double quotes. Placeholders are written in curly braces: `{number}` is a loan number, `{title}` a book title, `{member}` a member's account name, `{date}` a date as YYYY-MM-DD, `{query}` the typed search text, `{status}` one of "Waiting", "Lent" and "Returned".
- Each screen section has: Purpose, Who, What is on it, Rules, and **numbered acceptance criteria**. Criterion IDs use one prefix per screen: `MEMBER-` (S1), `SHELF-` (S2), `LOAN-` (S3).

---

## 2. Screen map

| # | Screen | Address | member | librarian |
|---|---|---|---|---|
| S1 | Sign-in and My loans | `/sign-in`, `/my-loans` | ✓ | sign-in only |
| S2 | Catalogue | `/catalogue` | ✓ | ✓ (no borrowing) |
| S3 | Loan page | `/loans/{number}` | ✓ own loans only | ✓ |

---

## S1. Sign-in and My loans

**Purpose:** Let a member or librarian sign in, and show a member their loans.
**Who:** Signed-out visitors (sign-in); role member (My loans).

**What is on it:**
- Sign-in page: heading "Library sign-in", fields "Library card" and "PIN", button "Enter".
- My loans (`/my-loans`): heading "My loans", a link "Catalogue", a table with the columns "Loan", "Book", "Status" and "Due", and a button "Sign out".
- The librarian's home page is the loan desk (`/desk`, heading "Loan desk"), which lists every loan with the same columns plus "Member".

**Rules:**
- A wrong card or PIN keeps the visitor on `/sign-in` with "That card and PIN do not match."
- My loans lists only the signed-in member's loans. The "Due" cell is empty until the loan is lent.

**Acceptance criteria:**
- **MEMBER-01** The page `/sign-in` shows the heading "Library sign-in", the fields "Library card" and "PIN", and the button "Enter".
- **MEMBER-02** Signing in as member1 or member2 opens `/my-loans` with the heading "My loans", signing in as librarian1 opens `/desk` with the heading "Loan desk", and a wrong PIN keeps the page at `/sign-in` with "That card and PIN do not match."
- **MEMBER-03** My loans lists every loan of the signed-in member and no loan of another member, with the columns "Loan", "Book", "Status" and "Due"; for example member2 never sees a loan that member1 asked for.
- **MEMBER-04** Clicking "Sign out" opens `/sign-in` with the message "You are signed out."

---

## S2. Catalogue

**Purpose:** Find a book and ask to borrow it.
**Who:** Role member and role librarian. Only members can borrow.

### S2.1 Search

**What is on it:** Heading "Catalogue", a field "Search titles", a button "Search", and a results table with the columns "Title", "Author" and "Copies free".

**Rules:** The search matches any part of a title, ignoring capital letters. No match shows "No books match {query}.", for example "No books match zzzz."

### S2.2 Borrowing

**What is on it:** A button "Borrow" in each result row, shown only to members and only when "Copies free" is above 0.

**Rules:** Clicking "Borrow" creates a loan with status "Waiting" for the signed-in member and opens its loan page (S3) with the message "Loan {number} is waiting for the desk."

**Acceptance criteria:**
- **SHELF-01** Searching for "Harbour" lists "The Quiet Harbour" with its author "M. Okafor" and its number of free copies.
- **SHELF-02** Searching for text that matches no title (for example "zzzz") shows "No books match zzzz." and no results table.
- **SHELF-03** As a member, clicking "Borrow" on a book with free copies opens `/loans/{number}` with the message "Loan {number} is waiting for the desk." and the line "Status: Waiting".
- **SHELF-04** "Borrow" is not shown on a book whose "Copies free" is 0, and never shown to librarian1.

---

## S3. Loan page

**Purpose:** Show one loan, and let the librarian lend it and mark it returned.
**Who:** Role member, for their own loans only; role librarian, for every loan.

**What is on it:** Heading "Loan {number}"; the lines "Book: {title}", "Member: {member}" and "Status: {status}"; once lent, the line "Due: {date}". For librarian1 only: while the status is "Waiting", a field "Due date" and a button "Lend"; while the status is "Lent", a button "Mark returned".

**Rules:**
- Loan numbers are the letters LOAN, a hyphen and four or more digits; the desk usually reads them aloud, as in "please collect LOAN-2048 at the desk". <!-- deliberate: "LOAN-2048" here is a loan number inside a sentence, not a criterion ID -->
- The due date must be a real date written as YYYY-MM-DD.
- A member who opens another member's loan sees the heading "Not your loan" and none of its details.

**Acceptance criteria:**
- **LOAN-01** A member opening one of their own loans sees the heading "Loan {number}" and the lines "Book: {title}", "Member: {member}" and "Status: {status}".
- **LOAN-02** As librarian1, typing "2027-05-01" into "Due date" on a waiting loan and clicking "Lend" shows "Loan {number} is lent until 2027-05-01." and the lines "Status: Lent" and "Due: 2027-05-01".
- **LOAN-03** Clicking "Lend" with "Due date" empty or written as "01/05/2027" shows "Enter the due date as YYYY-MM-DD." and the status stays "Waiting".
<!-- deliberately missing ID: the next criterion has no ID on purpose; an importer must report it and must not invent one -->
- As librarian1, clicking "Mark returned" on a lent loan shows "Loan {number} is returned." and the line "Status: Returned".
- **LOAN-04** A member opening the address of another member's loan sees the heading "Not your loan" and none of the loan's lines.
