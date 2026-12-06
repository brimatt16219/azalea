import { describe, expect, test } from "vitest";
import { detectShell, readAuthLink } from "./shell";

describe("shells (11.3)", () => {
  test("a plain browser is the web, and each shell is told apart", () => {
    expect(detectShell({})).toBe("web");
    expect(detectShell({ __TAURI_INTERNALS__: {} })).toBe("desktop");
    const capacitor = (platform: string, native = true) => ({
      Capacitor: { isNativePlatform: () => native, getPlatform: () => platform },
    });
    expect(detectShell(capacitor("android"))).toBe("android");
    expect(detectShell(capacitor("ios"))).toBe("ios");
    // Capacitor's web build defines the global too, but is not a shell.
    expect(detectShell(capacitor("web", false))).toBe("web");
  });

  test("the sign-in deep link gives its code or its error, and anything else is ignored", () => {
    expect(readAuthLink("azalea://auth?code=abc-123")).toEqual({ code: "abc-123" });
    expect(readAuthLink("azalea://auth/?code=abc")).toEqual({ code: "abc" });
    expect(readAuthLink("azalea://auth?error=access_denied&error_description=Nope")).toEqual({
      error: "Nope",
    });
    expect(readAuthLink("azalea://auth#error=server_error")).toEqual({ error: "server_error" });
    expect(readAuthLink("azalea://auth")).toBeNull();
    expect(readAuthLink("azalea://join/ABC?code=x")).toBeNull();
    expect(readAuthLink("https://evil.example/auth?code=x")).toBeNull();
    expect(readAuthLink("not a url")).toBeNull();
  });
});
