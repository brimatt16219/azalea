import { expect, test } from "vitest";
import { PACKAGE_NAME } from "./index";

test("package is wired into the workspace", () => {
  expect(PACKAGE_NAME).toBe("@azalea/protocol");
});
