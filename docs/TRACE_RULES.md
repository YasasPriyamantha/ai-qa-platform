# Trace and coverage rules (DEC-053)

These rules decide which requirements each check of a journey or actor scenario proves, and what a plan leaves uncovered. `plan` applies them, and so does every render-time check (`generate`, `validate`, `approve`). Scenarios without actors keep their earlier rules.

## Terms

- **A journey part** is a journey step (with its `actorId`), the scenario's alternative path or the outcome. A step's expected result is its text after "→". A part is held on its whole text.
  - **The chosen path's part** is the part of the scenario's alternative path (its `journey.pathId`). A main-path scenario has none.
  - **The other parts** are other actors' steps and the outcome.
  - **A cited part** is a journey part that cites at least one ID the scenario lists.
- **A quoted text** is a text between double quotes (straight or curly, after `foldTypography`), or a backticked text that is not an address.
- **An address** is a backticked text that starts with `/`.
- **"Shortest"** means fewest characters of `expectedResult`, with ties broken by the scenario's listed order.
- **"For example"** and the absence words in R7 match without regard to case.
- **Word counts** are taken on the canonical text (D1), each placeholder counting as one word.
- **Step N** is the step's 1-based position in the stored scenario. At `plan`, a refusal's `step N:` is then renamed to the model's own step number, as every refusal is today; log lines keep `stored step N`.

## Definitions

- **D1. Canonical text.** One shared module produces it, for `plan` and for every render-time check:
  - whitespace is collapsed and backticks removed, as `normalise` does;
  - `{{saved:x}}` becomes `<s>`, where `s` is the slot of the template that the save of `x` reads (`x` itself when that save has no `saveAs`); the document's placeholder styles `<x>` and `{x}` are treated as the same;
  - `{{run}}` is removed;
  - typography is folded as `foldTypography` does.

  Comparisons are case-sensitive, and a match never starts or ends inside a word.
- **D2. Bounded placeholders.** A document placeholder whose name is not the slot of any save template in the scenario matches exactly one whole value from:
  - the scenario's actor IDs and their configured aliases;
  - the canonical values typed by `fill` or `select` in earlier steps of the scenario (never credential placeholders).

  If a check's whole text is exactly one such value, it is compared literally and never matches a bare placeholder.
- **D3. Holding.** A text holds a check text when its canonical form contains the check text's canonical form, with placeholders matched as in D1 and D2.
  - A check text of one or two words is held only where it equals one whole quoted text or one address.
  - A check text made only of saved placeholders is exempt from that rule.
- **D4. A requirement's own text** is its `expectedResult` and its `negativeCases` (each read as `condition: outcome`), never its section's screen text.
- **D5. Example spans.**
  - Split each text into clauses at `.` and `;` outside double quotes and backticks.
  - Inside a clause, an example span runs from "for example" to the next `)` outside quotes and backticks when "for example" directly follows `(`, or else to the end of the clause.
  - Sentences that begin with "Example:" are not treated as example spans.
- **D6. A check's page** is the path of the last `goto` step or `url` check on its actor's page (the actor together with the step's `page`: none, tab or session).
- **D7. The address of a held text** is the nearest address before the quoted text that holds the check, outside example spans. It is looked for in its own clause first, then in the earlier clauses of the same requirement. When the held text isn't inside a quoted text, the address is the nearest address before the held text, in the same way.
- **D8. Fitting.** A requirement fits a check when a clause of its `expectedResult` (not its negative cases) holds the check, and the held text in that clause fits. A held text fits the check when either:
  - its address exists and matches the check's page, comparing whole paths segment by segment, where a placeholder or a record number matches exactly one segment;
  - or it has no address, and its clause names the check's actor (ID or alias) as a whole token outside example spans.

## Credit

**The text of a check:**

| Assertion | Its text |
|---|---|
| `text`, `value`, `url` | its value |
| `visible`, `hidden`, `disabled` with a target | the target's name |
| `order` | each item |
| `count` | its number (see Counts) |
| `hidden` without a target | none (R7) |

For each text of a check:

- **R1.** Take the check's actor's first journey part, in journey order, that holds the text and cites an ID the scenario lists. If there is none, take the chosen path's part, if it holds the text and cites a listed ID. Only that one part is used. It credits every listed ID it cites whose own text holds the text.
- **R2.** Otherwise, credit the shortest listed requirement whose own text holds the text and which fits (D8).
- **R3.** Otherwise, take the first cited part that holds the text: the actor's parts first, then the chosen path's part, then the other parts, in journey order. It credits its last listed cited ID, last in the part's own citation order. Log once: `credited by <part>'s last cited ID: stored step N`, where `<part>` is the part's name.
- **R4.** Otherwise, credit the shortest listed requirement whose own text holds the text.
  - If none does, but the screen or document text of a listed requirement holds it (its sections, as `sectionsOf` gives them), the check stands and credits nothing. Log once: `no requirement holds it: stored step N`. The listed requirements are those of the current round: when the requirement whose screen text holds the check is removed, the next round refuses the check.
  - Otherwise the check is refused, with: `step N: expected "X" is not in the text of <listed IDs>`, plus ` or the journey` when the scenario has one. `X` is the check's text as written; for a count, its value. Unlisted requirements, and parts that cite no listed ID, never save a check from refusal. Every expected text still comes from document text (DEC-041 §1).
- **R5.** A text of 3 or more words also credits every other listed requirement whose own text holds it and which fits.
- **Also matches.** After R1–R5, every other listed requirement whose own text holds the text, whatever its length, is logged once per step as `also matches SD-…: stored step N`, and credits nothing.
- **R6.** A step's `requirementIds` is the union of its texts' credits, in the scenario's listed order.
- **Counts.** A count's number is N, in `N` or `at most N`.
  - An exact count of 0 or 1 credits nothing and needs no holder.
  - Any other count must be held. For counts, "holds" in R1–R4 means contains N as a whole number, not inside a date, a time or a record number, in place of D3. It is credited by R1–R4, with no R5.
  - R4's screen-text step doesn't apply to counts, because screen and document text hold list numbers such as "10.". A count that no listed requirement's own text and no cited part holds is refused.
- **R7. Checks of absence** (an expect step with no text, which is a `hidden` check without a target). The step's IDs are the union of what steps 1 and 2–3 give:
  1. **Scope text.** If its scope (`within.containing`) holds literal text besides saved values, the run marker and values typed in earlier steps, the scope's whole canonical text (D1) is credited under R1–R5, as if it were checked. If nothing holds it, it credits nothing and is not refused.
  2. **Find one journey part:**
     - the first part of the check's actor whose text names the check's page as an address (segment match as in D8), when the last `goto` or `url` check on the actor's page comes after that page's last click, press or back;
     - otherwise, or when no part names the page, the part that gave R1 or R3 credit to the previous check on the actor's page, if no `goto`, click, press or back on that page comes between the two.
  3. **That part credits** each listed ID it cites whose `expectedResult` has a clause, outside example spans, containing one of: "never", "nobody else", "no other", "nothing else", "does not list", "not listed", "does not change", "do not change".
  4. **When steps 1–3 give no ID,** the step has no IDs. Log `absence check without requirement: stored step N`. The step is never refused.
- **The "own sentence" rule stays:** screen or document text alone never credits a requirement.
- **Bare-number presence checks** (a check whose text is only a saved value, inside a row) keep D3's exemption and go through R1–R6. Their credits are often wrong; this is a recorded limitation.

## Derived quotes

For each credited requirement, the plan stores in `expectedResults` the raw document text (not canonicalised) of the clause that holds its checks, including the clause's final `.` or `;`. Each requirement and clause is stored once. The clause is chosen like this:
- **R1, R2, R4 and R5:** the first clause of the requirement's own text that holds the check.
- **R3:** the clause of the part's expected result that holds it, or else of the part's whole text.
- **R7 through a part:** the requirement's first clause that contains an absence word.
- **R7 through its scope text:** as for the rule that credited it.
- **Counts:** the clause that holds the number.

## Removal and repeat

- A requirement that the scenario lists but no check credits is removed, and logged as `requirement SD-… removed: no check credits it`.
- R1 and R3 depend on the listed set, so credit is derived again after any removal, until nothing more is removed.
- **At render time,** the stored list is used as it stands; nothing is removed.

## Coverage

- **C1. Items** are the quoted texts of each clause, outside example spans, from:
  - each listed requirement's own text (the list after removal);
  - each cited journey part: from a step's expected result only, and from a path's or the outcome's whole text.

  Skipped are items that:
  - are made only of placeholders;
  - contain a record number (letters, a hyphen and digits, such as `REQ-0042`);
  - equal a value the scenario types.

  Each owner, item and address is listed once. An item's address is the nearest address before it in its clause, outside example spans; it is shown, never used to decide coverage.
- **C2. An item is covered:**
  - **for a requirement,** by a check credited to that requirement whose canonical text contains it. In the item, a saved name corresponds to `<x>`, and any other placeholder to the D2 values;
  - **for a journey part,** by a check of the part's actor (any actor, for a path or the outcome) whose canonical text contains it;
  - **in either case,** also when it equals the name of a target that was clicked, filled in, selected or pressed a key in: by any actor, for a requirement's item; by the part's actor (any actor for a path or the outcome), for a part's item.

  Pages are not used.
- **The stored shape:** `coverage: { items: [{ owner, item, clause, address, covered }] }`, where:
  - `owner` is a requirement ID, or the part's name: `step 3`, `the outcome` or `path J01-B`;
  - `item` is canonical;
  - `clause` is raw;
  - `address` is a string or `null`.

## Changes

- Phase 10 T3 (plan T3 AC1–AC2, DEC-052 decision 5): `saveAs` (D1, D2) and an actor's second page (D6, R7.2); no change for steps without them.
