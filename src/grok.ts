import type { HookInput, HookResult } from "./cli.ts";

/**
 * Grok Build (Cursor until November 2026) has two programs that both read
 * `.cursor/hooks.json`, each with its own JSON. The desktop app's Agents
 * Window stamps every payload with `cursor_version`; the terminal UI uses
 * camelCase names. Both are told apart by the payload, never by the
 * environment: an agent shell inside Grok Build may pass variables on to a
 * Claude Code it starts.
 */
export type GrokSurface = "desktop" | "terminal";

/** The raw payload; only the fields read here. It also carries the user's email, which goes nowhere. */
interface GrokPayload {
  cursor_version?: unknown;
  hookEventName?: unknown;
  cwd?: unknown;
  workspace_roots?: unknown;
  workspaceRoot?: unknown;
  conversation_id?: unknown;
  generation_id?: unknown;
  session_id?: unknown;
  sessionId?: unknown;
  prompt?: unknown;
  status?: unknown;
  tool_name?: unknown;
  toolName?: unknown;
  tool_input?: unknown;
  toolInput?: unknown;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

export function grokSurface(raw: object): GrokSurface | null {
  const p = raw as GrokPayload;
  if (typeof p.cursor_version === "string") return "desktop";
  return typeof p.hookEventName === "string" ? "terminal" : null;
}

/** Workspace roots can arrive as `/d:/code/app` on Windows. */
function localPath(path: string): string {
  return /^\/[a-z]:/i.test(path) ? path.slice(1) : path;
}

/** Where to look for the project, best guess first: most desktop events carry no `cwd`. */
export function grokDirs(raw: object, env: NodeJS.ProcessEnv = process.env): string[] {
  const p = raw as GrokPayload;
  const roots = Array.isArray(p.workspace_roots) ? p.workspace_roots : [];
  return [p.cwd, ...roots, p.workspaceRoot, env.CURSOR_PROJECT_DIR].map(str).filter(Boolean).map(localPath);
}

/** Its terminal tool is `Shell`; the guard knows the same thing as `Bash`. */
export function grokInput(raw: object): HookInput {
  const p = raw as GrokPayload;
  const tool = str(p.tool_name) || str(p.toolName);
  const input = p.tool_input ?? p.toolInput;
  return {
    agent: "grok-build",
    prompt: str(p.prompt),
    prompt_id: str(p.generation_id),
    session_id: str(p.conversation_id) || str(p.sessionId) || str(p.session_id),
    // no transcript_path: its format is undocumented, so `verify` couldn't read it
    tool_name: tool,
    tool_input: input && typeof input === "object" ? (input as Record<string, unknown>) : {}
  };
}

/**
 * The terminal UI ignores what a Stop hook prints, so running the checks
 * there would only cost time. On the desktop, a turn the person aborted or
 * that died on an error isn't the agent claiming to be done.
 */
export function grokSkipsStop(surface: GrokSurface, raw: object): boolean {
  return surface === "terminal" || (raw as GrokPayload).status !== "completed";
}

/**
 * The follow-up is submitted as if the person had typed it. The tag makes
 * `classifyPrompt` see a machine's turn, so it can't dismiss a proposal
 * that is still waiting for an answer.
 */
function followup(reason: string): string {
  return `<thisisfine-gate>\n${reason}\nThis message is from thisisfine, not from the human, who can't see why you were sent back: tell them in your reply. If you can't fix it, say so plainly.\n</thisisfine-gate>`;
}

/**
 * The desktop app blocks a tool call when a guard's answer isn't valid JSON,
 * so "no objection" has to be said out loud. Neither program can show the
 * human a note from these hooks; `runHook` sends `notice` to stderr, which
 * the desktop app keeps in its Hooks output.
 */
export function forGrok(surface: GrokSurface, name: string, r: HookResult): object | null {
  if (surface === "terminal") {
    return name === "hook-guard" && r.deny ? { decision: "deny", reason: r.deny } : null;
  }
  if (name === "hook-guard") {
    return r.deny ? { permission: "deny", user_message: r.deny, agent_message: r.deny } : { permission: "allow" };
  }
  if (name === "hook-prompt") return { continue: true };
  if (name === "hook-session") return r.context ? { additional_context: r.context } : {};
  return r.block ? { followup_message: followup(r.block) } : {};
}
