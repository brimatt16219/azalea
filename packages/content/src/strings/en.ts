/**
 * English strings. Every user-facing string goes through this table.
 * Tone: warm, short, lightly playful. No em-dashes.
 */
export const en = {
  "app.name": "Azalea",
  "app.tagline": "A little island in the sky, grown with friends.",

  "ui.common.back": "Back",
  "ui.common.cancel": "Cancel",
  "ui.common.confirm": "Sounds good",
  "ui.common.loading": "One moment...",
  "ui.common.retry": "Try again",

  "ui.title.wakingUp": "The island is still waking up. Check back soon!",

  "ui.dev.sprites.open": "Sprite gallery",
  "ui.dev.sprites.testError": "Send a test error",
  "ui.dev.sprites.title": "Sprite gallery",
  "ui.dev.sprites.count": "{count} sprites",
  "ui.dev.sprites.scale": "Size {scale}x",
  "ui.dev.sprites.tiled": "Tiled 3x3",
  "ui.dev.sprites.single": "Single",
  "ui.dev.sprites.frames": "{count} frames",
  "ui.dev.sprites.empty": "No sprites yet.",
  "ui.dev.sprites.loadFailed": "The sprite sheets did not load. Run pnpm art:build and refresh.",

  "ui.welcome.playAsGuest": "Play as a guest",
  "ui.welcome.signInGoogle": "Sign in with Google",
  "ui.welcome.guestNote": "You can save your progress to an account any time.",

  "ui.name.title": "What should we call you?",
  "ui.name.placeholder": "Your name",
  "ui.name.save": "That's me",
  "ui.name.hint": "2 to 16 letters. You can change it later.",
  "ui.name.tooShort": "A name needs at least 2 letters.",
  "ui.name.tooLong": "That name is a bit long. Try 16 letters or fewer.",

  "ui.worlds.title": "Your worlds",
  "ui.worlds.empty": "No worlds yet. Start one, or join a friend.",
  "ui.worlds.create": "Start a new world",
  "ui.worlds.join": "Join with a code",
  "ui.worlds.playingAs": "Playing as {name}",
  "ui.worlds.changeName": "Change name",
  "ui.worlds.yours": "yours",
  "ui.worlds.nameNeeded": "Give your world a name first.",
  "ui.worlds.namePlaceholder": "World name",
  "ui.worlds.codePlaceholder": "Invite code",

  "ui.lobby.players": "Who's here",
  "ui.lobby.you": "(you)",
  "ui.lobby.guest": "guest",
  "ui.lobby.invite": "Invite a friend",
  "ui.lobby.inviteCopied": "Invite link copied. Send it to a friend!",
  "ui.lobby.connecting": "Flying to the island...",
  "ui.lobby.inviteReady": "Here is an invite. Share the code or the link with a friend!",
  "ui.lobby.inviteCode": "Invite code",
  "ui.lobby.inviteLink": "Invite link",
  "ui.lobby.backToWorlds": "Back to your worlds",
  "ui.lobby.leave": "Leave world",
  "ui.lobby.saveProgress": "Playing as a guest. Link an account to keep this island safe.",
  "ui.lobby.linkGoogle": "Link Google account",

  "ui.join.joining": "Joining your friend's world...",
  "ui.refresh.button": "Refresh",

  "error.signIn": "Signing in didn't work. Please try again.",
  "error.generic": "Something went a little sideways. Please try again.",
  "error.offline": "Can't reach the sky right now. Check your connection.",
  "error.pleaseRefresh": "Azalea has been updated. Please refresh to keep playing.",
  "error.invite.invalid": "That invite code didn't work. Ask your friend for a fresh one.",
  "error.invite.expired": "That invite has expired. Ask your friend for a fresh one.",
  "error.world.full": "That world is full (8 friends already live there).",
  "error.world.notMember": "You're not part of that world yet. Ask for an invite.",
  "error.tooFast": "Easy there! Give it a second and try again.",
  "error.signedInElsewhere": "You opened Azalea somewhere else, so this window is taking a nap.",
} as const;

export type StringKey = keyof typeof en;
