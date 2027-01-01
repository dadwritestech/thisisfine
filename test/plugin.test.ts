import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COMMANDS } from "../src/cli.ts";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8")) as Record<string, any>;
const frontmatter = (path: string) => /^---\n([\s\S]*?)\n---\n/.exec(readFileSync(path, "utf8").replace(/\r\n/g, "\n"))?.[1] ?? "";

test("every hook calls a real CLI subcommand through the plugin root", () => {
  const hooks = json("hooks/hooks.json").hooks as Record<string, { hooks: { command: string; timeout?: number }[] }[]>;
  assert.deepEqual(Object.keys(hooks).sort(), ["PreToolUse", "SessionStart", "Stop", "UserPromptSubmit"]);
  for (const [event, groups] of Object.entries(hooks)) {
    for (const h of groups.flatMap((g) => g.hooks)) {
      const m = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/thisisfine\.mjs" (\S+)$/.exec(h.command);
      assert.ok(m, `${event}: ${h.command}`);
      assert.ok(COMMANDS.includes(m[1]!), `${event}: ${m[1]} is not a CLI command`);
      assert.ok(existsSync("bin/thisisfine.mjs"));
    }
  }
  assert.ok((hooks.Stop![0]!.hooks[0]!.timeout ?? 0) >= 300, "the stop hook boots an app and a browser");
});

test("the guard sees every tool that can read or write files", () => {
  const matcher = json("hooks/hooks.json").hooks.PreToolUse[0].matcher as string;
  for (const tool of ["Edit", "Write", "MultiEdit", "NotebookEdit", "Bash", "Read", "Grep", "Glob"]) {
    assert.ok(matcher.split("|").includes(tool), tool);
  }
});

test("versions agree across package.json, plugin.json, and marketplace.json", () => {
  const v = json("package.json").version;
  assert.equal(json(".claude-plugin/plugin.json").version, v);
  assert.equal(json(".claude-plugin/marketplace.json").plugins[0].version, v);
  assert.equal(json(".claude-plugin/plugin.json").name, "thisisfine");
});

test("commands and the skill have the frontmatter Claude Code needs", () => {
  for (const f of readdirSync("commands")) {
    assert.match(frontmatter(join("commands", f)), /^description: \S/m, f);
  }
  const skill = frontmatter("skills/writing-promises/SKILL.md");
  assert.match(skill, /^name: writing-promises$/m);
  assert.match(skill, /^description: Use when /m);
});

test("the npm package ships everything the plugin needs", () => {
  const files = json("package.json").files as string[];
  for (const f of ["bin", "dist", "hooks", "commands", "skills", ".claude-plugin"]) assert.ok(files.includes(f), f);
});

test("the GitHub Action sets up what the checks need inside .thisisfine/, gates on check, and diffs with the same report", () => {
  const action = readFileSync("action.yml", "utf8").replace(/\r\n/g, "\n");
  assert.match(action, /^runs:\n  using: composite$/m);
  const calls = [...action.matchAll(/node "\$TIF" (\S+)/g)].map((m) => m[1]!);
  assert.ok(calls.length >= 2);
  for (const c of calls) assert.ok(COMMANDS.includes(c), `${c} is not a CLI command`);
  assert.match(action, /TIF: \$\{\{ github\.action_path \}\}\/bin\/thisisfine\.mjs/);
  assert.match(action, /working-directory: \$\{\{ inputs\.working-directory \}\}\/\.thisisfine\n\s+run: \|/);
  assert.match(action, /npm install --no-audit/);
  assert.match(action, /-m venv \.venv/);
  assert.match(action, /pip install .*-r requirements\.txt/);
  assert.match(action, /install --with-deps chromium/);
  assert.match(action, /node "\$TIF" check --report "\$REPORT"/);
  assert.match(action, /node "\$TIF" diff "\$BASE" --report "\$REPORT" --markdown/);
  // the verdict comes last and looks at both
  const verdict = action.slice(action.lastIndexOf("- name:"));
  assert.match(verdict, /steps\.check\.outputs\.code/);
  assert.match(verdict, /steps\.diff\.outputs\.code/);
  assert.match(verdict, /exit 1/);
  // reprove is opt-in: it boots the app twice per promise
  assert.match(action, /^  reprove:\n    description: .*\n    default: "false"$/m);
  const step = action.slice(action.indexOf("- name: Reprove"), action.indexOf("- name: Behaviour diff"));
  assert.ok(step.includes("if: ${{ always() && (inputs.reprove == 'true' || inputs.reprove == 'all') }}"), step);
  assert.ok(step.includes(`node "$TIF" reprove "\${args[@]}"`), step);
  // on a pull request, "true" reproves only what the branch touched; "all" is the full sweep
  assert.ok(step.includes(`if [ "$SCOPE" = "true" ] && [ -n "$BASE" ]; then`), step);
  assert.ok(step.includes(`args=(--changed "$BASE")`), step);
  assert.match(verdict, /steps\.reprove\.outputs\.code/);
});

test("Grok Build's hooks.json calls real hooks, guards every tool, and leaves the retry limit to the gate", () => {
  const { version, hooks } = json("integrations/grok-build/hooks.json");
  assert.equal(version, 1);
  assert.deepEqual(Object.keys(hooks).sort(), ["beforeSubmitPrompt", "preToolUse", "sessionStart", "stop"]);
  for (const [event, list] of Object.entries(hooks as Record<string, { command: string }[]>)) {
    for (const h of list) assert.ok(COMMANDS.includes(h.command.replace(/^thisisfine /, "")), `${event}: ${h.command}`);
  }
  assert.equal(hooks.preToolUse[0].matcher, undefined, "no matcher: an unknown tool must still reach the guard");
  assert.equal(hooks.stop[0].loop_limit, null, "the default cap of 5 is per conversation, and would switch the gate off");
  assert.ok(hooks.stop[0].timeout >= 300);
});
