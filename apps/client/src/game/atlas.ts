/**
 * The one atlas page every sprite is on (terrain, entities and characters
 * share it so they batch together, docs/20-milestone-v0.1-spec.md, 11.2).
 * The boot scene loads it. The world scene starts once it is there.
 */
export const ATLAS = "atlas";
export const ATLAS_IMAGE = "/atlas/atlas.png";
export const ATLAS_DATA = "/atlas/atlas.json";
