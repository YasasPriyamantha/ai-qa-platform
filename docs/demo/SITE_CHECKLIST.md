# Site checklist

Please answer these questions about your site and the workflows you'd like to see tested. Each question says why we ask. Short answers are fine, and "don't know" is a useful answer too.

## 1. Web address

What is the address of the site to test?

*Why we ask:* the tool connects only to secure addresses (starting with `https://`) on the standard port, so the address can't end in a port number such as `:8443`. A plain `http://` address works only for a copy of the site running on the same computer as the tool, so it won't work for a site you host.

**Answer:**

## 2. Test site or live site

Is that address a test or staging copy of the site, separate from the live site your customers use?

*Why we ask:* the tool can't tell a live site from a test copy; it refuses only one we mark as live. Tests type into forms and click buttons, so we rely on your answer to keep them away from real customers' data.

**Answer:**

## 3. Signing in

How do users sign in? Tick everything that applies.

- [ ] A username (or email) and password form on your own site
- [ ] Single sign-on through another service, such as Google or Microsoft
- [ ] A one-time code by SMS, email or an authenticator app
- [ ] A CAPTCHA or "I'm not a robot" check
- [ ] A browser pop-up that asks for a username and password before the site opens

*Why we ask:* today the tool can sign in only through a username and password form on your own site. If the test site uses any of the others, could they be switched off for the test accounts? If not, we'll demo only pages that need no sign-in.

**Answer:**

## 4. Test accounts

Which kinds of user does the workflow involve (for example customer and admin)? For each kind, please create one dedicated test account, and send its username and password separately from the requirements document, through a channel you trust.

*Why we ask:* the tool signs in with one account for each kind of user. Using dedicated test accounts, never someone's personal account, means nothing personal is exposed, and you can switch them off after the demo. We store the passwords only on the demo computer.

**Answer** (kinds of user only, no passwords here):

## 5. Other addresses the pages use

Besides the main address, which other addresses do the pages load from or talk to? For example: a content delivery network for scripts or fonts, an `api.` address, a separate sign-in address, the `www.` version of your address, or any address the site redirects to. Your developers can see these in the browser's developer tools, on the Network tab.

*Why we ask:* for safety, the tool lets the browser reach only addresses on an approved list, and each one must be named exactly. A missing address makes pages look broken to the tool, or stops the test.

**Answer:**

## 6. Page features in the workflows to demo

Do the workflows you'd like to see use any of these?

- [ ] Content inside an embedded frame, such as a payment form, chat widget or text editor from another service
- [ ] Pop-up windows, links that open a new tab, or "Are you sure?" confirmation boxes
- [ ] File uploads
- [ ] Menus that open only when the mouse hovers over them
- [ ] Drag and drop

*Why we ask:* the tool can't handle these yet. Knowing now lets us choose workflows that show it fairly, and present the rest honestly as current limits.

**Answer:**

## 7. Test data

May the tests create data on the test site, such as new records or comments? Does any step do something that can't be undone or that reaches real people, such as a payment, an email, an SMS or a notification?

*Why we ask:* each new test runs three times before we accept it, and again every time we run the tests, so whatever it does happens repeatedly. We'll leave out steps that charge money or contact real people, unless they use a sandbox or test mode.

**Answer:**
