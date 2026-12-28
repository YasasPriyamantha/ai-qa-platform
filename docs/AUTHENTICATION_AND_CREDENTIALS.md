# Authentication and Credential Security

**Document status:** Phase 2 baseline, updated in Phase 8 (T17) and Phase 9 (P4)
**Related decisions:** DEC-024, DEC-028, DEC-042, DEC-044, DEC-047, DEC-048, DEC-049, DEC-051

This document describes the security conventions for handling credentials and authentication state in the AI QA Automation Platform.

---

## 1. Overview

The platform handles two distinct categories of sensitive information:

1. **Platform-level AI provider credentials** — API keys for hosted AI model inference
2. **Project-level test credentials** — Usernames, passwords, and tokens used to authenticate with applications under test

Both categories require careful handling to prevent accidental exposure through commits, logs, reports, or AI prompts.

## 2. Platform-Level AI Provider Credentials

### 2.1 Provider keys

Only one adapter is built: OpenAI Responses (`openai-responses`, DEC-039). Only the first enabled entry in `config/ai-providers.json` is used, and its `apiKeyEnvVar` names the key; today that is `OPENAI_API_KEY`. The other names below are reserved for adapters that are not built yet (Anthropic after Phase 10, DEC-052):

| Provider | Environment Variable | Description |
|----------|---------------------|-------------|
| OpenAI | `OPENAI_API_KEY` | OpenAI API (native Responses API adapter); built and used today |
| Anthropic | `ANTHROPIC_API_KEY` | Reserved; adapter not built |
| Google | `GEMINI_API_KEY` | Reserved; adapter not built |
| Custom | `AI_PROVIDER_<PROVIDER_ID>_API_KEY` | Reserved namespace for other providers; no adapter built |

**Where the key is sent (DEC-047):** only to `https://api.openai.com/v1`, or to an `https://` address set in `.env` as `AI_PROVIDER_<ID>_BASE_URL`, without a user name, password, query or fragment. `<ID>` is the provider ID in upper case, with every character other than A–Z and 0–9 changed to `_`. Only `.env` is read for it; `config/ai-providers.json` may not set `baseUrl`.

**Key principles:**

- Each provider entry names its own key variable; the key is read from the root `.env` only, never from the shell environment.
- No universal `AI_PROVIDER_API_KEY` is assumed; this generic placeholder has been retired.
- No mandatory API gateway or proxy is required.
- Target design (one adapter is built today): switching provider does not require changes to business/agent logic.
- Custom provider secret variable names outside the reserved `AI_PROVIDER_` namespace are not allowed.
- Provider calls are disabled by default using `AI_ENABLED=false`.
- Paid API usage requires explicit user approval.

### 2.2 Storage location

Provider API keys are stored in a local `.env` file at the repository root. This file:

- Is Git-ignored and must never be committed
- Is never created automatically; users copy `.env.example` and fill in values
- Contains actual secret values (not environment variable names)

### 2.3 Separation from project configuration

Platform AI provider credentials must never be stored in:

- `project.config.json` files
- Project role profile `credentials` fields
- Any file tracked by Git

The `.env` file is the only authorized location for platform-level secrets in local development.

### 2.4 Reserved credential names

The following environment variable names are reserved for platform-level AI provider credentials and must not be used as project-role credential references:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GEMINI_API_KEY`
- Variables matching the pattern `AI_PROVIDER_*`

Today's `config/ai-providers.json` uses only `OPENAI_API_KEY`; `ANTHROPIC_API_KEY` and `GEMINI_API_KEY` wait for adapters that are not built yet. Custom provider key names outside the reserved `AI_PROVIDER_` namespace are not allowed. This prevents accidental exposure of platform secrets through project-level credential handling. Provider API keys are platform secrets, not project-role credentials.

### 2.5 Current status

- One adapter is built, OpenAI Responses. `explore`, `plan`, `requirements propose` and `ai-check --live` call it; each call needs `AI_ENABLED=true` and the key in `.env`, and a `config/ai-budget.json` file.
- Budget limits apply within one command; nothing is recorded between commands (the usage ledger was deleted, DEC-044). CI never calls an AI provider.

**Historical note:** Phase 2 originally included a generic `AI_PROVIDER_API_KEY` placeholder. This has been replaced with provider-specific key names per DEC-034 (multi-provider support). The generic placeholder was never loaded or used by platform code.

## 3. Project-Level Test Credentials

### 3.1 Roles, actors and credential references

A project configuration lists `roles` (labels) and `actors` (accounts). Each actor has one role, its own credential references and an optional `storageStatePath`; several actors may share a role (DEC-051 item 1):

```json
{
  "roles": [
    { "roleId": "customer", "name": "Customer" }
  ],
  "actors": [
    {
      "actorId": "customer1",
      "name": "Customer 1",
      "roleId": "customer",
      "aliases": ["Alice"],
      "credentials": { "username": "MYAPP_CUSTOMER1_USERNAME", "password": "MYAPP_CUSTOMER1_PASSWORD" }
    },
    {
      "actorId": "customer2",
      "name": "Customer 2",
      "roleId": "customer",
      "credentials": { "username": "MYAPP_CUSTOMER2_USERNAME", "password": "MYAPP_CUSTOMER2_PASSWORD" },
      "publicKeys": []
    }
  ]
}
```

- Actor IDs follow the role ID rules (DEC-033) and are unique, ignoring case. An alias names exactly one actor.
- Placeholders are `{{credential:<actorId>.<key>}}`, for example `{{credential:customer1.password}}`.
- With an `actors` list, a role holds no `credentials` and no `storageStatePath`; a config that mixes both is refused.

**Secret and public values (DEC-051 item 2).** Every credential is secret unless its key is in the actor's `publicKeys`:

- Without `publicKeys`, `username` is public (unless its variable name contains `PASSWORD`, `SECRET` or `TOKEN`). `"publicKeys": []` keeps everything secret.
- A key or variable name that names a password, secret or token is refused in `publicKeys`. A variable that is secret for one actor is secret for all.
- **Secret values** are refused in generated tests, scrubbed from exploration results and redacted from validation records.
- **Public values** may appear as plain text in requirements, plans, tests, evidence and AI prompts. To sign in, they are still typed through their placeholder, only on a sign-in page (§3.4).
- **Rule:** a project keeps its usernames secret (`"publicKeys": []`) when they are real people's email addresses, because public values can reach the AI provider.

**The old shape** still works unchanged: a config without `actors`, whose roles hold the credentials. Each role becomes one actor with the same ID, and all of its credentials are secret:

```json
{
  "roles": [
    {
      "roleId": "standard_user",
      "name": "Standard User",
      "credentials": {
        "username": "SAUCEDEMO_STANDARD_USER_USERNAME",
        "password": "SAUCEDEMO_STANDARD_USER_PASSWORD"
      },
      "storageStatePath": ".auth/standard_user.json"
    }
  ]
}
```

**Key principles:**

- The `credentials` object stores **environment variable names**, not actual values
- Actual credential values are loaded at runtime from the root `.env` file (`run` and `validate` also read the environment, see §3.3)
- Project configs are safe to commit because they contain only variable names

### 3.2 Environment variable naming convention

Use a consistent naming pattern for credential variables:

```
<PROJECT>_<ROLE>_<CREDENTIAL>
```

The `<PROJECT>` part is required and checked (DEC-048): it is the project ID in upper case with each `-` changed to `_`. A project whose credentials name any other variable is refused when it is loaded.

Examples:
- `SAUCEDEMO_STANDARD_USER_USERNAME`
- `SAUCEDEMO_STANDARD_USER_PASSWORD`
- `MYAPP_ADMIN_API_TOKEN`

### 3.3 Credential presence checking

The platform checks that actor credentials are present with `checkCredentialPresence()`. This function:

- Reports missing variable **names** only, never values
- Does not throw on missing credentials
- Is designed for pre-flight checks before authenticated test execution
- Is not called during ordinary project loading

`run` uses it: `run --release` refuses to start when an actor's credential is missing (for an `actors` config the message names the actor), because the failures would be recorded in the release; a plain `run` only warns (audit B5).

Loading a project configuration does not require the referenced credential environment variables to be present.

`run` and `validate` read each actor credential from the root `.env` first, then from the environment (CI secrets). `explore` reads only `.env`.

An exploration types only its own actor's placeholders (`explore --actor <actorId>`); other actors' secret values are still scrubbed from everything the AI reads (DEC-051 item 2).

In a journey exploration (`explore --journey`), each agent types only its own actor's placeholders, and every other actor's secrets are scrubbed, from page content and from goal messages.

### 3.4 Sign-in pages (DEC-049)

Actor credentials, secret or public, are typed through their placeholder only on sign-in pages: the entries of the project's optional `signInPages`, or `baseUrl` when it is absent. This holds during exploration (the gateway refuses a credential placeholder anywhere else) and in newly generated tests (the `credential()` helper fails the test on any other page). Tests approved before T13 lack this check until they are planned, generated, validated and approved again (DEC-049 items 4 and 6).

## 4. Authentication State Files

**Deferred (DEC-042 §3.3):** `storageState` is not used yet. `storageStatePath` is checked when the config loads (§4.3), but no command creates or reads the file.

### 4.1 Sensitivity

Authentication state files (Playwright `storageState` JSON) may contain:

- Session cookies
- Authentication tokens
- Bearer tokens
- Refresh tokens
- Other session identifiers

These are **secrets** and must be treated with the same care as passwords.

### 4.2 Storage location convention

Authentication state files must be stored within the project workspace in a restricted location:

```
<project-workspace>/.auth/<role-id>.json
```

Example paths:
- `project-data/saucedemo/.auth/standard_user.json`
- `project-data/saucedemo/.auth/admin.json`
- `project-data/myapp/.auth/power-user.json`

The `.auth/` directory:
- Is Git-ignored via `**/.auth/` in `.gitignore`
- Contains only authentication state files
- Uses role IDs as filenames for easy identification
- Would be created by the planned login setup; nothing creates it today

### 4.3 Path validation

The platform validates that `storageStatePath` values:

- Are relative paths (not absolute POSIX, Windows drive, or UNC paths)
- Use the `.auth/` directory prefix (enforced convention)
- End with `.json` extension
- Do not contain path traversal segments (`..`)
- Resolve inside the project workspace after normalization

### 4.4 Git ignore rules

The following patterns in `.gitignore` protect authentication state:

```gitignore
# Playwright authentication state (secrets)
**/auth-state.json
**/storage-state.json
**/.auth/
```

Verify these rules are effective before committing any project changes.

## 5. Playwright Artifacts and Sensitive Data

**WARNING:** Playwright traces, videos, screenshots, and HTML reports may capture sensitive information including:

- Typed credentials (usernames, passwords)
- Session cookies and authentication tokens
- Page content that may include personal data
- Form submissions with sensitive values
- API responses containing tokens or secrets

These artifacts are stored in Git-ignored generated-output directories (`<project>/artifacts/<run-id>/`). They must:

- **NOT** be committed to version control
- **NOT** be shared externally without review
- **NOT** be included in AI prompts or context
- **NOT** be uploaded to public issue trackers

The HTML report of every run contains typed values, including passwords; the traces and test output of failed tests can too. CI never uploads the HTML report, traces or test output; it uploads only `results.json`, logs and, from a Release run, the release record and its report (DEC-042 §3.2, DEC-044, DEC-050).

The platform configures Playwright to capture traces only on failure (`trace: 'retain-on-failure'`) and screenshots only on failure (`screenshot: 'only-on-failure'`) to minimize accidental credential capture.

## 6. Prohibited Exposure

Authentication state files and credential values must **never** appear in:

| Location | Reason |
|----------|--------|
| Git commits | Permanent exposure in repository history |
| Console logs | Visible in CI/CD logs, terminal history |
| Error messages | Could be captured by monitoring systems |
| JSON reports, release reports | May be shared or stored long-term. (The HTML report does contain typed values, see §5; that is why it stays local.) |
| AI prompts | Sent to external model providers |
| AI context | Could influence or be reflected in outputs |
| Exception stack traces | May be logged or reported |

### 6.1 Logging guidelines

When logging:

- **DO** log environment variable names (e.g., "Missing credential: SAUCEDEMO_PASSWORD")
- **DO NOT** log environment variable values
- **DO** log that authentication state was loaded/saved
- **DO NOT** log authentication state file contents
- **DO** log file paths (e.g., ".auth/admin.json")
- **DO NOT** log cookies, tokens, or session identifiers

### 6.2 Error handling guidelines

When reporting errors:

- Include the credential name or file path for diagnosis
- Replace actual values with `[REDACTED]` if accidentally captured
- Do not include stack traces that might contain values

## 7. Unsupported Authentication Flows

### 7.1 Blocked authentication scenarios

The platform must surface the following as **blockers** requiring user-provided setup, rather than falsely reporting successful authentication:

| Scenario | Behavior |
|----------|----------|
| **CAPTCHA** | Cannot be automated; requires user to complete manually |
| **MFA/2FA** | Requires out-of-band verification; cannot be automated |
| **SSO/OAuth** | May require external identity provider interaction |
| **Hardware tokens** | Physical device interaction cannot be automated |
| **Biometric auth** | Fingerprint, face recognition cannot be automated |
| **Time-based OTP** | Requires manual token entry or special setup |

### 7.2 Surfacing blockers

**Target design, not built:** the platform does not detect these flows today (§8).

When the platform detects or encounters an unsupported authentication flow:

1. **Stop the authentication attempt** — Do not retry or work around
2. **Report the blocker clearly** — Identify the specific flow that cannot be automated
3. **Do not claim success** — Never report authentication as successful when it was not
4. **Document requirements** — Explain what manual setup is needed

Example blocker report:

```
Authentication blocked: CAPTCHA detected on login page
  - Role: standard_user
  - URL: https://example.com/login
  - Blocker: Interactive CAPTCHA challenge

Action required: Complete login manually and export storageState,
or use a test environment with CAPTCHA disabled.
```

### 7.3 Manual authentication state provision

**Planned flow, not working yet:** no command uses `storageStatePath` today (storageState is deferred, DEC-042 §3.3). For applications with unsupported authentication flows, users would:

1. Log in manually using a browser
2. Export the authenticated session state using Playwright's `storageState`
3. Place the exported JSON file at the configured `storageStatePath`
4. Run tests using the pre-authenticated state

The platform must not validate or modify user-provided authentication state files beyond checking that the file exists and is readable JSON.

## 8. Current scope

The platform implements:

- Role and actor configuration and credential reference validation, including the project prefix rule (DEC-048)
- Actor credentials in `run` and `validate`, in exploration (as placeholders) and in generated tests (DEC-042)
- Sign-in pages (DEC-049, §3.4)
- `storageStatePath` path validation, and Git ignore rules for authentication state

The platform does **not** implement:

- `storageState` use, Playwright setup projects or login scripts (DEC-042 §3.3)
- Automated authentication state generation
- Authentication state file creation or management
- Blocker detection (CAPTCHA, MFA, SSO)

Authentication is added in stages (DEC-024).

## 9. Summary Checklist

Before running authenticated tests:

- [ ] `.env` file exists and is Git-ignored
- [ ] `.env` contains credential values for all referenced environment variables
- [ ] Project config stores only environment variable names, not values
- [ ] `storageStatePath` resolves inside the project workspace
- [ ] `.auth/` directory is Git-ignored
- [ ] No credentials appear in logs, committed reports, or prompts (the HTML report contains them and stays local)
- [ ] Unsupported auth flows are documented and surfaced as blockers (by you: the platform does not detect them yet)

## References

- [Playwright Authentication](https://playwright.dev/docs/auth)
- [Playwright Storage State](https://playwright.dev/docs/api/class-browsercontext#browser-context-storage-state)
- DEC-024: Add authentication support in stages
- DEC-028: Adopt a Hosted AI Provider API for Model Inference
