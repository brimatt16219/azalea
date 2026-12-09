import { z } from "zod";
import { createSupabaseBugReportStore } from "./supabaseStore";
import { issueFromReport } from "./toIssue";

/**
 * The owner's step from a bug report to a GitHub issue (issue 241, D-300):
 *
 *   pnpm bugs:issue <report id> [--dry-run] [--screenshot] [--force]
 *
 * Reads the report with the secret key, leaves out every private detail
 * (issueFromReport), opens the issue and writes its link back on the report.
 * --dry-run prints the issue and opens nothing. --screenshot prints an hour
 * long private link to the screenshot in this terminal only, to look at and
 * attach by hand if it shows nothing private. --force opens a second issue
 * for a report that already has one.
 *
 * Needs SUPABASE_URL, SUPABASE_SECRET_KEY, and unless --dry-run, GITHUB_TOKEN
 * (a token that can open issues) and GITHUB_REPOSITORY (owner/name). They
 * belong in the server's .env or the owner's shell, never in the client (rule 8).
 */

const Env = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
  GITHUB_TOKEN: z.string().min(1).optional(),
  GITHUB_REPOSITORY: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/)
    .optional(),
});
const IssueReply = z.object({ html_url: z.url() });

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const id = args.find((arg) => !arg.startsWith("--"));
if (!id || !z.uuid().safeParse(id).success) {
  fail("Usage: pnpm bugs:issue <report id> [--dry-run] [--screenshot] [--force]");
}

const env = Env.safeParse(process.env);
if (!env.success) {
  const names = [...new Set(env.error.issues.map((issue) => issue.path.join(".")))];
  fail(`Missing or invalid environment variables: ${names.join(", ")}`);
}

const store = createSupabaseBugReportStore(
  env.data.SUPABASE_URL.replace(/\/+$/, ""),
  env.data.SUPABASE_SECRET_KEY,
);
const report = await store.get(id);
if (!report) fail(`No bug report ${id}.`);

if (flags.has("--screenshot")) {
  const link = report.screenshotPath ? await store.screenshotLink(report.screenshotPath) : null;
  console.log(link ? `Screenshot (private, an hour): ${link}` : "This report has no screenshot.");
}

const draft = issueFromReport(report);
if (flags.has("--dry-run")) {
  console.log(`${draft.title}\n\n${draft.body}`);
  process.exit(0);
}
if (report.githubIssueUrl && !flags.has("--force")) {
  fail(`Already copied: ${report.githubIssueUrl} (use --force for another issue).`);
}

const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository } = env.data;
if (!token || !repository) fail("GITHUB_TOKEN and GITHUB_REPOSITORY are needed to open an issue.");

const response = await fetch(`https://api.github.com/repos/${repository}/issues`, {
  method: "POST",
  headers: {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "azalea-bug-reports",
    "X-GitHub-Api-Version": "2022-11-28",
  },
  body: JSON.stringify(draft),
});
if (!response.ok) fail(`GitHub refused the issue: ${response.status} ${await response.text()}`);
const { html_url: url } = IssueReply.parse(await response.json());
await store.setIssueUrl(report.id, url);
console.log(`Opened ${url}`);
