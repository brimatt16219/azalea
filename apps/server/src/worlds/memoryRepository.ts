import { randomUUID } from "node:crypto";
import {
  MemoryStorage,
  type StoredBlueprint,
  type SavedCharacter,
  type ChatLine,
  type SaveDelta,
  type WorldSave,
} from "@azalea/host";
import type { MemberRole, WorldSummary } from "@azalea/protocol";
import type { NewInvite, Profile, RedeemResult, WorldRepository } from "./repository";

interface World {
  id: string;
  name: string;
  seed: number;
  members: Map<string, MemberRole>;
  /** Copied out of each save, as save_world does. */
  blooms: number;
  day: number;
}

/** WorldRepository in plain maps, with the same rules as the database functions. For tests. */
export class MemoryRepository implements WorldRepository {
  readonly profiles = new Map<string, Profile>();
  readonly worlds = new Map<string, World>();
  readonly invites = new Map<string, NewInvite>();
  /** Where worlds are saved: the host's own in-memory storage. */
  readonly storage = new MemoryStorage();

  constructor(private readonly nowMs: () => number = Date.now) {}

  addProfile(displayName: string): Profile {
    const profile = { id: randomUUID(), displayName };
    this.profiles.set(profile.id, profile);
    return profile;
  }

  /** Gives a known account id a profile if it has none, like the database trigger does. */
  ensureProfile(id: string): void {
    if (this.profiles.has(id)) return;
    const digits = String(this.profiles.size + 1).padStart(4, "0");
    this.profiles.set(id, { id, displayName: `Sprout ${digits}` });
  }

  getProfile(profileId: string): Promise<Profile | null> {
    return Promise.resolve(this.profiles.get(profileId) ?? null);
  }

  setDisplayName(profileId: string, displayName: string): Promise<void> {
    const profile = this.profiles.get(profileId);
    if (profile) profile.displayName = displayName;
    return Promise.resolve();
  }

  listWorlds(profileId: string): Promise<WorldSummary[]> {
    const list: WorldSummary[] = [];
    for (const world of this.worlds.values()) {
      const role = world.members.get(profileId);
      if (role) {
        const { id, name, blooms, day } = world;
        list.push({ id, name, role, blooms, day });
      }
    }
    return Promise.resolve(list);
  }

  createWorld(owner: string, name: string, seed: number): Promise<string> {
    const id = randomUUID();
    this.worlds.set(id, {
      id,
      name,
      seed,
      members: new Map([[owner, "owner"]]),
      blooms: 0,
      day: 1,
    });
    return Promise.resolve(id);
  }

  getRole(worldId: string, profileId: string): Promise<MemberRole | null> {
    return Promise.resolve(this.worlds.get(worldId)?.members.get(profileId) ?? null);
  }

  getSeed(worldId: string): Promise<number | null> {
    return Promise.resolve(this.worlds.get(worldId)?.seed ?? null);
  }

  createInvite(invite: NewInvite): Promise<boolean> {
    if (this.invites.has(invite.code)) return Promise.resolve(false);
    this.invites.set(invite.code, { ...invite });
    return Promise.resolve(true);
  }

  redeemInvite(code: string, profileId: string, maxMembers: number): Promise<RedeemResult> {
    return Promise.resolve(this.redeem(code, profileId, maxMembers));
  }

  private redeem(code: string, profileId: string, maxMembers: number): RedeemResult {
    const invite = this.invites.get(code);
    const world = invite && this.worlds.get(invite.worldId);
    if (!invite || !world) return { status: "invalid" };
    if (world.members.has(profileId)) return { status: "already_member", worldId: world.id };
    if (invite.expiresAt.getTime() <= this.nowMs() || invite.uses <= 0) {
      return { status: "expired" };
    }
    if (world.members.size >= maxMembers) return { status: "full" };
    world.members.set(profileId, "member");
    invite.uses -= 1;
    return { status: "ok", worldId: world.id };
  }

  cleanupStaleGuests(): Promise<number> {
    // Memory worlds vanish on restart anyway.
    return Promise.resolve(0);
  }

  loadWorld(worldId: string): Promise<WorldSave | null> {
    return this.storage.loadWorld(worldId);
  }

  saveWorld(worldId: string, delta: SaveDelta): Promise<void> {
    const world = this.worlds.get(worldId);
    if (world) {
      world.blooms = delta.state.blooms;
      world.day = delta.state.time.day;
    }
    return this.storage.saveWorld(worldId, delta);
  }

  loadCharacter(worldId: string, profileId: string): Promise<SavedCharacter | null> {
    return this.storage.loadCharacter(worldId, profileId);
  }

  appendChat(worldId: string, line: ChatLine): Promise<void> {
    return this.storage.appendChat(worldId, line);
  }

  loadChat(worldId: string, limit: number): Promise<ChatLine[]> {
    return this.storage.loadChat(worldId, limit);
  }

  saveBlueprint(owner: string, name: string, data: StoredBlueprint["data"]): Promise<string> {
    return this.storage.saveBlueprint(owner, name, data);
  }

  loadBlueprint(code: string): Promise<StoredBlueprint | null> {
    return this.storage.loadBlueprint(code);
  }
}
