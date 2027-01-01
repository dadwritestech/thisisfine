import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileHash } from "../src/hash.ts";
import { readLedger } from "../src/ledger.ts";
import { readMirror } from "../src/mirror.ts";
import { hmacSign, keyIdOf } from "../src/sign.ts";
import type { LedgerRecord } from "../src/types.ts";
import { cleanEnv, commitAll, initRepo, lock, proposal, put, sh, tempDir } from "./helpers.ts";

const BIN = resolve("bin/thisisfine.mjs");
const CHECK = ".thisisfine/checks/1-badge.spec.ts";

function run(args: string[], opts: { cwd: string; home: string; stdin?: unknown; env?: NodeJS.ProcessEnv }) {
  const r = spawnSync(process.execPath, [BIN, ...args], {
    cwd: opts.cwd, encoding: "utf8",
    input: opts.stdin === undefined ? "" : JSON.stringify(opts.stdin),
    env: { ...cleanEnv(), THISISFINE_HOME: opts.home, ...opts.env }
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, json: () => JSON.parse(r.stdout) as Record<string, any> };
}

/** A project with a config, one check, and whatever ledger lines are given. */
function project(lines: LedgerRecord[] = []) {
  const root = tempDir();
  const home = join(tempDir(), "home");
  put(root, ".thisisfine/config.json", JSON.stringify({ start: "node server.js" }));
  put(root, CHECK, "import { test } from '@playwright/test';\ntest('badge', async () => {});\n");
  const hash = fileHash(join(root, CHECK));
  put(root, ".thisisfine/promises.jsonl", lines.map((l) => JSON.stringify({ ...l, checkHash: hash }) + "\n").join(""));
  return { root, home, hash };
}

/** Lock #1 through the real hook, the way a human "y" does. */
function lockOne() {
  const p = project([proposal()]);
  const r = run(["hook-prompt"], {
    cwd: p.root, home: p.home,
    stdin: { prompt: "y", prompt_id: "pr1", session_id: "s1", transcript_path: "", cwd: p.root }
  });
  return { ...p, r };
}

test("no command and unknown commands exit 2 with usage", () => {
  const dir = tempDir();
  assert.equal(run([], { cwd: dir, home: dir }).code, 2);
  const r = run(["bogus"], { cwd: dir, home: dir });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /unknown command "bogus"/);
  assert.equal(run(["status", "--nope"], { cwd: dir, home: dir }).code, 2);
});

test("every hook is silent outside a thisisfine project", () => {
  const dir = tempDir();
  for (const hook of ["hook-session", "hook-prompt", "hook-guard", "hook-stop"]) {
    const r = run([hook], { cwd: dir, home: join(dir, "home"), stdin: { cwd: dir, prompt: "y" } });
    assert.equal(r.code, 0, hook);
    assert.equal(r.stdout, "", hook);
  }
});

test("hook-prompt: a human y turns a proposal into a signed lock, in the ledger and the mirror", () => {
  const { root, home, hash, r } = lockOne();
  assert.equal(r.code, 0, r.stderr);
  const out = r.json();
  assert.match(out.systemMessage, /Locked promise #1 "Badge shows the cart count"/);
  assert.equal(out.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  const lock = readLedger(join(root, ".thisisfine/promises.jsonl")).find((l) => l.kind === "lock");
  assert.ok(lock && lock.kind === "lock");
  assert.equal(lock.words, "y");
  assert.equal(lock.checkHash, hash);
  assert.equal(readMirror(root, home).length, 1);
});

test("hook-guard denies editing a locked check in Claude Code's shape", () => {
  const { root, home } = lockOne();
  const r = run(["hook-guard"], { cwd: root, home, stdin: { cwd: root, tool_name: "Edit", tool_input: { file_path: join(root, CHECK) } } });
  assert.equal(r.code, 0);
  const out = r.json();
  assert.equal(out.hookSpecificOutput.hookEventName, "PreToolUse");
  assert.equal(out.hookSpecificOutput.permissionDecision, "deny");
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /promise #1/);
  assert.equal(run(["hook-guard"], { cwd: root, home, stdin: { cwd: root, tool_name: "Edit", tool_input: { file_path: join(root, "app.js") } } }).stdout, "");
});

test("hook-session gives the agent the CLI and the promise list", () => {
  const { root, home } = lockOne();
  const r = run(["hook-session"], { cwd: root, home, stdin: { cwd: root } });
  const ctx = r.json().hookSpecificOutput.additionalContext as string;
  assert.match(ctx, /#1 Badge shows the cart count/);
  assert.match(ctx, /bin\/thisisfine\.mjs/);
});

test("status lists promises", () => {
  const { root, home } = lockOne();
  const r = run(["status"], { cwd: join(root, ".thisisfine"), home });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /1 active promise/);
  assert.match(r.stdout, /#1\s+🟡 unproven\s+"Badge shows the cart count"/);
});

test("retire asks the human; an unknown number is a usage error", () => {
  const { root, home } = lockOne();
  const r = run(["retire", "1", "--reason", "badge moves to the header"], { cwd: root, home });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Retire promise #1 "Badge shows the cart count"\? Reason: badge moves to the header/);
  assert.equal(run(["retire", "7", "--reason", "x"], { cwd: root, home }).code, 2);
  assert.equal(run(["retire", "1"], { cwd: root, home }).code, 2, "reason required");
});

test("hook-stop blocks on a tampered check before running anything, and restore fixes it", () => {
  const { root, home } = lockOne();
  writeFileSync(join(root, CHECK), "test.skip('badge', () => {});\n");
  const blocked = run(["hook-stop"], { cwd: root, home, stdin: { cwd: root, stop_hook_active: false } });
  assert.equal(blocked.code, 0, blocked.stderr);
  const out = blocked.json();
  assert.equal(out.decision, "block");
  assert.match(out.reason, /#1's check was changed after you confirmed it/);

  assert.equal(run(["verify"], { cwd: root, home }).code, 1);
  const restored = run(["restore"], { cwd: root, home });
  assert.equal(restored.code, 0, restored.stdout + restored.stderr);
  assert.match(restored.stdout, /Restored \.thisisfine\/checks\/1-badge\.spec\.ts/);
  assert.match(readFileSync(join(root, CHECK), "utf8"), /test\('badge'/);
  assert.equal(run(["verify"], { cwd: root, home }).code, 0);
});

test("restore brings back a lock that git checkout erased", () => {
  const { root, home } = lockOne();
  const ledger = join(root, ".thisisfine/promises.jsonl");
  const lines = readFileSync(ledger, "utf8").trim().split("\n");
  writeFileSync(ledger, lines[0] + "\n");
  const blocked = run(["hook-stop"], { cwd: root, home, stdin: { cwd: root } });
  assert.match(blocked.json().reason, /missing from \.thisisfine\/promises\.jsonl/);
  const r = run(["restore"], { cwd: root, home });
  assert.match(r.stdout, /Restored #1's lock \("y"\)/);
  assert.equal(readFileSync(ledger, "utf8").trim().split("\n").length, 2);
});

test("a deleted removal patch blocks the stop, and restore puts back the exact bytes", () => {
  const root = tempDir();
  const home = join(tempDir(), "home");
  const PATCH = ".thisisfine/proofs/p1.patch";
  const bytes = "diff --git a/app.js b/app.js\r\n--- a/app.js\n+++ b/app.js\n@@ -1 +0,0 @@\n-cart.push(x)\n";
  put(root, PATCH, bytes);
  const proof = {
    proven: true, reason: "fails on HEAD~1", now: { screenshot: null },
    without: { method: "base" as const, ref: "HEAD~1", note: null, booted: true, failed: true, message: "", screenshot: null,
      removal: { file: PATCH, hash: fileHash(join(root, PATCH)), lines: 1 } }
  };
  put(root, ".thisisfine/config.json", JSON.stringify({ start: "node server.js" }));
  put(root, CHECK, "import { test } from '@playwright/test';\ntest('badge', async () => {});\n");
  put(root, ".thisisfine/promises.jsonl", JSON.stringify(proposal({ proof, checkHash: fileHash(join(root, CHECK)) })) + "\n");
  run(["hook-prompt"], { cwd: root, home, stdin: { prompt: "y", prompt_id: "pr1", session_id: "s1", transcript_path: "", cwd: root } });
  assert.equal(readLedger(join(root, ".thisisfine/promises.jsonl")).at(-1)!.kind, "lock");

  rmSync(join(root, PATCH));
  const blocked = run(["hook-stop"], { cwd: root, home, stdin: { cwd: root } });
  assert.match(blocked.json().reason, /#1's removal patch was deleted \(\.thisisfine\/proofs\/p1\.patch\)/);
  const r = run(["restore"], { cwd: root, home });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Restored \.thisisfine\/proofs\/p1\.patch \(#1's removal patch\)/);
  assert.equal(readFileSync(join(root, PATCH), "utf8"), bytes, "byte for byte, CRLF kept");
  assert.equal(run(["verify"], { cwd: root, home }).code, 0);
});

test("hook-stop with no locked promises lets the agent stop and shows pending questions", () => {
  const { root, home } = project([proposal()]);
  const r = run(["hook-stop"], { cwd: root, home, stdin: { cwd: root } });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.json().decision, undefined);
  assert.match(r.json().systemMessage, /Lock in promise #1/);
});

test("init on an app it can't recognise says so instead of claiming it's ready", () => {
  const root = tempDir();
  put(root, "server.py", "print('hi')\n");
  const home = join(root, "home");
  const r = run(["init", "--no-install"], { cwd: root, home });
  assert.equal(r.code, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /Ready/);
  assert.doesNotMatch(r.stdout, /npm start/, "no made-up start command presented as the answer");
  assert.match(r.stdout, /Not ready yet: nothing recognisable: set "start" or "cli" in \.thisisfine\/config\.json/);
  assert.match(r.stdout, /\{port\}/);

  // once the human has set it, init is happy
  const cfgPath = join(root, ".thisisfine/config.json");
  writeFileSync(cfgPath, readFileSync(cfgPath, "utf8").replace('"npm start"', '"python server.py --port {port}"'));
  const again = run(["init", "--no-install"], { cwd: root, home });
  assert.match(again.stdout, /Start command: python server\.py --port \{port\}/);
  assert.match(again.stdout, /Ready/);
});

test("init writes the scaffold and reports what it detected", () => {
  const root = tempDir();
  put(root, "package.json", JSON.stringify({ scripts: { start: "node server.js" } }));
  const r = run(["init", "--no-install"], { cwd: root, home: join(root, "home") });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Start command: npm start/);
  assert.match(r.stdout, /Not a git repository/);
  assert.match(readFileSync(join(root, ".thisisfine/package.json"), "utf8"), /"@playwright\/test": "1\.61\.0"/);
});

test("init on a Go cli reports the build and cli edges and writes the Go kit only", () => {
  const root = tempDir();
  put(root, "go.mod", "module example.com/tool\n\ngo 1.22\n");
  put(root, "cmd/tool/main.go", "package main\nfunc main() {}\n");
  const r = run(["init", "--no-install"], { cwd: root, home: join(root, "home") });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Build command: go build -o \.thisisfine\/bin\/tool\{exe\} \.\/cmd\/tool/);
  assert.match(r.stdout, /CLI command: \{app\}\/\.thisisfine\/bin\/tool\{exe\}/);
  assert.doesNotMatch(r.stdout, /Start command/);
  assert.ok(existsSync(join(root, ".thisisfine/tif/tif.go")));
  assert.ok(!existsSync(join(root, ".thisisfine/pytest.ini")));
});

test("propose refuses a check that imports the app instead of talking to it", () => {
  const root = tempDir();
  put(root, "pyproject.toml", "[project]\nname = \"shop\"\n");
  put(root, "shop/__init__.py", "");
  put(root, ".thisisfine/config.json", JSON.stringify({ start: "python -m shop {port}" }));
  put(root, ".thisisfine/checks/1-cart.py", "from shop.cart import total\n\ndef test_total():\n    assert total([]) == 0\n");
  const r = run(["propose", "--sentence", "an empty cart costs nothing", "--check", ".thisisfine/checks/1-cart.py"], { cwd: root, home: join(root, "home") });
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /from shop\.cart import total/);
  assert.match(r.stderr, /from outside/);
});

// ── cross-machine verification ──────────────────────────────────────────

const pubFiles = (root: string) => (existsSync(join(root, ".thisisfine/keys")) ? readdirSync(join(root, ".thisisfine/keys")) : []);

test("hook-prompt publishes this machine's public key next to the lock and says to commit it", () => {
  const { root, home, r } = lockOne();
  const files = pubFiles(root);
  assert.equal(files.length, 1);
  const pem = readFileSync(join(root, ".thisisfine/keys", files[0]), "utf8");
  assert.match(pem, /BEGIN PUBLIC KEY/);
  assert.doesNotMatch(pem, /PRIVATE/);
  assert.ok(r.json().systemMessage.includes(`Your public key is in .thisisfine/keys/${files[0]}; commit it`), r.stdout);
  const again = run(["hook-prompt"], { cwd: root, home, stdin: { prompt: "y", prompt_id: "pr2", cwd: root } });
  assert.equal(again.stdout, "", "no pending proposal, no second key file, no message");
  assert.equal(pubFiles(root).length, 1);
});

test("a teammate's machine verifies the lock from the committed public key, without making a key", () => {
  const { root } = lockOne();
  const teammate = join(tempDir(), "home");
  const r = run(["verify"], { cwd: root, home: teammate });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /✔ #1 lock \("y", .+\): signed by /);
  assert.ok(r.stdout.includes(`signed by ${pubFiles(root)[0]} (the session transcript`), r.stdout);
  assert.match(r.stdout, /transcript isn't on this machine/);
  assert.equal(existsSync(teammate), false, "verify never creates keys or a home dir");
});

test("a teammate's verify catches a lock edited after it was signed", () => {
  const { root } = lockOne();
  const ledger = join(root, ".thisisfine/promises.jsonl");
  writeFileSync(ledger, readFileSync(ledger, "utf8").replaceAll("Badge shows the cart count", "Badge exists"));
  const r = run(["verify"], { cwd: root, home: join(tempDir(), "home") });
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.stdout, /✖ #1 lock .*signature doesn't match/);
});

test("verify --strict (for CI) fails on records no committed key can check", () => {
  const { root } = lockOne();
  rmSync(join(root, ".thisisfine/keys"), { recursive: true });
  const teammate = join(tempDir(), "home");
  const loose = run(["verify"], { cwd: root, home: teammate });
  assert.equal(loose.code, 0, loose.stdout);
  assert.match(loose.stdout, /· #1 lock .*no key in \.thisisfine\/keys\/ can check it/);
  const strict = run(["verify", "--strict"], { cwd: root, home: teammate });
  assert.equal(strict.code, 1);
  assert.match(strict.stdout, /✖ #1 lock .*no key in \.thisisfine\/keys\/ can check it/);
});

test("a deleted public key blocks the stop on the machine that signed with it; restore writes it back", () => {
  const { root, home } = lockOne();
  rmSync(join(root, ".thisisfine/keys"), { recursive: true });
  const blocked = run(["hook-stop"], { cwd: root, home, stdin: { cwd: root } });
  assert.match(blocked.json().reason, /this machine's public key \([0-9a-f]{16}\) is missing from \.thisisfine\/keys\//);
  const r = run(["restore"], { cwd: root, home });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Restored \.thisisfine\/keys\/.+\.pub/);
  assert.equal(run(["verify", "--strict"], { cwd: root, home: join(tempDir(), "home") }).code, 0);
});

test("a legacy HMAC lock still verifies on the machine that signed it", () => {
  const key = randomBytes(32);
  const p = project();
  mkdirSync(p.home, { recursive: true });
  writeFileSync(join(p.home, "key"), key.toString("hex") + "\n");
  const legacy = hmacSign(lock({ keyId: keyIdOf(key), checkHash: p.hash }), key);
  writeFileSync(join(p.root, ".thisisfine/promises.jsonl"), JSON.stringify(proposal({ checkHash: p.hash })) + "\n" + JSON.stringify(legacy) + "\n");
  const r = run(["verify"], { cwd: p.root, home: p.home });
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.stdout, /✔ #1 lock .*signed by this machine's old HMAC key/);
  assert.equal(run(["verify", "--strict"], { cwd: p.root, home: join(tempDir(), "home") }).code, 1, "elsewhere it can't be checked");
});

// ── CI: check --report and diff ─────────────────────────────────────────

/** #1 locked on "your" machine and committed as the base; CI gets its own empty home. */
function lockedRepo() {
  const p = lockOne();
  initRepo(p.root);
  const base = commitAll(p.root, "lock #1");
  return { ...p, base, ciHome: join(tempDir(), "ci-home") };
}

test("check --report: a block before anything ran is recorded as not run, with the reason", () => {
  const { root, home } = lockOne();
  writeFileSync(join(root, CHECK), "test.skip('badge', () => {});\n");
  const report = join(root, "report.json");
  const r = run(["check", "--report", report], { cwd: root, home });
  assert.equal(r.code, 1);
  const json = JSON.parse(readFileSync(report, "utf8"));
  assert.equal(json.ran, false);
  assert.match(json.reason, /#1's check was changed/);
  assert.deepEqual(json.outcomes, []);
});

test("check --report with nothing locked: ran, nothing to report", () => {
  const { root, home } = project([proposal()]);
  const report = join(root, "report.json");
  assert.equal(run(["check", "--report", report], { cwd: root, home }).code, 0);
  assert.deepEqual(JSON.parse(readFileSync(report, "utf8")), { ran: true, reason: "", outcomes: [] });
});

test("diff: a promise locked since a base without a ledger is new; CI verifies it against the committed public key", () => {
  const p = lockOne();
  initRepo(p.root);
  sh(p.root, "git", ["commit", "-q", "--allow-empty", "-m", "empty"]);
  const base = sh(p.root, "git", ["rev-parse", "HEAD"]);
  commitAll(p.root, "lock #1");
  const r = run(["diff", base], { cwd: p.root, home: join(tempDir(), "ci-home") });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^\+ #1 locked: "Badge shows the cart count" 🟡 unproven \("y", /m);
  assert.doesNotMatch(r.stdout, /Signatures not verified/);
});

test("diff: a confirmation signed with a key that isn't committed is noted, not failed", () => {
  const p = lockOne();
  rmSync(join(p.root, ".thisisfine/keys"), { recursive: true, force: true });
  initRepo(p.root);
  sh(p.root, "git", ["commit", "-q", "--allow-empty", "-m", "empty"]);
  const base = sh(p.root, "git", ["rev-parse", "HEAD"]);
  commitAll(p.root, "lock #1");
  const r = run(["diff", base], { cwd: p.root, home: join(tempDir(), "ci-home") });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /1 new confirmation was signed with a key that isn't in \.thisisfine\/keys\//);
});

test("diff: a retirement on the branch is listed with the human's reason", () => {
  const { root, home, base, ciHome } = lockedRepo();
  assert.equal(run(["retire", "1", "--reason", "badge removed by design"], { cwd: root, home }).code, 0);
  run(["hook-prompt"], { cwd: root, home, stdin: { prompt: "yes", prompt_id: "pr2", session_id: "s1", transcript_path: "", cwd: root } });
  const r = run(["diff", base], { cwd: root, home: ciHome });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^- #1 retired: "Badge shows the cart count" \(badge removed by design\)$/m);
});

test("diff: on the machine that signed, new confirmations are verified, so no note", () => {
  const p = lockOne();
  initRepo(p.root);
  sh(p.root, "git", ["commit", "-q", "--allow-empty", "-m", "empty"]);
  const r = run(["diff", "HEAD"], { cwd: p.root, home: p.home });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /Signatures not verified/);
});

test("diff fails when the branch rewrote the append-only ledger", () => {
  const { root, base, ciHome } = lockedRepo();
  const ledger = join(root, ".thisisfine/promises.jsonl");
  writeFileSync(ledger, readFileSync(ledger, "utf8").split("\n")[0] + "\n");
  const r = run(["diff", base], { cwd: root, home: ciHome });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^✗ 1 record from [0-9a-f]{7,} is missing here \(#1 lock\)/m);
});

test("diff --report marks a broken promise and fails", () => {
  const { root, base, ciHome } = lockedRepo();
  const report = join(tempDir(), "report.json");
  writeFileSync(report, JSON.stringify({ ran: true, reason: "", outcomes: [{ check: CHECK, status: "failed", message: "Expected: \"2\"\nReceived: \"1\"", screenshot: null }] }));
  const r = run(["diff", base, "--report", report], { cwd: root, home: ciHome });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^✗ #1 broken: "Badge shows the cart count"$/m);
  assert.match(r.stdout, /Received: "1"/);
});

test("diff --markdown is a PR comment: heading and a diff fence", () => {
  const { root, base, ciHome } = lockedRepo();
  const r = run(["diff", base, "--markdown"], { cwd: root, home: ciHome });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^### thisisfine: /);
  assert.match(r.stdout, /```diff\nNo promises changed on this branch\.\n```/);
});

test("diff names a base that doesn't exist instead of treating it as empty", () => {
  const { root, ciHome } = lockedRepo();
  const r = run(["diff", "no-such-branch"], { cwd: root, home: ciHome });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /no-such-branch is not a commit/);
  assert.equal(run(["diff"], { cwd: root, home: ciHome }).code, 2, "base is required");
});

/** What Codex 0.160 writes for a typed prompt: a UserMessage item stamped with the turn id. */
function codexRollout(turn: string, text: string): string {
  const path = join(tempDir(), "rollout.jsonl");
  const lines = [
    { type: "session_meta", payload: { originator: "codex_exec" } },
    { type: "event_msg", payload: { type: "task_started", turn_id: turn } },
    { type: "event_msg", payload: { type: "item_completed", turn_id: turn, item: { type: "UserMessage", content: [{ type: "text", text }] } } }
  ];
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  return path;
}

test("Codex: a typed y locks under the turn id, and verify finds it in the rollout", () => {
  const p = project([proposal()]);
  const transcript_path = codexRollout("turn-7", "y");
  const r = run(["hook-prompt"], {
    cwd: p.root, home: p.home,
    stdin: { session_id: "th1", turn_id: "turn-7", transcript_path, cwd: p.root, hook_event_name: "UserPromptSubmit", model: "gpt-5.6-terra", permission_mode: "default", prompt: "y" }
  });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.json().hookSpecificOutput.hookEventName, "UserPromptSubmit", "Codex reads Claude Code's hook output");
  const lock = readLedger(join(p.root, ".thisisfine/promises.jsonl")).find((l) => l.kind === "lock");
  assert.ok(lock && lock.kind === "lock");
  assert.equal(lock.agent, "codex");
  assert.equal(lock.promptId, "turn-7");
  const v = run(["verify"], { cwd: p.root, home: p.home });
  assert.equal(v.code, 0, v.stdout);
  assert.match(v.stdout, /Codex's session file shows those words typed in that turn/);
});

test("Codex: a y from a Codex an agent started (CODEX_THREAD_ID set) locks nothing", () => {
  const p = project([proposal()]);
  const r = run(["hook-prompt"], {
    cwd: p.root, home: p.home, env: { CODEX_THREAD_ID: "outer" },
    stdin: { session_id: "th1", turn_id: "turn-1", transcript_path: "", cwd: p.root, prompt: "y" }
  });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(readLedger(join(p.root, ".thisisfine/promises.jsonl")).some((l) => l.kind === "lock"), false);
  assert.match(r.json().hookSpecificOutput.additionalContext, /CODEX_THREAD_ID/);
});

test("Codex: an apply_patch onto a locked check is denied in the shape Codex reads", () => {
  const { root, home } = lockOne();
  const command = `*** Begin Patch\n*** Update File: ${CHECK}\n@@\n-a\n+b\n*** End Patch`;
  const r = run(["hook-guard"], { cwd: root, home, stdin: { cwd: root, turn_id: "t", tool_name: "apply_patch", tool_input: { command } } });
  assert.equal(r.json().hookSpecificOutput.permissionDecision, "deny");
});

/** The fields Grok Build's desktop app documents for every hook. */
const grokBase = (root: string) => ({
  conversation_id: "conv1", generation_id: "gen1", model: "grok", cursor_version: "3.0.0",
  workspace_roots: [root], user_email: "person@example.com", transcript_path: null
});

test("Grok Build: a typed y locks under the generation id, and the email in the payload is not kept", () => {
  const p = project([proposal()]);
  const r = run(["hook-prompt"], { cwd: tempDir(), home: p.home, stdin: { ...grokBase(p.root), hook_event_name: "beforeSubmitPrompt", prompt: "y", attachments: [] } });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.json(), { continue: true });
  const ledger = join(p.root, ".thisisfine/promises.jsonl");
  const rec = readLedger(ledger).find((l) => l.kind === "lock");
  assert.ok(rec && rec.kind === "lock");
  assert.equal(rec.agent, "grok-build");
  assert.equal(rec.promptId, "gen1");
  assert.equal(rec.sessionId, "conv1");
  assert.doesNotMatch(readFileSync(ledger, "utf8"), /person@example/);
  const v = run(["verify"], { cwd: p.root, home: p.home });
  assert.equal(v.code, 0, v.stdout);
  assert.match(v.stdout, /Grok Build.*can't be re-checked/);
});

test("Grok Build: the session context reaches the agent, from a Windows-style workspace root and behind a BOM", () => {
  const p = project([proposal()]);
  const root = process.platform === "win32" ? `/${p.root.replace(/\\/g, "/")}` : p.root;
  const r = spawnSync(process.execPath, [BIN, "hook-session"], {
    cwd: tempDir(), encoding: "utf8", input: "\uFEFF" + JSON.stringify({ ...grokBase(root), session_id: "conv1" }),
    env: { ...cleanEnv(), THISISFINE_HOME: p.home }
  });
  assert.match(JSON.parse(r.stdout).additional_context, /run status to see whether it locked/);
  assert.match(r.stderr, /waiting for your answer/);
});

test("Grok Build: searching a locked check is allowed, search_replace on it is not", () => {
  const { root, home } = lockOne();
  const r = run(["hook-guard"], { cwd: root, home, stdin: { ...grokBase(root), tool_name: "Grep", tool_input: { path: join(root, CHECK) } } });
  assert.deepEqual(r.json(), { permission: "allow" });
  const edit = run(["hook-guard"], { cwd: root, home, stdin: { ...grokBase(root), tool_name: "search_replace", tool_input: { file_path: join(root, CHECK) } } });
  assert.equal(edit.json().permission, "deny");
});

test("Grok Build: the gate's own follow-up neither locks nor dismisses a pending proposal", () => {
  const p = project([proposal()]);
  run(["hook-prompt"], { cwd: p.root, home: p.home, stdin: { ...grokBase(p.root), prompt: "<thisisfine-gate>\nFix the app\n</thisisfine-gate>" } });
  assert.deepEqual(readLedger(join(p.root, ".thisisfine/promises.jsonl")).map((l) => l.kind), ["proposal"]);
});

test("Grok Build: the guard always answers, and denies every way to touch a locked check", () => {
  const { root, home } = lockOne();
  const guard = (tool_name: string, tool_input: object) =>
    run(["hook-guard"], { cwd: root, home, stdin: { ...grokBase(root), cwd: root, tool_name, tool_input } }).json();
  assert.deepEqual(guard("Shell", { command: "npm test" }), { permission: "allow" });
  assert.deepEqual(guard("Read", { file_path: join(root, CHECK) }), { permission: "allow" });
  assert.equal(guard("Shell", { command: `rm ${CHECK}` }).permission, "deny");
  for (const [tool, key] of [["Write", "file_path"], ["Delete", "path"], ["SomeNewEdit", "target_file"]]) {
    const d = guard(tool, { [key]: join(root, CHECK) });
    assert.equal(d.permission, "deny", tool);
    assert.match(d.agent_message, /promise #1/);
  }
});

test("Grok Build: a project without thisisfine still gets an explicit allow", () => {
  const dir = tempDir();
  const r = run(["hook-guard"], { cwd: dir, home: dir, stdin: { ...grokBase(dir), tool_name: "Shell", tool_input: { command: "ls" } } });
  assert.deepEqual(r.json(), { permission: "allow" });
});

test("Grok Build: stop sends the failure back as a tagged follow-up, but not after the person aborted", () => {
  const { root, home } = lockOne();
  rmSync(join(root, CHECK));
  const stop = (status: string) => run(["hook-stop"], { cwd: root, home, stdin: { ...grokBase(root), status, loop_count: 0 } });
  assert.deepEqual(stop("aborted").json(), {});
  assert.match(stop("completed").json().followup_message, /^<thisisfine-gate>\n[\s\S]+\n<\/thisisfine-gate>$/);
});

test("Grok Build's terminal UI: lock and guard work on its own payload; stop stays out of the way", () => {
  const p = project([proposal()]);
  const env = { GROK_HOOK_EVENT: "x", GROK_SESSION_ID: "s9" };
  const go = (name: string, stdin: object) => run([name], { cwd: p.root, home: p.home, env, stdin: { sessionId: "s9", cwd: p.root, workspaceRoot: p.root, ...stdin } });
  assert.equal(go("hook-prompt", { hookEventName: "UserPromptSubmit", prompt: "y" }).code, 0);
  const rec = readLedger(join(p.root, ".thisisfine/promises.jsonl")).find((l) => l.kind === "lock");
  assert.ok(rec && rec.kind === "lock" && rec.agent === "grok-build" && rec.sessionId === "s9");
  const d = go("hook-guard", { hookEventName: "PreToolUse", toolName: "Edit", toolInput: { file_path: join(p.root, ".thisisfine/promises.jsonl") } }).json();
  assert.equal(d.decision, "deny");
  assert.ok(d.reason);
  rmSync(join(p.root, CHECK), { force: true });
  assert.equal(go("hook-stop", { hookEventName: "Stop" }).stdout.trim(), "");
});

test("a y typed into Claude Code from Grok Build's agent shell (CURSOR_AGENT set) locks nothing", () => {
  const p = project([proposal()]);
  run(["hook-prompt"], { cwd: p.root, home: p.home, env: { CURSOR_AGENT: "1" }, stdin: { cwd: p.root, prompt: "y", prompt_id: "x" } });
  assert.equal(readLedger(join(p.root, ".thisisfine/promises.jsonl")).some((l) => l.kind === "lock"), false);
});
