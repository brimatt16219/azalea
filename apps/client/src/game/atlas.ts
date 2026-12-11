import { ATLAS_PAGES } from "@azalea/art";

/**
 * The one texture every sprite is on. Its first page holds the world
 * (terrain, entities, characters and items share it so they batch together,
 * docs/20-milestone-v0.1-spec.md, 11.2), and effects sit on pages of their
 * own (D-318). The boot scene loads every page and joins them into this one
 * texture, so a frame is found by its name whatever page it is on. The world
 * scene starts once it is there.
 */
export const ATLAS = "atlas";

/** Where the pages are served. */
export const ATLAS_URL = "/atlas";

/** Every page, the world's first. */
export const ATLAS_PAGE_NAMES: readonly string[] = ATLAS_PAGES;

/** The loader keys of one page's image and data. */
export const pageImageKey = (page: string): string => `atlas-page:${page}`;
export const pageDataKey = (page: string): string => `atlas-data:${page}`;
