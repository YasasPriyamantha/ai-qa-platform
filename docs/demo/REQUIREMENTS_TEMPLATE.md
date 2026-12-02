# Requirements template

We turn each requirement you write into an automated browser test. Our tool reads the document automatically, so please follow the layout below exactly. What you write inside each part is up to you.

## The layout of one requirement

- **Heading:** `## <ID>: <Title>`, for example `## ACC-001: Change the display name`.
  - The ID is a short prefix in capital letters, a hyphen and a number, such as `ACC-001` or `LOGIN-2`. Use each ID once, and never reuse it for something else.
  - The title is a short summary.
- **`Status: Active`**. Write `Retired` instead only for a requirement that no longer applies.
- **`Priority:`** one of `Critical`, `High`, `Medium` or `Low`.
- **`Role:`** (optional) the kind of test account the test signs in with. Write it as one lowercase word made of letters, digits, `-` or `_`, starting with a letter, for example `customer` or `admin`. The same word names the test account for that role, so use it again when you send us the account details. Leave the line out if no sign-in is needed.
- **`### Description`**: what the user does and why, in your own words.
- **`### Expected result`**: what the user sees when everything works: the page they reach, and the headings, buttons and messages shown.
- **`### Negative cases`** (optional): one line for each thing that can go wrong, written as `- <what goes wrong>: <what the user should see>`. The first colon followed by a space separates the two parts, so don't put another colon before it. Both parts are needed.

Leave a blank line between the parts. Keep the field names and section headings in English, exactly as shown, even if your site is in another language.

## Exact on-screen text: the most important rule

The tests compare the words on the screen with the words in your document. For every message, heading, button, link and field label:

- copy the text exactly as it appears on screen, with the same capital letters, spelling and punctuation;
- put it between backticks, like `Save changes`, so it is clear where the text starts and ends.

Do the same for anything the user types (but never a real password: write "the account's password" instead), and for page addresses, written from the first `/`, like `/account`.

Approximate wording such as "a success message appears" can't be turned into a test. If you don't know what should happen, don't guess: add a section `### Unresolved` that says what is unclear, and we'll leave that requirement out until it is answered.

## Example

```markdown
## ACC-001: Change the display name

Status: Active
Priority: Medium
Role: customer

### Description

A signed-in customer can change the name shown on their account, on the Account settings page.

### Expected result

On the page `/account`, the heading `Account settings` is shown. When the customer types `Alex Tester` into the field labelled `Display name` and clicks the button `Save changes`, the message `Your changes have been saved.` is shown.

### Negative cases

- Empty name: when the customer clears the field labelled `Display name` and clicks `Save changes`, nothing is saved and the message `Please enter a display name.` is shown.
- Name too short: when the customer types `A` into the field labelled `Display name` and clicks `Save changes`, nothing is saved and the message `The name must be at least 2 characters long.` is shown.
```

## Good to know

- Today a test can check that a page address is reached, that a heading, button, link or field is shown, and that a message is shown. It can't yet check that something disappears, that a button is disabled, what a field contains, or how many items a list has.
- Write one requirement for each behaviour you want tested.
- Never put passwords or personal data in the document. Send account details separately, as the site checklist asks.
- Please send the document as a plain-text file (`.md` or `.txt`). If you write it in Word or Google Docs, paste it into a plain-text file before sending, so that the backticks and line breaks survive.
