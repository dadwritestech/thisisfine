# thisisfine for Grok Build (formerly Cursor)

The same promises, ledger and CLI as the Claude Code plugin, driven by [Grok Build's hooks](https://cursor.com/docs/hooks). Cursor was renamed Grok Build in November 2026; its hooks still live in `.cursor/hooks.json`.

**Not yet tried in a live session.** It is built and tested against the payloads in Grok Build's documentation. If something behaves differently for you, please [open an issue](https://github.com/dadwritestech/thisisfine/issues).

## Install

```
npm install -g @dadwritestech/thisisfine
```

Then copy [hooks.json](hooks.json) to `.cursor/hooks.json` in your project, or merge its four entries into the one you have.

Working from a clone instead? Replace each `thisisfine` command with `node /path/to/thisisfine/bin/thisisfine.mjs`.

The hooks change nothing in a folder without `.thisisfine/config.json`; the first `thisisfine propose` (or `thisisfine init`) sets that up. There are no `/promise` commands: say "lock that in" or "make that a promise".

## What maps to what

| Guarantee | Claude Code | Desktop app (Agents Window) | Terminal UI (`grok`) |
| --- | --- | --- | --- |
| Context at session start | `SessionStart` | `sessionStart` | no: it ignores what this hook prints |
| Lock on the human's "y" | `UserPromptSubmit` | `beforeSubmitPrompt` | yes |
| Guard on edits | `PreToolUse` | `preToolUse`, on every tool | yes |
| Gate before finishing | `Stop` | `stop`: a broken promise comes back to the agent as a follow-up message | **no** |
| `thisisfine verify` | signature, and the words in the transcript | signature only | signature only |

## What Grok Build can't give you (yet)

- **A gate in the terminal UI.** It ignores what a stop hook prints, so nothing can send the agent back. Run `thisisfine check` yourself, or let the [GitHub Action](../../README.md) do it on every pull request.
- **Notes to you.** The prompt and stop hooks can't show you a message. After your "y" the agent is told to run `thisisfine status` and report whether it locked. thisisfine's own notes, including the one that says the agent gave up after three tries, should be in the Hooks output channel.
- **Re-checking your words.** The transcript format isn't documented, so `thisisfine verify` checks the signature and says it couldn't check the rest.
- **Agents started by Grok Build.** Its shell sets `CURSOR_AGENT`, so a `claude -p y` or `codex exec y` started by the agent can't lock anything. A Grok Build started from Grok Build's own shell isn't caught this way.
- **Cloud agents** don't run `sessionStart`, so they don't get the list of promises.
- **Each tool call starts a Node process** for the guard.

Your email address is in every payload Grok Build sends to a hook. thisisfine doesn't read or store it.
