/**
 * Every tunable number in the game lives here, never inline in rules.
 * Values are the starting values from the design docs and change after playtests.
 */
export const balance = {
  world: {
    /** Members per world (D-018). */
    maxMembers: 8,
    /** A world with nobody in it keeps running this long, then saves and sleeps. */
    emptyLingerSec: 60,
    /** How often a world with players in it saves. */
    saveIntervalSec: 60,
  },
  accounts: {
    /** A guest who is in no world is removed after this many days away. Guests in a world are kept forever. */
    guestCleanupDays: 30,
  },
  invites: {
    codeLength: 8,
    /** An invite works for a week. */
    expiresSec: 7 * 24 * 60 * 60,
    /** Enough for a whole friend group from one link. */
    uses: 8,
  },
  bankedTime: {
    /** Cap on offline progress for crops and machines, in real seconds (docs/02-netcode.md). */
    baseCapSec: 60 * 60,
    maxCapSec: 12 * 60 * 60,
  },
} as const;
