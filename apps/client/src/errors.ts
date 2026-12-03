import type { StringKey } from "@azalea/content";
import type { ApiError } from "./net/api";
import type { ConnectionEnd } from "./net/GameConnection";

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
  server_error: "error.generic",
};

const END: Record<ConnectionEnd, StringKey> = {
  protocol_mismatch: "error.pleaseRefresh",
  bad_message: "error.generic",
  rate_limited: "error.tooFast",
  world_full: "error.world.full",
  not_allowed: "error.world.notMember",
  signed_in_elsewhere: "error.signedInElsewhere",
  left: "error.generic",
  lost: "error.offline",
};

/** The friendly string for a failed request. */
export function apiErrorKey(error: ApiError): StringKey {
  return API[error];
}

/** The friendly string for a world session that ended. */
export function endKey(reason: ConnectionEnd): StringKey {
  return END[reason];
}
