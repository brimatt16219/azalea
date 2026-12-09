import { balance } from "@azalea/content";
import { expect, test } from "vitest";
import {
  BugReportRequestSchema,
  DisplayNameSchema,
  InviteCodeSchema,
  RejectReasonSchema,
  closeCodeForReject,
  rejectForCloseCode,
} from "./index";

test("every reject reason has its own close code in the app range", () => {
  const codes = RejectReasonSchema.options.map(closeCodeForReject);
  expect(new Set(codes).size).toBe(codes.length);
  for (const reason of RejectReasonSchema.options) {
    const code = closeCodeForReject(reason);
    expect(code).toBeGreaterThanOrEqual(4000);
    expect(code).toBeLessThan(5000);
    expect(rejectForCloseCode(code)).toBe(reason);
  }
  expect(rejectForCloseCode(1000)).toBeNull();
  expect(rejectForCloseCode(4999)).toBeNull();
});

test("invite codes are tidied before checking", () => {
  expect(InviteCodeSchema.parse(" abc234xy ")).toBe("ABC234XY");
  expect(InviteCodeSchema.safeParse("ABC10").success).toBe(false);
  expect(InviteCodeSchema.safeParse("ABC 234").success).toBe(false);
});

test("display names are trimmed and 2 to 16 characters", () => {
  expect(DisplayNameSchema.parse("  Ada  ")).toBe("Ada");
  expect(DisplayNameSchema.safeParse(" A ").success).toBe(false);
  expect(DisplayNameSchema.safeParse("A".repeat(17)).success).toBe(false);
});

test("a bug report is a text, a category, a context and maybe a PNG, nothing else", () => {
  const good = { text: " It floats ", category: "visual", context: { day: 3, zoneId: "home" } };
  expect(BugReportRequestSchema.parse(good).text).toBe("It floats");
  expect(BugReportRequestSchema.safeParse({ ...good, screenshot: "iVBORw0KGgo=" }).success).toBe(
    true,
  );
  for (const bad of [
    { ...good, text: "  " },
    { ...good, text: "a".repeat(balance.bugReports.textMax + 1) },
    { ...good, category: "spam" },
    { ...good, context: { email: "a@b.test" } },
    { ...good, accountId: "x" },
    { ...good, screenshot: "data:image/png;base64,AAAA" },
    { ...good, context: { errors: Array(balance.bugReports.consoleErrors + 1).fill("e") } },
  ]) {
    expect(BugReportRequestSchema.safeParse(bad).success).toBe(false);
  }
});
