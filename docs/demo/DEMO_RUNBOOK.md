# Demo runbook (outline)

**Status:** outline written in Phase 7.5 Task S1. The client demo was cancelled (DEC-045); this runbook is now the guide for running a new project locally. It was rehearsed in Phase 8 T2 (2026-12-11, `docs/demo/REHEARSAL_NOTES.md`, with timings and token use); S9 was dropped. For the user, not the startup.

**Inputs:** the startup's requirements document (ideally written from `docs/demo/REQUIREMENTS_TEMPLATE.md`), their answers to `docs/demo/SITE_CHECKLIST.md`, and their test account details (received separately).

## Ground rules

- **Run locally, never push the client folder.** The repository is public. The startup's project never goes into Git, CI, GitHub secrets or a pull request.
- **Never edit candidate or approved test files by hand.** A bad candidate is fixed by re-planning. An unsupported site feature is shown as a limitation, not worked around.
- **Fallback demo:** if the inputs arrive late or the site doesn't fit, demo `project-data/the-internet/` (rehearsed in Phase 8 T2, `docs/demo/REHEARSAL_NOTES.md`).

## Windows note

In Windows PowerShell, `npm run qa -- …` loses the `--`, and npm swallows the flags ("Unknown cli config"). Use either form:

```powershell
npm.cmd run qa -- <command> …
node dist/cli/index.js <command> …
```

The commands below use `npm.cmd` and `$C` for the config path:

```powershell
$C = "project-data/<startup-id>/project.config.json"
```

## 1. One-time setup

1. `npm install`, then `npm run build` (the CLI runs from `dist/`; rebuild after every pull).
2. MCP browser for exploration (keeps the runner's Chromium build):
   ```powershell
   node node_modules/@playwright/mcp/cli.js install-browser --no-remove chromium
   ```
3. AI: in the root `.env`, set `AI_ENABLED=true` and `OPENAI_API_KEY`; `config/ai-budget.json` must exist. Check with `npm.cmd run qa -- ai-check`, then `npm.cmd run qa -- ai-check --live`.

## 2. Create the project by hand

There is no project-creation command. Copy the shape of `project-data/the-internet/project.config.json`.

1. **Keep it out of Git first.** Add the line `project-data/<startup-id>/` to `.git/info/exclude` (local only, never committed). Check that `git status --short` doesn't list the folder.
2. Create `project-data/<startup-id>/`, with:
   - `project.config.json`:
     - `baseUrl`: the HTTPS address from checklist question 1;
     - `environment`: `staging` or `demo`, and only if question 2 confirms it is not production;
     - `allowedDomains`: every host from questions 1 and 5, exact names, no wildcards, no ports;
     - `documents`: one entry pointing to `docs/requirements.md`;
     - `roles`: one role per kind of user from question 4; each `roleId` must equal the document's `Role:` value exactly, in lowercase (a `roleId` can't contain spaces or dots);
     - `actors` (since P4): one actor per account, with its `actorId`, `name`, `roleId` and `credentials`; the placeholders are `{{credential:<actorId>.<key>}}`. See README's [Roles and actors](../../README.md#roles-and-actors). The old shape, with `credentials` on the roles, still loads;
     - `exploration.mode`: `interactive`.
     - `signInPages`: only if the sign-in page is not `baseUrl`, for example `["/login"]`. Credentials are typed only on these pages, during exploration and in generated tests (DEC-049).
     - `exploration.requestHosts`: only if the site loads scripts, styles or API calls from other hosts (find them in a normal browser's network panel); exact host names, no wildcards, no ports.
   - `docs/requirements.md`: the startup's document.
   - `tests/approved/`: an empty folder. The config is refused if it doesn't exist.

   Tests approved before T13 have no browser-boundary guard; they get it only when planned, generated, validated and approved again (DEC-049).
3. `npm.cmd run qa -- mcp-check --config $C` (checks the config and the MCP server; starts no browser).

## 3. Credentials

- Values go only in the root `.env` (Git-ignored). `explore` reads only `.env`, never the shell environment; `run` and `validate` read `.env` first.
- Name the variables with the project's own prefix: `<PREFIX>` is the project ID in upper case with each `-` changed to `_` (project `green-trees` → `GREEN_TREES`), so the names look like `<PREFIX>_<ROLE>_USERNAME` and `<PREFIX>_<ROLE>_PASSWORD`. A config with any other name is refused (DEC-048), and a project ID that starts with a digit cannot have roles. `project.config.json` holds only these names.
- `.env` is read with Node's `util.parseEnv`: an unquoted value ends at the first `#` (`Pass#123` becomes `Pass`), and a backslash does not escape a quote. So:
  - a value containing `#`: wrap it in double quotes, `KEY="Pass#123"`;
  - a value that also contains `"`: use single quotes, `KEY='Pa"ss#1'`;
  - a value that contains both `"` and `'`: use backticks, `` KEY=`Pa"s's#1` ``.
- Check a value without printing it (prints its length, or `missing`; compare with the length you were sent): `node -e "const v = require('node:util').parseEnv(require('node:fs').readFileSync('.env', 'utf8'))['<PREFIX>_<ROLE>_PASSWORD']; console.log(v === undefined ? 'missing' : v.length)"`
- Never put values in the config, the requirements document or CI secrets.

## 4. Pipeline

1. **Import:** `npm.cmd run qa -- requirements import --config $C --document <documentId>`, then `requirements list --config $C`. Unresolved requirements are excluded from planning.
   - Free-form document instead: `requirements propose --config $C --document <documentId>`, then `requirements review --config $C --proposal <id> --reviewer <name> --accept <IDs>` (used live once in Phase 5, on SauceDemo, 2026-11-27, but never rehearsed on a client-style document).
2. **Explore:** `npm.cmd run qa -- explore --config $C --requirement <IDs>`; add `--actor <actorId>` when the project has more than one actor (SauceDemo, Service Desk). Note the exploration ID (`exp-…`, the folder under `observations/`).
3. **Plan:** `npm.cmd run qa -- plan --config $C --requirements <IDs> --observations <exp-…>`. Read the rejected, not-covered and question lines. Note the plan ID.
4. **Generate:** `npm.cmd run qa -- generate --config $C --plan <plan-id>` (no AI; writes `tests/candidates/`).
5. **Validate:** `npm.cmd run qa -- validate --config $C --plan <plan-id>` (three executions; each scenario is `validated`, `needs-revision` or `blocked`).
6. **Review:** read each validated file in `tests/candidates/` against the requirement, then
   `approve --config $C --scenario <SCN-…> --reviewer "<name>"` or `reject … --reason "<text>"`.
7. **Run:** `npm.cmd run qa -- run --config $C` (runs `tests/approved/`).

## 5. During and after the demo

- Don't open the HTML report (`artifacts/<run-id>/html-report/`) or traces on a shared screen: they show typed values, including passwords.
- Never add the project to CI.
- If the startup asks, delete the project's `artifacts/` and `observations/` after the demo, and ask them to switch off the test accounts.

## Open points

- Whether to insist on the template, or rely on `requirements propose`: it has never been rehearsed on a client-style document (S9 was dropped).
