/**
 * The word list of the profanity filter (docs/25-milestone-v0.4-spec.md, call
 * 26 and 7.6). The host applies it to chat and signs while the world's filter
 * is on. A word matches whole, in any case, with letters repeated or split by
 * spaces and common stand-ins (0 for o, 1 for i, 3 for e, 4 for a, $ for s).
 * Kept short on purpose: it is a gentle net for a world of friends, not a wall.
 */
export const FILTER_WORDS: readonly string[] = [
  "arse",
  "arsehole",
  "ass",
  "asshole",
  "bastard",
  "bitch",
  "bollocks",
  "bullshit",
  "cock",
  "crap",
  "cunt",
  "damn",
  "dick",
  "dickhead",
  "fag",
  "faggot",
  "fuck",
  "fucked",
  "fucker",
  "fucking",
  "motherfucker",
  "nigga",
  "nigger",
  "piss",
  "prick",
  "pussy",
  "retard",
  "shit",
  "shitty",
  "slut",
  "twat",
  "wanker",
  "whore",
];
