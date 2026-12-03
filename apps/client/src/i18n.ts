import { en, type StringKey } from "@azalea/content";

/**
 * Looks up a user-facing string. Every string on screen goes through here.
 * Placeholders are written as {name} and filled from `vars`.
 */
export function t(key: StringKey, vars: Record<string, string | number> = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}
