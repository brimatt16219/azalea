/**
 * Every tunable number in the game lives here, never inline in rules.
 * Values are the starting values from the design docs and change after playtests.
 */
export const balance = {
  world: {
    /** Members per world (D-018). */
    maxMembers: 8,
  },
  bankedTime: {
    /** Cap on offline progress for crops and machines, in real seconds (docs/02-netcode.md). */
    baseCapSec: 60 * 60,
    maxCapSec: 12 * 60 * 60,
  },
} as const;
