import { expect, test } from "vitest";
import {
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
