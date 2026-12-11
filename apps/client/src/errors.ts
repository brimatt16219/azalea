import type { StringKey } from "@azalea/content";
import type { RejectReason } from "@azalea/protocol";
import type { ApiError } from "./net/api";
import type { ConnectionEnd } from "./net/GameConnection";
import { inShell } from "./platform/shell";

const API: Record<ApiError, StringKey> = {
  offline: "error.offline",
  unauthorized: "error.signIn",
  bad_request: "error.generic",
  rate_limited: "error.tooFast",
  not_found: "error.generic",
  not_member: "error.world.notMember",
  invite_invalid: "error.invite.invalid",
  invite_expired: "error.invite.expired",
  world_full: "error.world.full",
  too_many_reports: "error.bug.tooMany",
  server_error: "error.generic",
};

const END: Record<ConnectionEnd, StringKey> = {
  // A shell cannot fetch a newer game by refreshing: it needs the newer test build (section 9).
  protocol_mismatch: inShell ? "error.pleaseUpdate" : "error.pleaseRefresh",
  bad_message: "error.generic",
  rate_limited: "error.tooFast",
  world_full: "error.world.full",
  not_allowed: "error.world.notMember",
  signed_in_elsewhere: "error.signedInElsewhere",
  too_far: "refuse.tooFar",
  blocked: "refuse.blocked",
  no_support: "refuse.noSupport",
  out_of_bounds: "refuse.outOfBounds",
  not_empty: "refuse.notEmpty",
  supports_something: "refuse.supportsSomething",
  missing_items: "refuse.missingItems",
  inventory_full: "refuse.inventoryFull",
  busy: "refuse.busy",
  wrong_target: "refuse.wrongTarget",
  too_fast: "error.tooFast",
  chat_too_long: "refuse.chatTooLong",
  locked: "refuse.locked",
  not_done: "refuse.notDone",
  already_claimed: "refuse.alreadyClaimed",
  needs_heat: "refuse.needsHeat",
  wrong_fluid: "refuse.wrongFluid",
  tank_full: "refuse.tankFull",
  tank_empty: "refuse.tankEmpty",
  bed_taken: "refuse.bedTaken",
  helper_cap: "refuse.helperCap",
  needs_open_side: "refuse.needsOpenSide",
  plot_cap: "refuse.plotCap",
  not_adjacent: "refuse.notAdjacent",
  needs_part: "refuse.needsPart",
  sold_out: "refuse.soldOut",
  not_ready: "refuse.notReady",
  not_hungry: "refuse.notHungry",
  wrong_part: "refuse.wrongPart",
  no_slot: "refuse.noSlot",
  cannot_modify: "refuse.cannotModify",
  worn: "refuse.worn",
  not_formed: "refuse.notFormed",
  confirm_break: "refuse.confirmBreak",
  missing: "refuse.missing",
  no_rod: "refuse.noRod",
  no_water: "refuse.noWater",
  no_session: "refuse.noSession",
  no_pels: "refuse.noPels",
  not_yours: "refuse.notYours",
  cannot_sell: "refuse.cannotSell",
  kit_tier: "refuse.kitTier",
  drawer_other: "refuse.drawerOther",
  drawer_full: "refuse.drawerFull",
  backpack_worn: "refuse.backpackWorn",
  nothing_to_undo: "refuse.nothingToUndo",
  gift_week: "refuse.giftWeek",
  few_hearts: "refuse.fewHearts",
  downed: "refuse.downed",
  wrong_slot: "refuse.wrongSlot",
  shut: "refuse.shut",
  no_merit: "refuse.noMerit",
  licensed: "refuse.licensed",
  no_home: "refuse.noHome",
  project_blocked: "refuse.projectBlocked",
  seat_taken: "refuse.seatTaken",
  cafe_incomplete: "refuse.cafeIncomplete",
  wrong_dish: "refuse.wrongDish",
  not_owner: "refuse.notOwner",
  no_barn: "refuse.noBarn",
  barn_full: "refuse.barnFull",
  no_torque: "refuse.noTorque",
  too_many_cells: "refuse.tooManyCells",
  no_track: "refuse.noTrack",
  cart_full: "refuse.cartFull",
  not_coupled: "refuse.notCoupled",
  no_line: "refuse.noLine",
  no_dock: "refuse.noDock",
  not_discovered: "refuse.notDiscovered",
  outpost: "refuse.outpost",
  no_sails: "refuse.noSails",
  pin_limit: "refuse.pinLimit",
  wrong_tier: "refuse.wrongTier",
  card_full: "refuse.cardFull",
  wrong_card: "refuse.wrongCard",
  no_station: "refuse.noStation",
  blueprint_too_big: "refuse.blueprintTooBig",
  blueprint_limit: "refuse.blueprintLimit",
  unknown_code: "refuse.unknownCode",
  same: "refuse.same",
  capstone_used: "refuse.capstoneUsed",
  no_nectar: "refuse.noNectar",
  already_known: "refuse.alreadyKnown",
  no_points: "refuse.noPoints",
  wrong: "refuse.wrong",
  enchant_full: "refuse.enchantFull",
  no_socket: "refuse.noSocket",
  museum_has: "refuse.museumHas",
  no_vitality: "refuse.noVitality",
  min_hearts: "refuse.minHearts",
  rite_incomplete: "refuse.riteIncomplete",
  not_night: "refuse.notNight",
  not_up: "refuse.notUp",
  wrong_trace: "refuse.wrongTrace",
  no_starlight: "refuse.noStarlight",
  too_long: "refuse.tooLong",
  no_aether: "refuse.noAether",
  left: "error.generic",
  lost: "error.offline",
};

/** The friendly string for a failed request. */
export function apiErrorKey(error: ApiError): StringKey {
  return API[error];
}

/** The friendly string for something the host (or our own check) refused in the world. */
export function rejectKey(reason: RejectReason): StringKey {
  // Inside a world this means "that thing may not be touched", not "you may not come in".
  return reason === "not_allowed" ? "refuse.notAllowed" : END[reason];
}

/** The friendly string for a world session that ended. */
export function endKey(reason: ConnectionEnd): StringKey {
  return END[reason];
}
