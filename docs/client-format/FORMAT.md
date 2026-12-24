# Document format: screen requirements and user journeys

This file describes the structure of two Markdown document kinds that the platform imports:

- a **screen-requirements document**: screens, each with descriptive text and a list of numbered acceptance criteria;
- a **journeys document**: end-to-end journeys whose numbered steps name an actor, describe an action and its expected result, and cite criterion IDs from the screen-requirements document.

It describes structure only. Two complete documents in this format are given as examples:

- `screen-requirements.md` and `journeys.md` (the Service Desk demo website; correct documents, angle-bracket placeholders such as `<number>`);
- `example/screen-requirements.md` and `example/journeys.md` (a small made-up lending library; curly-brace placeholders such as `{number}`, and three **deliberate problems** marked with HTML comments, for testing problem reports).

Words in angle brackets below (`<title>`, `<ID>`) stand for any text of that kind.

---

## 1. Common to both documents

### 1.1 File and title

- Markdown, UTF-8. A file holds one document.
- The first line is a level-1 heading: `# <product name> — Screen Requirements` or `# <product name> — User Journeys`. The separator is an em dash (`—`) with spaces; the title text is free and is not used to recognise the kind (the project configuration says which kind a document is).

### 1.2 Header block

Directly under the title: one line per field, each written `**<Key>:** <value>`, for example `**Document type:** …`, `**Audience:** …`, `**Companion document:** …`, `**Version:** <number> — <month year>`. The set of keys is open; the block is document-level text.

### 1.3 Separators, comments and typography

- A line made only of `---` separates major parts (the introduction, the screen map, each screen, each journey, the appendix). It carries no meaning.
- HTML comments (`<!-- … -->`) carry no meaning and are ignored. They may sit between list items.
- **Exact visible texts** are written in double quotes: `"Save changes"`. The source documents use straight quotes, but curly quotes (`“ ”`, `‘ ’`), dashes (`–`, `—`) and the ellipsis character (`…`) may appear and are compared as their plain forms (DEC-051 item 4). An ellipsis inside a quote marks left-out words.
- **Backticks** hold addresses, ID formats and technical values: `` `/orders/<number>` ``, `` `PREFIX-01` ``.
- **Placeholders** inside quoted text or addresses stand for values. Two styles exist and must both be accepted: curly braces (`{date}`, `{n}`, `{name}`) and angle brackets (`<date>`, `<count>`, `<number>`). A document normally uses one style. A record-number format may also be shown with a letter or filler instead of digits (`ABC-n`, `XY-000123`).
- The arrow `→` (U+2192) appears in prose in both kinds (for example a sequence of statuses `A → B → C`, or "button → result"). Only in a journey step does it separate the action from the expected result.
- Bold (`**…**`) is used for emphasis inside prose as well as for labels and IDs.

### 1.4 ID-like text

Text of the form `PREFIX-NUMBER` (prefix: an uppercase letter followed by uppercase letters or digits; number: one or more digits) appears in many places: criterion definitions, mentions of other criteria in prose ("see `PREFIX-04`", "works as in PREFIX-08"), record numbers shown by the application (an order or loan number), and tables. **Its position decides what it is**: see 2.6 for criterion definitions and 3.5 for cited IDs. Everything else is ordinary text.

---

## 2. Screen-requirements document

### 2.1 Order of parts

1. Title and header block (1.1, 1.2).
2. **Numbered front sections**, each a level-2 heading `## <n>. <title>` with level-3 subsections `### <n>.<m> <title>`. Typical ones, in this order:
   - `## 1. Introduction` with subsections such as: what the application is; **roles in scope** (a table: role, who, summary of rights; a role may also list its accounts); **test environment** (entry point, accounts needed, data assumed to exist, test data, screen sizes, language); **conventions used in this document** (quoting, placeholders, record-number formats, what each screen section contains); **shared vocabularies** (tables of words used on many screens, such as statuses) and general rules.
   - `## 2. Screen map`: a table with one row per screen: screen number (`S1`, `S2`, …), screen name, how it is reached, and one column per role with `✓`, `✗` or a short note.
3. **Screen sections**, in screen-number order (2.2).
4. **Appendix sections** (optional), each `## Appendix <letter> — <title>`, for example cross-screen rules. An appendix may hold criteria in the same form as a screen (2.6).

Everything outside screen sections (header block, front sections, appendix text) is **document-level text**: stored once as a document-level section (DEC-051 item 4).

### 2.2 A screen section

- Starts with a level-2 heading `## S<n>. <screen name>`: the letter `S`, a whole number, a full stop, a space, the name. The name may contain parentheses and dashes, for example `## S7. Order detail (wide and narrow screens)`.
- Ends at the next level-2 heading (another screen, an appendix) or the end of the file.
- May contain level-3 sub-headings `### S<n>.<m> <name>` (for example `### S4.1 Search`). They belong to the screen; they are part of its text.
- A screen may describe two variants of itself (for example a variant for one record and a variant for all records) under sub-headings, and still have one criteria list.

### 2.3 Screen text

Everything in a screen section except its criteria list is the **screen text**, stored once per screen and linked from each of its criteria. It is made of:

- **Labelled parts**, each starting with a bold label ending in a colon: for example `**Purpose:**`, `**Who:**`, `**Rules:**` or `**Empty state:**`. The set of labels is open: a parser must accept any bold label that ends in a colon. A label's value is either the rest of the line or the block that follows (a bullet list, a numbered list, a table, paragraphs).
- Bold labels may also start a bullet item inside a list (`- **Search** — placeholder "…"`).
- **Tables** (fields with rules, messages, situations and what is shown).
- **Note blocks**: a quote line such as `> **Test note:** <text>`.
- A situation table may stand in for most of a screen (for example a list of error pages), followed by its criteria.

The screen text counts as requirement text for quotes and typed values, but is not a case to cover; the criteria are the cases (DEC-051 item 4).

### 2.4 The criteria list

- Introduced by the line `**Acceptance criteria:**` inside the screen section (or directly by the list in an appendix).
- Followed by a bullet list. Each item is exactly one criterion.
- The list ends at the first line that is not a list item (ignoring blank lines and HTML comments that sit between items), at a `---` line, or at the next heading.
- Each screen section has at most one criteria list, placed last in the section.

### 2.5 A criterion

```
- **<ID>** <criterion sentence>
```

- A hyphen, a space, the ID in bold, a space, then the criterion sentence to the end of the line. In the examples every criterion is one line, however long; a parser may also accept indented continuation lines.
- The **criterion sentence** is the requirement's expected result. It may hold several clauses separated by semicolons, including negative cases ("…; a wrong password keeps the page at … and shows "…""). It may quote exact texts, use placeholders, give examples ("for example …"), and mention other criterion IDs or record numbers in passing.

### 2.6 Criterion IDs

- **Definition position:** an ID is defined only by the bold `PREFIX-NUMBER` at the very start of a criteria-list item. The pattern is `^[A-Z][A-Z0-9]*-\d+$`.
- **Prefixes and numbers** are chosen by the author. Seen in practice:
  - one prefix per screen, numbers two digits with a leading zero, counting from `01` within each screen (`ABC-01`, `ABC-02`, …; the made-up example uses `MEMBER-`, `SHELF-`, `LOAN-`);
  - one prefix for the whole document with three-digit numbers that are not in document order (the Service Desk example: `SD-001` to `SD-025`, with `SD-007` in an appendix).

  A parser must assume neither. IDs are compared as exact strings (`ABC-01` and `ABC-1` differ).
- **Not definitions:** ID-like text anywhere else: in screen text ("see `ABC-04`"), in the middle of another criterion's sentence, in tables, in the screen map, in quoted texts, and record numbers shown by the application (`LOAN-2048`), even when they share a prefix with real criteria.
- **Problems to report:** a criteria-list item that does not start with a bold ID (no ID is invented); the same ID defined twice.

### 2.7 Skeleton

```
# <Product> — Screen Requirements

**Document type:** <text>
**Companion document:** `<journeys file>` (<text>)
**Version:** <text>

---

## 1. Introduction

### 1.1 <title>
<prose, lists, tables>

---

## 2. Screen map

| # | Screen | Reached from | <role> | <role> |
|---|---|---|---|---|
| S1 | <name> | <text> | ✓ | ✗ |

---

## S1. <screen name>

**Purpose:** <text>
**Who:** <text>

**What is on it:** <text or list>

**Rules:**
- <rule>

**Acceptance criteria:**
- **<ID>** <criterion sentence>
- **<ID>** <criterion sentence>

---

## Appendix A — <title>

- **<ID>** <criterion sentence>
```

---

## 3. Journeys document

### 3.1 Order of parts

1. Title and header block (1.1, 1.2). The companion-document line says that IDs in square brackets are defined in the screen-requirements document.
2. `## 1. How to use this document`, holding:
   - prose on what a journey contains;
   - `**Environment:** <entry point and notes>`;
   - `**Accounts referred to below:**` followed by a table whose first column is the account name (often bold), the second its role, and optional further columns (notes, what the account can reach). These names are the **actor names** used in journeys;
   - optional paragraphs such as `**Data:**` and `**Side effects:**`;
   - `**Journey index**` (bold, no colon) followed by a table: journey ID, journey title, actor or actors.
3. **Journeys**, each separated by `---` (3.2).
4. `## Appendix — Traceability: <title>` (3.8).

### 3.2 A journey

```
## <journey ID> — <journey title>

**Actor:** <name>                      (or **Actors:** <names>)
**Goal:** <text>                        (optional)
**Preconditions:** <text>               (optional)

**Steps and expected results:**
1. <step>
2. <step>

**Expected outcome:** <text> [<IDs>]    (optional)

**Alternative / negative paths:**       (optional)
- **<path ID> <short title>:** <text> [<IDs>]
```

- **Heading:** `## J<nn> — <title>`: the letter `J`, two digits (`J01`, `J02`, …), an em dash with spaces, the title. A title may contain parentheses.
- A journey ends at the next level-2 heading or a `---` line.
- Labelled lines (`**Goal:**`, `**Preconditions:**`) may be missing; any other bold-labelled line is kept as journey text.

### 3.3 Actors

- `**Actor:**` (one) or `**Actors:**` (several). The value lists actor names separated by commas, "and", "+" or ", then". A name may be followed by a role note in parentheses, for example `<name> (answers), <name> (observes)`. A value may also be a description instead of an account name (for example "a newly created account", "Any"); such names are matched against actor aliases or reported.
- The names are the account names from the accounts table, or aliases for them.
- An actor line can carry a parenthetical instruction, for example "(run twice, the second time as <name>)": text in parentheses is a note, not an extra actor.

### 3.4 Steps

- The steps follow the line `**Steps and expected results:**` as an ordered list `1. `, `2. `, … . Each item is one step, on one line.
- **Form:** `<action> → <expected result> [<ID>, <ID>]`.
  - The action comes first. The arrow `→`, with a space on each side, separates it from the expected result.
  - The **expected result** may be missing: the step then has no arrow (for example `3. Click "Catalogue".`), or no arrow but cited IDs (`4. Choose an option [<ID>]`).
  - A step may contain a second arrow when the step does two things: `<action> → <result>; <second action>. → <second result> [IDs]`.
  - The **cited IDs** are one bracket group at the end of the line: `[` IDs separated by `, ` `]`. They may be missing.
- **The step's actor:**
  - A step that starts with `As <actor name>, ` is performed by that actor.
  - Otherwise the step takes the previous step's actor. In a one-actor journey it is the journey's only actor.
  - Other wordings that name an actor inside a step also occur: "Sign in as <name>", "Sign in again as <name>", "As the <alias>, …". They are matched against actors and aliases.
- **References inside a step:** placeholders (`{date}`, `<number>`), typed values in double quotes, addresses in backticks, and references to earlier steps ("the order number from step 3"). Steps never rely on fixed record numbers or fixed counts (DEC-051 item 12).
- **Problems to report** (DEC-051 item 3): the first step of a several-actor journey names no actor; a step names two actors; a journey whose steps are not a numbered list. Some journeys present their cases as a **table** (`| Situation | Expected | IDs |`) instead of numbered steps: such a journey is reported.

### 3.5 Cited IDs

- Only IDs **inside square brackets** count as cited. ID-like text elsewhere in a step, path or outcome (a record number, an ID in prose) is ignored.
- Several bracket groups can appear in one alternative-path item, each after the clause it supports: `<action> → <result> [<ID>, <ID>]; <other clause> [<ID>]`.
- Each cited ID is checked against the criteria defined in the screen-requirements document.

### 3.6 Expected outcome

`**Expected outcome:** <text>`, optionally ending with a bracket group of IDs. One paragraph after the steps. Optional; kept with its cited IDs.

### 3.7 Alternative paths

- Introduced by a bold line such as `**Alternative / negative paths:**` (also seen: `**Negative path:**`).
- A bullet list; each item is one path:
  - `- **<journey ID>-<letter> <short title>:** <text> [<IDs>]`, for example `- **J01-A Wrong password:** …`.
  - The path ID is the journey ID, a hyphen and one capital letter (`J01-A`, `J01-B`, …), at the start of the bold part.
  - Variations: the colon may sit outside the bold part, or there may be no colon and the bold part ends before a parenthetical or a lower-case continuation (`- **J01-C Opening a page of another role** (noted elsewhere) while signed in → …`).
- The text may start at a step ("at step 7, …"), name an actor ("As <name>, …"), contain arrows, and contain several bracket groups. A path item may have no cited IDs.

### 3.8 Traceability appendix

- Heading `## Appendix — Traceability: <title>`.
- A table with the columns: screen (screen number and name), criterion IDs, journeys.
  - The IDs cell is a comma-separated list (`ABC-01, ABC-05`) and/or a **range** written with the ellipsis character: `ABC-01…06` means `ABC-01` to `ABC-06`, with the same prefix and the same zero padding.
  - The journeys cell is a comma-separated list of journey IDs, optionally with path IDs in parentheses (`J01 (J01-E)`).
- Then one sentence listing criteria not walked by any journey step, each ID in bold, for example "Criteria not walked by any journey step should be tested directly from the screen document: **ABC-03**, **DEF-11**." The word "none" may stand in for the list.
- The appendix is informational. An importer may compare it with the cited IDs it found, but it does not define or cite anything.

### 3.9 Skeleton

```
# <Product> — User Journeys

**Document type:** <text>
**Companion document:** `<screen file>` — every ID in square brackets is defined there.
**Version:** <text>

---

## 1. How to use this document

<prose>

**Environment:** <text>

**Accounts referred to below:**

| Name | Role | Notes |
|---|---|---|
| **<actor name>** | <role> | <text> |

**Journey index**

| ID | Journey | Actors |
|---|---|---|
| J01 | <title> | <names> |

---

## J01 — <title>

**Actors:** <name> (<note>), <name>
**Preconditions:** <text>

**Steps and expected results:**
1. As <name>, <action>. → <expected result> [<ID>, <ID>]
2. <action>. → <expected result> [<ID>]
3. <action>.
4. As <other name>, <action> with the <value> from step 2. → <expected result> [<ID>]

**Expected outcome:** <text> [<ID>]

**Alternative / negative paths:**
- **J01-A <short title>:** at step 2, <text> → <result> [<ID>]

---

## Appendix — Traceability: <title>

| Screen | Criterion IDs | Journeys |
|---|---|---|
| S1 <name> | <ID>…<nn> | J01 |

Criteria not walked by any journey step should be tested directly from the screen document: **<ID>**.
```

---

## 4. What the deliberate problems in `example/` test

| File | Where | Problem | Expected report |
|---|---|---|---|
| `example/screen-requirements.md` | S3, criteria list | A criterion item with no bold ID | "criterion without an ID"; no ID invented |
| `example/screen-requirements.md` | S3, Rules | `LOAN-2048`, a loan number in a sentence, shares the `LOAN-` prefix with real criteria | nothing: it is not a definition |
| `example/journeys.md` | J03, step 1 | The first step of a two-actor journey names no actor | "first step names no actor" |

The Service Desk documents (`screen-requirements.md`, `journeys.md`) contain no problems: an importer should report none for them, find 25 criteria (SD-001 to SD-025, 24 in screen sections and 1 in an appendix), 13 screen sections and 3 journeys.
