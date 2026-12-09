import { BugCategorySchema, BugContextSchema } from "@azalea/protocol";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { BugReport, BugReportStore } from "./store";

/** The private bucket screenshots go in, made by the bug_reports migration. */
export const SCREENSHOT_BUCKET = "bug-screenshots";
/** How many old reports one cleanup pass removes. The job runs daily, so a backlog clears. */
const CLEANUP_BATCH = 500;
const LINK_SEC = 60 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;

const ReportRow = z.object({
  id: z.string(),
  account_id: z.string().nullable(),
  created_at: z.string(),
  text: z.string(),
  category: BugCategorySchema,
  context: BugContextSchema,
  screenshot_path: z.string().nullable(),
  github_issue_url: z.string().nullable(),
});
const OldRow = z.object({ id: z.string(), screenshot_path: z.string().nullable() });

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what} failed: ${error.message}`);
}

/**
 * BugReportStore on Supabase. It connects with the secret key, so it lives
 * only on the server and in the owner's own script (rule 8).
 */
export function createSupabaseBugReportStore(
  url: string,
  secretKey: string,
  nowMs: () => number = Date.now,
): BugReportStore {
  const db = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const bucket = () => db.storage.from(SCREENSHOT_BUCKET);

  return {
    async saveScreenshot(reportId, png) {
      const path = `${reportId}.png`;
      const { error } = await bucket().upload(path, png, {
        contentType: "image/png",
        upsert: false,
      });
      check(error, "saveScreenshot");
      return path;
    },

    async insert(report, screenshotPath) {
      const { error } = await db.from("bug_reports").insert({
        id: report.id,
        account_id: report.accountId,
        text: report.text,
        category: report.category,
        context: report.context,
        screenshot_path: screenshotPath,
      });
      check(error, "insertBugReport");
    },

    async get(id): Promise<BugReport | null> {
      const { data, error } = await db
        .from("bug_reports")
        .select(
          "id, account_id, created_at, text, category, context, screenshot_path, github_issue_url",
        )
        .eq("id", id)
        .maybeSingle();
      check(error, "getBugReport");
      if (data === null) return null;
      const row = ReportRow.parse(data);
      return {
        id: row.id,
        accountId: row.account_id,
        createdAt: row.created_at,
        text: row.text,
        category: row.category,
        context: row.context,
        screenshotPath: row.screenshot_path,
        githubIssueUrl: row.github_issue_url,
      };
    },

    async setIssueUrl(id, issueUrl) {
      const { error } = await db
        .from("bug_reports")
        .update({ github_issue_url: issueUrl })
        .eq("id", id);
      check(error, "setIssueUrl");
    },

    async screenshotLink(path) {
      const { data, error } = await bucket().createSignedUrl(path, LINK_SEC);
      return error ? null : data.signedUrl;
    },

    async cleanup(olderThanDays) {
      const cutoff = new Date(nowMs() - olderThanDays * DAY_MS).toISOString();
      const { data, error } = await db
        .from("bug_reports")
        .select("id, screenshot_path")
        .lt("created_at", cutoff)
        .limit(CLEANUP_BATCH);
      check(error, "findOldBugReports");
      const rows = z.array(OldRow).parse(data);
      if (rows.length === 0) return 0;
      // Screenshots first: a row goes only once nothing of it is left in the bucket.
      const paths = rows.flatMap((row) => (row.screenshot_path ? [row.screenshot_path] : []));
      if (paths.length > 0) {
        const removed = await bucket().remove(paths);
        check(removed.error, "removeOldScreenshots");
      }
      const ids = rows.map((row) => row.id);
      const { error: deleteError } = await db.from("bug_reports").delete().in("id", ids);
      check(deleteError, "removeOldBugReports");
      return rows.length;
    },
  };
}
