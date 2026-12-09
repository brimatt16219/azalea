import {
  BlueprintDataSchema,
  MemberRoleSchema,
  type MemberRole,
  type WorldSummary,
} from "@azalea/protocol";
import { balance } from "@azalea/content";
import {
  blueprintCode,
  isBlueprintCode,
  type ChatLine,
  type SavedCharacter,
  type StoredBlueprint,
  type WorldSave,
} from "@azalea/host";
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { NewInvite, Profile, RedeemResult, WorldRepository } from "./repository";
import { characterFromRow, chatLinesFromRows, saveWorldArgs, worldSaveFromRow } from "./worldRows";

const UNIQUE_VIOLATION = "23505";
/** A blueprint as the table gives it back, checked before a world uses it. */
const BlueprintRow = z.object({ name: z.string().min(1).max(64), data: BlueprintDataSchema });

const ProfileRow = z.object({ id: z.string(), display_name: z.string() });
const WorldRef = z.object({
  id: z.string(),
  name: z.string(),
  blooms: z.number().int(),
  day: z.number().int(),
});
const MembershipRow = z.object({ role: MemberRoleSchema, worlds: WorldRef });
const RoleRow = z.object({ role: MemberRoleSchema });
const SeedRow = z.object({ seed: z.number().int() });
const DataRow = z.object({ data: z.unknown() });
const RedeemRow = z.object({
  status: z.enum(["ok", "already_member", "invalid", "expired", "full"]),
  world_id: z.string().nullable(),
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
        .select("role, worlds!inner(id, name, blooms, day)")
        .eq("profile_id", profileId)
        .order("joined_at", { ascending: true });
      check(error, "listWorlds");
      return z
        .array(MembershipRow)
        .parse(data)
        .map(({ role, worlds: { id, name, blooms, day } }) => ({ id, name, role, blooms, day }));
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

    async loadWorld(worldId): Promise<WorldSave | null> {
      const { data, error } = await db.rpc("load_world", { p_world_id: worldId });
      check(error, "loadWorld");
      return worldSaveFromRow(data);
    },

    async saveWorld(worldId, delta) {
      const { error } = await db.rpc("save_world", saveWorldArgs(worldId, delta));
      check(error, "saveWorld");
    },

    async loadCharacter(worldId, profileId): Promise<SavedCharacter | null> {
      const { data, error } = await db
        .from("characters")
        .select("data")
        .eq("world_id", worldId)
        .eq("profile_id", profileId)
        .maybeSingle();
      check(error, "loadCharacter");
      return data === null ? null : characterFromRow(DataRow.parse(data).data);
    },

    async appendChat(worldId, line) {
      const { error } = await db.rpc("append_chat", {
        p_world_id: worldId,
        p_profile_id: line.from.profileId,
        p_name: line.from.name,
        p_body: line.text,
        p_keep: balance.chat.keptLines,
      });
      check(error, "appendChat");
    },

    async saveBlueprint(owner, name, data) {
      // A code taken already is drawn again (call 32).
      for (let tries = 0; tries < 8; tries++) {
        const code = blueprintCode(randomInt);
        const { error } = await db.from("blueprints").insert({ code, owner, name, data });
        if (error?.code === UNIQUE_VIOLATION) continue;
        check(error, "saveBlueprint");
        return code;
      }
      throw new Error("saveBlueprint found no free code");
    },

    async loadBlueprint(code) {
      if (!isBlueprintCode(code)) return null;
      const { data, error } = await db
        .from("blueprints")
        .select("name, data")
        .eq("code", code)
        .maybeSingle();
      check(error, "loadBlueprint");
      if (data === null) return null;
      const row = BlueprintRow.safeParse(data);
      return row.success ? (row.data as StoredBlueprint) : null;
    },

    async loadChat(worldId, limit): Promise<ChatLine[]> {
      const { data, error } = await db
        .from("chat_log")
        .select("ts, profile_id, name, body")
        .eq("world_id", worldId)
        .order("id", { ascending: false })
        .limit(limit);
      check(error, "loadChat");
      return chatLinesFromRows(data);
    },
  };
}
