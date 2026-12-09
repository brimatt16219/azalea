import type { BugCategory, BugContext } from "@azalea/protocol";

/** One bug report as it is kept (issue 241, D-300). Never an email or a name. */
export interface BugReport {
  id: string;
  /** Null once the account is gone (a guest cleaned up): the report is kept for its bug. */
  accountId: string | null;
  createdAt: string;
  text: string;
  category: BugCategory;
  context: BugContext;
  screenshotPath: string | null;
  githubIssueUrl: string | null;
}

export type NewBugReport = Pick<BugReport, "id" | "accountId" | "text" | "category" | "context">;

/**
 * Where bug reports and their screenshots live. The live server uses
 * Postgres and Supabase Storage with the secret key, tests plain maps.
 */
export interface BugReportStore {
  /** Puts a PNG in the private screenshot bucket and returns its path there. */
  saveScreenshot(reportId: string, png: Uint8Array): Promise<string>;
  insert(report: NewBugReport, screenshotPath: string | null): Promise<void>;
  get(id: string): Promise<BugReport | null>;
  setIssueUrl(id: string, url: string): Promise<void>;
  /** A signed link to a screenshot for the owner to look at, good for an hour. */
  screenshotLink(path: string): Promise<string | null>;
  /** Removes reports older than this many days, their screenshots first. Returns how many. */
  cleanup(olderThanDays: number): Promise<number>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** BugReportStore in plain maps. For tests and the local memory server. */
export class MemoryBugReportStore implements BugReportStore {
  readonly reports = new Map<string, BugReport>();
  readonly screenshots = new Map<string, Uint8Array>();

  constructor(private readonly nowMs: () => number = Date.now) {}

  saveScreenshot(reportId: string, png: Uint8Array): Promise<string> {
    const path = `${reportId}.png`;
    this.screenshots.set(path, png);
    return Promise.resolve(path);
  }

  insert(report: NewBugReport, screenshotPath: string | null): Promise<void> {
    this.reports.set(report.id, {
      ...report,
      createdAt: new Date(this.nowMs()).toISOString(),
      screenshotPath,
      githubIssueUrl: null,
    });
    return Promise.resolve();
  }

  get(id: string): Promise<BugReport | null> {
    return Promise.resolve(this.reports.get(id) ?? null);
  }

  setIssueUrl(id: string, url: string): Promise<void> {
    const report = this.reports.get(id);
    if (report) this.reports.set(id, { ...report, githubIssueUrl: url });
    return Promise.resolve();
  }

  screenshotLink(path: string): Promise<string | null> {
    return Promise.resolve(this.screenshots.has(path) ? `memory://${path}` : null);
  }

  cleanup(olderThanDays: number): Promise<number> {
    const cutoff = this.nowMs() - olderThanDays * DAY_MS;
    let removed = 0;
    for (const [id, report] of this.reports) {
      if (Date.parse(report.createdAt) >= cutoff) continue;
      if (report.screenshotPath) this.screenshots.delete(report.screenshotPath);
      this.reports.delete(id);
      removed += 1;
    }
    return Promise.resolve(removed);
  }
}
