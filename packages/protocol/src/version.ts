/**
 * Bumped whenever a message or synced Schema changes in a way an older client
 * cannot handle. The host rejects mismatched clients with a "please refresh" reason.
 */
export const PROTOCOL_VERSION = 114;
