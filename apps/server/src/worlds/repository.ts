import type { Storage } from "@azalea/host";
import type { MemberRole, WorldSummary } from "@azalea/protocol";

export interface Profile {
  id: string;
  displayName: string;
}

export interface NewInvite {
  code: string;
  worldId: string;
  createdBy: string;
  expiresAt: Date;
  uses: number;
}

export type RedeemResult =
  { status: "ok" | "already_member"; worldId: string } | { status: "invalid" | "expired" | "full" };

/**
 * Everything the server reads and writes outside a running world. The live
 * server implements it with Postgres, tests with plain maps. It is also the
 * world Storage, so a room needs only this one thing.
 */
export interface WorldRepository extends Storage {
  getProfile(profileId: string): Promise<Profile | null>;
  setDisplayName(profileId: string, displayName: string): Promise<void>;
  listWorlds(profileId: string): Promise<WorldSummary[]>;
  /** Creates the world with its creator as owner. Returns the new world id. */
  createWorld(owner: string, name: string, seed: number): Promise<string>;
  getRole(worldId: string, profileId: string): Promise<MemberRole | null>;
  getSeed(worldId: string): Promise<number | null>;
  /** False if the code is already taken (the caller picks another). */
  createInvite(invite: NewInvite): Promise<boolean>;
  /** Removes guest accounts that belong to no world and have been away this long. Returns how many. */
  cleanupStaleGuests(olderThanDays: number): Promise<number>;
  /** Atomic: checks the code, the dates and the member cap, then adds the member. */
  redeemInvite(code: string, profileId: string, maxMembers: number): Promise<RedeemResult>;
}
