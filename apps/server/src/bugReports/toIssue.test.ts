import { describe, expect, test } from "vitest";
import type { BugReport } from "./store";
import { issueFromReport, redact } from "./toIssue";

const ACCOUNT = "3f2b8c1a-9d4e-4f6a-8b2c-1d3e5f7a9b0c";
const WORLD = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";
const REPORT = "11111111-2222-4333-8444-555555555555";

function report(overrides: Partial<BugReport> = {}): BugReport {
  return {
    id: REPORT,
    accountId: ACCOUNT,
    createdAt: "2026-12-08T10:00:00.000Z",
    text: "The chest on Petal Rock will not open.\nI pressed A many times.",
    category: "controls",
    context: {
      clientVersion: "abc123",
      protocolVersion: 75,
      platform: "android",
      userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9)",
      screen: { width: 412, height: 915, ratio: 2.6 },
      device: "gamepad",
      where: "world",
      worldId: WORLD,
      local: false,
      zoneId: "home",
      position: { x: 3.25, y: -1.5 },
      day: 12,
      minute: 615,
      errors: [`TypeError: x is undefined at world ${WORLD}`],
      sentryEventId: "0123456789abcdef0123456789abcdef",
      writtenAt: "2026-12-08T09:59:00.000Z",
    },
    screenshotPath: `${REPORT}.png`,
    githubIssueUrl: null,
    ...overrides,
  };
}

describe("a bug report copied to GitHub", () => {
  test("keeps what helps fix the bug", () => {
    const issue = issueFromReport(report());
    expect(issue.title).toBe("[controls] The chest on Petal Rock will not open.");
    expect(issue.labels).toEqual(["bug"]);
    for (const shown of [
      "> I pressed A many times.",
      "| Client | abc123 |",
      "| Protocol | 75 |",
      "| Platform | android |",
      "| Screen | 412x915 at 2.6x |",
      "| Input | gamepad |",
      "| Zone | home |",
      "| Position | 3.3, -1.5 |",
      "| Game time | day 12, 10:15 |",
      "| Sentry event | 0123456789abcdef0123456789abcdef |",
      "TypeError: x is undefined at world [id]",
      REPORT,
    ]) {
      expect(issue.body).toContain(shown);
    }
  });

  test("leaves out the account, the world, the browser and the screenshot", () => {
    const issue = issueFromReport(report());
    const all = issue.title + issue.body;
    expect(all).not.toContain(ACCOUNT);
    expect(all).not.toContain(WORLD);
    expect(all).not.toContain("Mozilla");
    expect(all).not.toContain(".png");
  });

  test("hides emails, ids, keys and tokens the player or an error let slip", () => {
    const issue = issueFromReport(
      report({
        text: `Mail me at gil.s+azalea@example.test, my id is ${ACCOUNT}, key sb_secret_abcDEF123`,
        context: {
          errors: [
            "GET https://x.test/auth?access_token=abc.def&mode=1 failed",
            "token eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl",
          ],
        },
      }),
    );
    expect(issue.body).toContain("Mail me at [email], my id is [id], key [key]");
    expect(issue.body).toContain("access_token=[hidden]&mode=1");
    expect(issue.body).toContain("token [token]");
    expect(issue.body).not.toContain("example.test");
    expect(issue.body).not.toContain("eyJ");
  });

  test("cannot ping anyone or break out of its blocks", () => {
    const issue = issueFromReport(
      report({ text: "@owner look ``` | here", context: { errors: ["``` @x"] } }),
    );
    expect(issue.body).not.toMatch(/@owner/);
    expect(issue.body).not.toMatch(/```\s*@x/);
    expect(issue.body.split("```").length).toBe(3);
  });

  test("a long first line is cut for the title, and an empty context shows little", () => {
    const issue = issueFromReport(report({ text: "a".repeat(100), context: {} }));
    expect(issue.title).toBe(`[controls] ${"a".repeat(57)}...`);
    expect(issue.body).not.toContain("Recent console errors");
    expect(issue.body).toContain("| Category | controls |");
  });

  test("redact leaves ordinary words alone", () => {
    expect(redact("The tree by the dock floats at 12:00 on day 3")).toBe(
      "The tree by the dock floats at 12:00 on day 3",
    );
  });
});
