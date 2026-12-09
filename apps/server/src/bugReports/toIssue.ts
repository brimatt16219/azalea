import type { BugReport } from "./store";

/**
 * Turning a kept bug report into a GitHub issue (issue 241, D-300). The repo
 * is public, so only what helps fix the bug goes in: the player's words, the
 * build, the device and where in the game it happened. Never the account id,
 * the world id, the browser's own description, or the screenshot.
 */
export interface IssueDraft {
  title: string;
  body: string;
  labels: string[];
}

const TITLE_TEXT_MAX = 60;
const ERROR_MAX = 300;

const PATTERNS: [RegExp, string][] = [
  // Tokens first, so the id rule below does not leave half of one.
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]"],
  [/\bsb_(secret|publishable)_\w+/g, "[key]"],
  [/\b(access_token|refresh_token|token|key|secret|code)=[^&\s"']+/gi, "$1=[hidden]"],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]"],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]"],
];

/** Hides emails, ids, keys and tokens that a player or an error message may have let slip. */
export function redact(text: string): string {
  return PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}

/** Text that cannot break out of a Markdown code block or ping anyone. */
function quiet(text: string): string {
  return text.replaceAll("```", "'''").replace(/@(?=\w)/g, "@​");
}

function clock(minute: number): string {
  const hour = Math.floor(minute / 60);
  return `${String(hour).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

/** The issue for one report, with every private detail left out. */
export function issueFromReport(report: BugReport): IssueDraft {
  const text = quiet(redact(report.text.trim()));
  const firstLine = (text.split("\n")[0] ?? "").trim();
  const short =
    firstLine.length > TITLE_TEXT_MAX ? `${firstLine.slice(0, TITLE_TEXT_MAX - 3)}...` : firstLine;
  const c = report.context;

  const facts: [string, string | undefined][] = [
    ["Category", report.category],
    ["Sent", report.createdAt.slice(0, 10)],
    ["Client", c.clientVersion],
    ["Protocol", c.protocolVersion?.toString()],
    ["Platform", c.platform],
    ["Screen", c.screen ? `${c.screen.width}x${c.screen.height} at ${c.screen.ratio}x` : undefined],
    ["Input", c.device],
    ["Where", c.where],
    ["Offline world", c.local === undefined ? undefined : c.local ? "yes" : "no"],
    // A zone id is a content id ("home", "zone.frost_spire"), redacted all the same.
    ["Zone", c.zoneId === undefined ? undefined : redact(c.zoneId)],
    ["Position", c.position ? `${c.position.x.toFixed(1)}, ${c.position.y.toFixed(1)}` : undefined],
    [
      "Game time",
      c.day === undefined
        ? undefined
        : `day ${c.day}${c.minute === undefined ? "" : `, ${clock(c.minute)}`}`,
    ],
    ["Sentry event", c.sentryEventId === undefined ? undefined : redact(c.sentryEventId)],
  ];
  const rows = facts
    .filter((fact): fact is [string, string] => fact[1] !== undefined && fact[1] !== "")
    .map(([name, value]) => `| ${name} | ${quiet(value).replaceAll("|", "/")} |`);

  const errors = (c.errors ?? []).map((error) => {
    const line = redact(error);
    return quiet(line.length > ERROR_MAX ? `${line.slice(0, ERROR_MAX - 3)}...` : line);
  });

  const body = [
    "Reported from inside the game.",
    "",
    "## What the player wrote",
    "",
    ...text.split("\n").map((line) => `> ${line}`),
    "",
    "## Context",
    "",
    "| | |",
    "|---|---|",
    ...rows,
    ...(errors.length > 0 ? ["", "## Recent console errors", "", "```", ...errors, "```"] : []),
    "",
    `Report \`${report.id}\` (the screenshot, if any, stays private).`,
  ].join("\n");

  return { title: `[${report.category}] ${short || "Bug report"}`, body, labels: ["bug"] };
}
