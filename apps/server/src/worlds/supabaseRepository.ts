import { MemberRoleSchema, type MemberRole, type WorldSummary } from "@azalea/protocol";
import { SAVE_VERSION, type WorldState } from "@azalea/sim";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { NewInvite, Profile, RedeemResult, WorldRepository } from "./repository";

const UNIQUE_VIOLATION = "23505";

const ProfileRow = z.object({ id: z.string(), display_name: z.string() });
const WorldRef = z.object({ id: z.string(), name: z.string() });
const MembershipRow = z.object({ role: MemberRoleSchema, worlds: WorldRef });
const RoleRow = z.object({ role: MemberRoleSchema });
const SeedRow = z.object({ seed: z.number().int() });
const StateRow = z.object({ state: z.unknown(), save_version: z.number().int() });
const RedeemRow = z.object({
  status: z.enum(["ok", "already_member", "invalid", "expired", "full"]),
  world_id: z.string().nullable(),
});
const SavedState = z.object({
  saveVersion: z.literal(SAVE_VERSION),
  seed: z.number(),
  rngState: z.number(),
  time: z.object({ tick: z.number().int().min(0) }),
});

interface DbError {
  message: string;
  code?: string;
}

function check(error: DbError | null, what: string): void {
  if (error) throw new Error(`${what} failed: ${error.message}`);
}

/**
 * WorldRepository on Supabase Postgres. It connects with the secret key, which
 * bypasses Row Level Security: this is the only writer of game tables. Every
 * row read back is checked with Zod, so a schema drift fails loudly.
 */
export function createSupabaseRepository(url: string, secretKey: string): WorldRepository {
  const db = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  return {
    async getProfile(profileId): Promise<Profile | null> {
      const { data, error } = await db
        .from("profiles")
        .select("id, display_name")
        .eq("id", profileId)
        .maybeSingle();
      check(error, "getProfile");
      if (data === null) return null;
      const row = ProfileRow.parse(data);
      return { id: row.id, displayName: row.display_name };
    },

    async setDisplayName(profileId, displayName) {
      const { error } = await db
        .from("profiles")
        .update({ display_name: displayName })
        .eq("id", profileId);
      check(error, "setDisplayName");
    },

    async listWorlds(profileId): Promise<WorldSummary[]> {
      const { data, error } = await db
        .from("world_members")
        .select("role, worlds!inner(id, name)")
        .eq("profile_id", profileId)
        .order("joined_at", { ascending: true });
      check(error, "listWorlds");
      return z
        .array(MembershipRow)
        .parse(data)
        .map((row) => ({ id: row.worlds.id, name: row.worlds.name, role: row.role }));
    },

    async createWorld(owner, name, seed) {
      const { data, error } = await db.rpc("create_world", {
        p_owner: owner,
        p_name: name,
        p_seed: seed,
      });
      check(error, "createWorld");
      return z.string().parse(data);
    },

    async getRole(worldId, profileId): Promise<MemberRole | null> {
      const { data, error } = await db
        .from("world_members")
        .select("role")
        .eq("world_id", worldId)
        .eq("profile_id", profileId)
        .maybeSingle();
      check(error, "getRole");
      return data === null ? null : RoleRow.parse(data).role;
    },

    async getSeed(worldId) {
      const { data, error } = await db
        .from("worlds")
        .select("seed")
        .eq("id", worldId)
        .maybeSingle();
      check(error, "getSeed");
      return data === null ? null : SeedRow.parse(data).seed;
    },

    async createInvite(invite: NewInvite) {
      const { error } = await db.from("world_invites").insert({
        code: invite.code,
        world_id: invite.worldId,
        created_by: invite.createdBy,
        expires_at: invite.expiresAt.toISOString(),
        uses_left: invite.uses,
      });
      if (error?.code === UNIQUE_VIOLATION) return false;
      check(error, "createInvite");
      return true;
    },

    async redeemInvite(code, profileId, maxMembers): Promise<RedeemResult> {
      const { data, error } = await db.rpc("redeem_invite", {
        p_code: code,
        p_profile: profileId,
        p_max_members: maxMembers,
      });
      check(error, "redeemInvite");
      const row = z.array(RedeemRow).length(1).parse(data)[0];
      if (!row) throw new Error("redeemInvite returned nothing");
      if (row.status === "ok" || row.status === "already_member") {
        if (row.world_id === null) throw new Error("redeemInvite returned no world");
        return { status: row.status, worldId: row.world_id };
      }
      return { status: row.status };
    },

    async cleanupStaleGuests(olderThanDays) {
      const { data, error } = await db.rpc("cleanup_stale_guests", {
        p_older_than: `${olderThanDays} days`,
      });
      check(error, "cleanupStaleGuests");
      return z.number().int().parse(data);
    },

    async loadWorld(worldId): Promise<WorldState | null> {
      const { data, error } = await db
        .from("worlds")
        .select("state, save_version")
        .eq("id", worldId)
        .maybeSingle();
      check(error, "loadWorld");
      if (data === null) return null;
      const row = StateRow.parse(data);
      if (row.state === null) return null;
      // Save migrations arrive with the first save format change (packages/host/src/migrations).
      return SavedState.parse(row.state);
    },

    async saveWorld(worldId, state) {
      const { error } = await db
        .from("worlds")
        .update({
          state,
          save_version: state.saveVersion,
          last_active_at: new Date().toISOString(),
        })
        .eq("id", worldId);
      check(error, "saveWorld");
    },
  };
}
