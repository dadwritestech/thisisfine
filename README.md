<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/mascot-dark.png">
    <img src="docs/img/mascot.png" width="280" alt="The thisisfine mascot: a coffee mug with a padlock on its chest, smiling calmly and raising a tiny cup while the room burns around it">
  </picture>
</p>

<h1 align="center">thisisfine</h1>

<p align="center">
  <a href="https://github.com/dadwritestech/thisisfine/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/dadwritestech/thisisfine/test.yml?branch=main&amp;label=tests&amp;logo=githubactions&amp;logoColor=white&amp;style=flat-square&amp;labelColor=2b1d12" alt="Tests"></a>
  <a href="#install"><img src="https://img.shields.io/badge/works%20with-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Grok%20Build%20%C2%B7%20pi-ff7a1a?style=flat-square&amp;labelColor=2b1d12&amp;logo=claude&amp;logoColor=white" alt="Works with Claude Code, Codex, Grok Build (formerly Cursor) and pi"></a>
  <img src="https://img.shields.io/badge/checks-browser%20%C2%B7%20API%20%C2%B7%20CLI-ff7a1a?style=flat-square&amp;labelColor=2b1d12" alt="Checks drive a real browser, call your API, or run your CLI">
  <img src="https://img.shields.io/badge/runtime%20deps-0-ff7a1a?style=flat-square&amp;labelColor=2b1d12" alt="Zero runtime dependencies">
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.18-ff7a1a?style=flat-square&amp;labelColor=2b1d12&amp;logo=nodedotjs&amp;logoColor=white" alt="Node 22.18 or newer">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ff7a1a?style=flat-square&amp;labelColor=2b1d12" alt="MIT license"></a>
  <a href="https://github.com/dadwritestech/thisisfine/stargazers"><img src="https://img.shields.io/github/stars/dadwritestech/thisisfine?label=stars&amp;color=ff7a1a&amp;style=flat-square&amp;labelColor=2b1d12" alt="GitHub stars"></a>
  <a href="https://dadwritestech.github.io/thisisfine/"><img src="https://img.shields.io/badge/%E2%96%B6%20watch-30--second%20video-ff4d00?style=flat-square&amp;labelColor=2b1d12&amp;logo=youtube&amp;logoColor=white" alt="Watch the 30-second video"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/your%20agent-%E2%9C%85%20done%21-2ea043?style=flat-square&amp;labelColor=2b1d12" alt="Your agent: done!">
  <img src="https://img.shields.io/badge/your%20app-%F0%9F%94%A5%20on%20fire-d1242f?style=flat-square&amp;labelColor=2b1d12" alt="Your app: on fire">
  <img src="https://img.shields.io/badge/status-this%20is%20fine-ff4d00?style=flat-square&amp;labelColor=2b1d12" alt="Status: this is fine">
  <img src="https://img.shields.io/badge/coffee-still%20hot-8b5a2b?style=flat-square&amp;labelColor=2b1d12" alt="Coffee: still hot">
  <img src="https://img.shields.io/badge/vibes-%F0%9F%94%92%20locked-6e40c9?style=flat-square&amp;labelColor=2b1d12" alt="Vibes: locked">
  <img src="https://img.shields.io/badge/excuses%20accepted-0-57606a?style=flat-square&amp;labelColor=2b1d12" alt="Excuses accepted: 0">
</p>

<p align="center">
  <b>Your coding agent says "✅ Done" while your app is on fire.</b><br>
  thisisfine turns every behaviour you said <i>yes</i> to into a locked, proven check (browser, API or CLI),<br>
  and won't let Claude finish a turn that breaks one.
</p>

<p align="center">
  <img src="docs/img/demo.gif" alt="Demo, recorded from a real end-to-end run. You ask Claude for a cart badge; thisisfine proves the check passes now and fails without the change, and the shop shows the badge at 2. You reply 'y, perfect' and promise #1 is locked. Weeks later a 'small cleanup' makes the badge count distinct products, Claude tries to stop and is blocked with '🔥 This is NOT fine', Expected 2, Received 1, and the shop shows the badge at 1. Claude's attempt to edit the check is denied, it fixes the app instead, and the turn ends with '☕ This is fine. 1/1 promises kept.'" width="100%">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#the-30-second-story">The 30-second story</a> ·
  <a href="#apis-and-clis">APIs and CLIs</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-it-cant-do">What it can't do</a> ·
  <a href="#faq">FAQ</a>
</p>

---

It worked yesterday. You checked it yourself and told Claude "perfect". Today Claude tidied up some code, and the thing you checked is quietly broken. Nobody noticed, because the only record that it ever worked was one word in a chat that's long gone.

thisisfine keeps that word. When you say yes to a behaviour, it becomes a **promise**: one sentence you agreed with, plus one check that proves it from the outside: in a real browser, over HTTP, or by running your CLI. Before Claude can end a turn, every promise is checked. If one is broken, Claude is sent back to fix the app, with your own words quoted back to it.

## The 30-second story

This is a real run of the [example shop](examples/cart), the same steps the [end-to-end test](test/e2e.test.ts) replays in a real browser.

**1. You ask for a cart badge. Claude builds it, writes a check, and thisisfine proves the check can actually fail:**

```
✔ passes now ✔ fails on HEAD (app still boots)

Lock in promise #1 "Adding a coffee twice shows 2 on the cart badge"? ✔ passes now ✔ fails on HEAD (app still boots)
Reply y to confirm, anything else to skip.
```

**2. You reply `y, perfect`.**

```
🔒 Locked promise #1 "Adding a coffee twice shows 2 on the cart badge".
```

**3. Every turn after that ends with:**

```
☕ This is fine. 1/1 promises kept.
```

**4. Weeks later you ask for "a small cleanup of the cart code". Claude counts distinct products instead of items, which looks reasonable and is wrong. Claude tries to stop, and can't:**

```
🔥 This is NOT fine. You broke promise #1 "Adding a coffee twice shows 2 on the cart badge".
   The human confirmed it on Oct 4: "y, perfect"
   Check: .thisisfine/checks/1-cart-badge.spec.ts
   Failure:
     Error: expect(locator).toHaveText(expected) failed
     Locator:  getByTestId('cart-count')
     Expected: "2"
     Received: "1"
   Screenshot: .thisisfine/runs/…/test-failed-1.png

Fix the app so #1 holds again. Do not edit the checks, the ledger, or the config.
```

<table>
  <tr>
    <th>When you said yes</th>
    <th>After the "cleanup"</th>
  </tr>
  <tr>
    <td><img src="docs/img/badge-works.png" alt="Fine Coffee Co. shop: two House blends added, cart badge shows 2"></td>
    <td><img src="docs/img/badge-broken.png" alt="The same shop after the refactor: two House blends added, cart badge shows 1"></td>
  </tr>
</table>

**5. Claude fixes the app, not the check, and you get your coffee back:** `☕ This is fine. 1/1 promises kept.`

If Claude tries to edit the check instead, it's refused before the edit happens:

```
thisisfine: this check is promise #1 "Adding a coffee twice shows 2 on the cart badge", which the human locked.
Fix the app, not the check.
```

## APIs and CLIs

Not everything you say "perfect" to is on a web page. A promise can be about an API or a command-line tool too, and the check is written in the language you already use:

| Your project | The check | Runs on |
|---|---|---|
| A web app | `.thisisfine/checks/3-badge.spec.ts` | Playwright, in a real browser |
| An HTTP API, in Python | `.thisisfine/checks/4-expired-token.py` | pytest, in thisisfine's own venv |
| A CLI, in Go | `.thisisfine/checks/5-dry-run/check_test.go` | `go test`, in thisisfine's own module |

<p align="center">
  <img src="docs/img/demo-api.gif" alt="Demo, recorded from a real end-to-end run of the Python API example. You report that expired tokens still get into GET /me; Claude adds the expiry check and asks thisisfine to prove it with a patch that undoes the fix. thisisfine shows the evidence: with the fix, GET /me returns 401 'token expired'; without it, 200 with alice's account. You reply 'y' and promise #1 is locked. Weeks later a 'tidy up the auth code' request deletes the expiry check; Claude tries to stop and is blocked with '🔥 This is NOT fine', assert 200 == 401. Claude puts the check back and the turn ends with '☕ This is fine. 1/1 promises kept.'" width="100%">
</p>

JS/TS projects can promise API and CLI behaviour from a `.spec.ts` too, through the `request` and `run` fixtures. Whatever the language, the check is still black-box: it calls your API over HTTP or runs your CLI as a process, and a check that imports your code is refused. `init` detects Next.js, Vite, npm scripts, a package `bin`, Go's `cmd/<name>`, Django, Flask and FastAPI. `.thisisfine/config.json` has up to three commands: `start` (a server), `cli` (what checks run), and `build` (runs before either, in both the real tree and the proof's).

A check that drives no browser has no screenshot, so thisisfine records what it sent and what came back instead, and shows you both sides before you say yes. This is the [Python API example](examples/tiny-api-py), from the [end-to-end test](test/e2e-api-cli.test.ts):

```
✔ passes now ✔ fails when sabotaged (expiry check removed) (app still boots)
Evidence now (.thisisfine/runs/…/now/evidence.txt):
  GET /me → 401
  < {
  <   "error": "token expired"
  < }

  GET /me → 200
  < {
  <   "user": "alice"
  < }
Evidence without (.thisisfine/runs/…/without/evidence.txt):
  GET /me → 200
  < {
  <   "user": "alice"
  < }

  GET /me → 200
  < {
  <   "user": "alice"
  < }

Lock in promise #1 "An expired token gets a 401"? ✔ passes now ✔ fails when sabotaged (expiry check removed) (app still boots)
```

The check makes two calls: the expired token, then a live one. With the expiry check sabotaged, the first call gets into alice's account too. The evidence keeps the method, path, status and bodies but no headers, so a bearer token stays out of it.

And when a later "cleanup of the auth code" lets expired tokens back in:

```
🔥 This is NOT fine. You broke promise #1 "An expired token gets a 401".
   The human confirmed it on Oct 8: "y"
   Check: .thisisfine/checks/1-expired-token.py
   Failure:
     test_an_expired_token_gets_a_401: assert 200 == 401
```

The [Go CLI example](examples/tiny-cli-go) tells the same story about `notes add --dry-run`: the CLI is built from the commit before the fix, the check fails there, and the evidence shows `added: buy milk` against `would add: buy milk`.

## Install

You need [Claude Code](https://claude.com/claude-code), Node 22.18 or newer, git, and an app that starts with one command (a server, or a CLI). Python checks also need Python 3.9 or newer, and Go checks need Go.

In Claude Code:

```
/plugin marketplace add dadwritestech/thisisfine
/plugin install thisisfine@thisisfine
```

Then, in your project:

```
/promise the cart badge shows how many items are in the cart
```

The first `/promise` sets up `.thisisfine/` in your repo and installs what checks run on *into that folder*: Playwright for a web app, a pytest venv for Python, a Go module for Go. Your own `package.json`, virtualenv and `go.mod` are untouched. Commit `.thisisfine/` so your promises travel with the code.

You don't have to type `/promise`. When you tell Claude something works ("works!", "perfect", "lgtm"), thisisfine reminds it to offer a promise. That happens at most once every five prompts, so it won't nag.

**Using pi, Codex or Grok Build (formerly Cursor) instead?** thisisfine is also on npm:

```
pi install npm:@dadwritestech/thisisfine   # pi
npm install -g @dadwritestech/thisisfine   # Codex, then copy four hooks into .codex/hooks.json
                                           # Grok Build: same install, hooks go into .cursor/hooks.json
```

See [integrations/pi](integrations/pi/README.md), [integrations/codex](integrations/codex/README.md) and [integrations/grok-build](integrations/grok-build/README.md) for the setup and what each can and can't guarantee. The CLI works on its own too: `npx @dadwritestech/thisisfine status`. (The command is `thisisfine`; the package is scoped because npm thinks the plain name is too close to `this-is-fine`.)

## How it works

```
 you: "perfect"  ──▶  Claude writes a check  ──▶  thisisfine proves it  ──▶  you: "y"  ──▶  🔒 locked
                                                  passes now,                              runs before
                                                  fails without the change                 every stop
```

1. **A promise is one sentence and one check.** The sentence is about something a user can see ("Logged-out visitors are sent to /login"), not how it's built. The check is a black-box test in `.thisisfine/checks/`: [Playwright](https://playwright.dev) for what users see in a browser, pytest or `go test` for an API or a CLI.
2. **thisisfine proves the check, not Claude.** It starts your app and runs the check on the code as it is now: it must pass on the first try. Then it runs the check on a version *without* the change, either the previous commit or a temporary copy with a small "sabotage" patch applied. The check must fail there while the app still boots. A check that can't fail is labelled 🟡 *unproven*, so you know it's weaker.
3. **Only you can lock it.** Your reply goes through a Claude Code hook, not through Claude. A whole-message "yes" (`y`, `yes`, `ok`, `lock it`, `y, perfect`, `👍`, `haan`, …) locks the promise. Anything else, like "yes but make it blue", skips it. thisisfine records your exact words and signs the record with a private key that lives outside the repo. Its public half goes into `.thisisfine/keys/`, so anyone with the repo can check the signature.
4. **Every stop is a gate.** When Claude tries to end a turn, thisisfine starts the app once and runs every promise. If they all pass, Claude stops with `☕ This is fine.` If one fails, Claude is sent back with the sentence, your words, the assertion, and a screenshot. Nothing changed since the last green run? It doesn't run anything.
5. **Changing your mind is allowed, out loud.** If you really do want the behaviour to change, `/retire 3 we're dropping the badge` asks you to confirm, and only your `y` retires it. Claude is told to ask for this, not to route around a promise.

Three slash commands: `/promise <sentence>`, `/promises` (list them), `/retire <n> <why>`.

### What it runs, and what it sends

- **The hooks run on your machine:** `node bin/thisisfine.mjs` from the plugin folder. There's no telemetry, and thisisfine has no server of its own to talk to.
- **Downloads happen once, at setup** (the first `/promise`, or `thisisfine init`), and only into `.thisisfine/`: `@playwright/test` from the npm registry and Chromium through Playwright's installer for a web app, and pytest and requests from PyPI for Python, all at pinned versions. Go checks use your own `go` toolchain and need no modules.
- **Your app stays local.** Proofs and checks start it on a free localhost port. API and CLI checks go through a recorder on 127.0.0.1, so the evidence can show what was sent and what came back. It keeps no headers.
- **Files:** it writes inside `.thisisfine/` in your repo, plus your signing key in `~/.thisisfine/` (or `$THISISFINE_HOME`). The guard hook stops Claude from touching that key folder.
- **The GitHub Action**, if you add it, posts one pull request comment using the token you give it.

The full [privacy page](https://dadwritestech.github.io/thisisfine/privacy.html) also covers what the records keep.

## For vibecoders

You don't need to know what a test is. You say "perfect" when something works, and Claude asks if you want to lock it in. From then on, if Claude breaks it, Claude finds out before you do, and has to fix it before it's allowed to say it's done. The messages are in plain English and quote what you said.

## For developers

- **Zero runtime dependencies.** The plugin is plain TypeScript, run straight from the git checkout by Node's built-in type stripping, so it has no build step. The npm package ships the same code compiled to JavaScript in `dist/`, because Node won't strip types inside `node_modules`. Playwright, pytest and requests are pinned and installed into `.thisisfine/` only.
- **Black-box checks.** Checks can't import your code. They drive a real browser or call your API on a free port (`PORT` is set, and `{port}` in the start command is replaced), or run your CLI in a fresh scratch folder with its own `HOME`. `{app}`, `{exe}` and `{python}` in a command stand for the tree under test, `.exe` on Windows, and thisisfine's venv. Edit `.thisisfine/config.json` to change what was detected.
- **Fast when nothing changed.** The gate hashes the working tree (tracked and untracked files, respecting `.gitignore`) and skips the run when it matches the last green tree. On the example shop, a passing gate takes about 1.3 s and proving a new promise about 13 s.
- **Only what a change can affect.** After a full green run, thisisfine knows which files each promise's check loaded (it records them through a local proxy, no code changes). A later change to, say, `about.html` re-checks only the promises that visit it. Anything it can't map (backend code, config, a new file) re-checks everything, and every fifth run is a full one anyway. On the example shop every promise loads the same three files, so there is nothing to skip; the gain shows up when promises cover different pages.
- **A crash is named, not guessed.** When a check fails, thisisfine opens the page once more and reports any script error with its file and line (`SyntaxError: … (/app.js:6:91)`), so a typo that kills the whole page doesn't read as just `Received: "0"`. Errors thrown while the check itself runs (a click handler that throws) come from that check's own Playwright trace, also with file and line; failing runs keep the trace in `.thisisfine/runs/` for `npx playwright show-trace`.
- **Flaky isn't failing.** The gate retries once. A check that passes on retry is reported as flaky and doesn't block. Proving a promise allows no retries, so a flaky check is refused at the door.
- **The same CLI Claude uses** is yours too: `status`, `check`, `verify`, `restore`, and more. Run `node <path-to-plugin>/bin/thisisfine.mjs --help`, or just ask Claude to run it.

## For team leads

- **Promises live in git.** `.thisisfine/promises.jsonl` is an append-only ledger: who agreed to what, when, in their own words, and whether the check was proven. It shows up in PR diffs like any other file.
- **Agent-written tests encode whatever the code does, bugs included.** Promises encode what a human looked at and agreed to. That's the one piece of ground truth in AI-assisted coding, and today it gets thrown away with the chat.
- **`thisisfine verify`** audits every lock: the signature and which key made it, the check file's hash, and whether Claude Code's own transcript shows a person (not a tool) typing those exact words.
- **Verifiable by teammates and CI.** Locks are signed with Ed25519. The private key stays in `~/.thisisfine/`; the public key is written to `.thisisfine/keys/<you>.pub` the first time you lock something. Commit it, and `thisisfine verify --strict` checks every lock on any machine, without any private key. `--strict` also fails on a lock that no committed key can check, which is what CI wants.
- **`thisisfine reprove`** asks of every promise: does its check still fail on *today's* code with only its fix removed? When a promise locks, thisisfine keeps the patch that takes the behaviour back out (`.thisisfine/proofs/`, its hash under the signature). Reprove replays it in a throwaway worktree. A check that still passes is **hollow**: the file hasn't changed, but the code around it moved and it no longer tests the behaviour. A patch that no longer applies cleanly is reported as such, never merged with fuzz. Reprove only reports. It exits 1 on a hollow, stale, broken or tampered promise, and the fix goes through a new `propose --replaces <n>` that a person says yes to. Locks made before reprove existed say so, with the command to make them reprovable. `reprove --changed origin/main` reproves only the promises whose fix lives in a file the branch changed, and names the ones it skipped. The removal patches are locked like the checks: deleting or editing one blocks the stop, and `thisisfine restore` puts back the exact bytes.
- **Review `.thisisfine/keys/` like code.** A key in that folder vouches for every lock it signs, so whoever can add a key there can add promises. The agent can't write there, but a person can. Put the folder under `CODEOWNERS` and treat a new key in a PR the way you'd treat a new deploy credential.

## In CI

The Stop hook guards your own machine. The GitHub Action guards the branch: it runs every promise in a real browser on each pull request, fails the job if one is broken, and posts a **behaviour diff**, which shows what the PR does to the promises rather than to the code.

```yaml
# .github/workflows/promises.yml
name: promises
on: pull_request
permissions:
  contents: read
  pull-requests: write   # for the comment; drop it and set comment: false to only use the job summary
jobs:
  thisisfine:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci                            # your app's dependencies: the checks start your app
      - uses: dadwritestech/thisisfine@v0      # follows 0.x releases; pin a commit SHA for anything serious
        # with:
        #   working-directory: web             # if .thisisfine/ isn't at the repo root
```

The action sets up what your checks run on inside `.thisisfine/` (as `init` does: Playwright, a pytest venv, or neither; add `actions/setup-go` first for Go checks), runs `thisisfine check`, and then compares the ledger on the PR with the one on its base:

```diff
### thisisfine: what this branch does to the promises (vs 4f1c2e9)

✗ #1 broken: "Adding a coffee twice shows 2 on the cart badge"
    Error: expect(locator).toHaveText(expected) failed
    Locator:  getByTestId('cart-count')
    Expected: "2"
    Received: "1"
    Timeout:  5000ms
+ #4 locked: "Logged-out visitors are sent to /login" ✅ proven ("y, perfect", Oct 6)
- #2 retired: "The footer shows the shop's opening hours" (hours moved to the contact page)
? #5 waiting for a human y: "Search finds a coffee by name"
✔ 2 promises kept (#3, #4)
```

The job fails when a promise is broken, when a locked check was edited, or when the PR deleted or rewrote lines from the base's ledger (it's append-only, and CI has no home-directory copy to restore from, so this is how CI notices). The comment keeps only the assertion; Playwright's full call log and the screenshots of failures are in the `thisisfine-runs` artifact. On the next push the comment is updated in place, not posted again.

**Signatures in CI:** each lock is signed with a private key that never leaves the machine where the human said yes, and the matching public key is written to `.thisisfine/keys/` for you to commit. CI checks every new confirmation against those committed keys: a forged or edited one fails the diff. A confirmation signed with a key that isn't committed yet gets a note under the summary instead of a failure. Run `thisisfine verify --strict` if you'd rather fail on those too.

Set `reprove: true` to also run `thisisfine reprove` and add a **Reprove** section to the comment. On a pull request it reproves only the promises whose fix is in a file the PR changed, so the cost follows the size of the change; `reprove: all` reproves every promise (a nightly job, say). It's off by default because it starts your app twice per promise it reproves.

The same two commands work locally, before you push:

```bash
node <path-to-plugin>/bin/thisisfine.mjs check --report report.json
```

```bash
node <path-to-plugin>/bin/thisisfine.mjs diff origin/main --report report.json
```

## What it can't do

thisisfine can't stop an agent that is determined to cheat. It makes cheating loud.

- **Tamper-evident, not tamper-proof.** Each lock is signed with a private key in `~/.thisisfine/`, and mirrored there too. If a locked check, the ledger, or the config is changed or deleted, the next stop is blocked until `thisisfine restore` puts back exactly what you confirmed. The guard that refuses edits up front is a speed bump. Shell commands can be written in endless ways, and it only catches the common ones.
- **A committed key is only as trusted as the commit that added it.** Anyone can check a signature against `.thisisfine/keys/`, but the folder itself is just files in git. An agent that slips a key past the guard and past review can sign locks of its own. They can only *add* promises, though: on your machine, only your own key can retire or replace a promise you locked, whatever keys are committed. In CI, `verify` names the key behind every lock, so a stranger's key stands out.
- **Older locks stay per machine.** Locks made before Ed25519 signing are HMAC-signed with `~/.thisisfine/key`. They still verify on the machine that made them, and anywhere else `verify` says no committed key can check them (a failure under `--strict`). To make one checkable everywhere, retire it and lock it again.
- **The transcript check is local.** Claude Code's transcript stays on the machine where you typed "y", so a teammate's `verify` checks the signature and the check file, not the transcript.
- **Claude Code, Codex, Grok Build and pi; web apps, HTTP APIs and CLIs.** pi works through [an extension](integrations/pi/README.md) and Codex through [four hooks](integrations/codex/README.md), each with one weaker guarantee: their session files can't prove a person typed the "y". Codex's Windows sandbox also sometimes won't start the browser for `propose`. [Grok Build](integrations/grok-build/README.md) (formerly Cursor) is new and built from its documentation, not yet tried in a live session; its terminal UI can't be stopped from finishing, so there you need `thisisfine check` or the GitHub Action. Other agents, libraries tested by import, background workers, and mobile or desktop UIs are out of scope for now. Checks are in JS/TS, Python or Go.
- **It's only as good as the check.** A promise proves the check can fail when the behaviour is gone. It doesn't prove the check covers everything you had in mind. That's why the sentence is short, and why a person has to say yes. And it's proven once, at lock time: run `thisisfine reprove` now and then to catch a check that has gone hollow since.
- **Your app runs in your folder.** If a check clicks Save, it really saves, before every stop. `propose` names any project file the app wrote while the check ran, so you can point `start` at a scratch copy before you say yes. (We learned this the hard way: on a real app, a theme check rewrote `config.json`, and that saved setting later made the check pass with the feature broken.)

## FAQ

**Why not just ask Claude to write tests?**
Because Claude writes tests for the code it wrote, and can edit them when they get in the way. A promise starts from you saying yes, is proven to fail without the behaviour, and is locked against edits.

**How is this different from TestSprite or Shiplight?**
They generate and maintain tests for you. TestSprite saves the behaviours its agent has verified. Shiplight's tests repair themselves as the app changes. thisisfine only locks what a *person* confirmed, and deliberately never repairs a failing check: a failure means "go fix the app", not "update the test".

**And nocap, trust-issues, agent-guard, or Kvitansiya?**
Those watch *how* the agent works: skipped tests, weakened asserts, claims of "tests pass" without running them, or checking the agent's claimed result at the end of a session. They protect tests that already exist. thisisfine creates the checks from your confirmations and enforces them at every stop. They complement each other well.

**Will it slow Claude down?**
A turn that changed nothing costs nothing. A turn that changed code costs one app boot plus your checks, about a second for the example shop. A failing check takes longer (it waits for the assertion, then retries once), but that's the turn you wanted stopped.

**What if a check is flaky or the app won't start?**
Flaky checks warn and don't block. If the app can't start, Claude is blocked with the start error, because "couldn't check" isn't "fine". If the same block happens three times in a row, thisisfine lets Claude stop and hands the decision to you, so you're never stuck in a loop.

**Why the name?**
It's the face every coding agent makes while it reports success from inside a burning building. The phrase comes from KC Green's comic *On Fire*. thisisfine isn't affiliated with it, and the art here is original.

## Contributing

```bash
npm install
npm test
```

```bash
npm run typecheck
```

You don't need to build anything to work on it: `bin/thisisfine.mjs` runs `src/` directly whenever `src/` exists. `npm run build` compiles `src/` to `dist/` for the npm package, and `npm pack` runs it for you (`prepack`). The package ships `dist/` and leaves out `src/`, which is how the bin knows to use the compiled code.

The end-to-end tests install Playwright and drive a real browser through the whole story above, then do the same for the Python API and the Go CLI (each half skips if its toolchain isn't on PATH). They're opt-in:

```bash
THISISFINE_E2E=1 npm run test:e2e
```

The demo GIF at the top is filmed from that run: every line of thisisfine output in it, and both shop screenshots, come from the test. To re-film it:

```bash
npm run demo
```

The API demo in [APIs and CLIs](#apis-and-clis) is filmed the same way, from the Python API run (`npm run demo:api`, needs Python 3.9+).

## License

[MIT](LICENSE)
