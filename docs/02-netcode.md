# 02. Netcode and Persistence

## Model

- One **world** is one save: a home island plus its other zones. A world has 1 to 8 members.
- While at least one member is connected, the world is **live**: a `WorldHost` runs it inside a Colyseus `WorldRoom`.
- When the last member leaves, the host saves, records `lastActiveAt`, stops stepping the simulation, and shuts down after a 60 second grace period. Nothing changes in a world with nobody in it (D-046). Banked time, from v0.2, is the only offline progress.
- Solo play uses the same path: a live world with one member. Offline local worlds run the same `WorldHost` in a Web Worker (see architecture).

## Authority and flow

1. Client sends an **intent** message, tagged with a client sequence number.
2. Host validates the schema (Zod), rate limits, then validates against state.
3. Host applies the action through `sim`, producing state changes and **events**.
4. Host sends results to interested clients: Schema patches for entities, explicit messages for tiles, inventories and events.
5. On rejection, host replies `reject { seq, reason }` and the client rolls back any prediction.

## Tick

- Simulation at 20 Hz fixed step. Schema patches at 10 Hz. Movement inputs are sent at up to 20 Hz.
- Time-based things (crops, machines, cooldowns) are scheduled as events on a priority queue keyed by world time, not polled.

## What syncs how

| Data | Mechanism |
|---|---|
| Players, creatures, villagers, dropped items, vehicles in the client's zone and view radius | Colyseus Schema with per-client view filtering |
| Tile chunks | Request and response messages. Chunk payload is palette-compressed and run-length encoded binary |
| Tile changes | `blockDelta` messages batched per tick to clients subscribed to that chunk |
| Tile entity public state (machine progress, crop stage) | `tileEntityDelta` batched messages to chunk subscribers |
| Own inventory, skills, quests, wallet | Private messages to that player only (full on join, deltas after) |
| Open container contents | Sent on open, deltas while open, to viewers of that container |
| World state (time, weather, Almanac, unlock flags) | Small shared Schema object |
| Chat | Messages through the room, persisted to a rolling log (last 200 lines per world) |

## Interest management

- Each player has a current `zoneId` and subscribes to chunks within a radius of 3 chunks of their position (7x7 chunks).
- Per-client filtering uses Colyseus `StateView`. From v0.4 each client's view holds the state of the zone its player is in (players, drops, villagers), and a roster of everyone is shared for the players list (D-110). Within one zone everything is still sent; filtering by view radius waits for a zone larger than it. In v0.1 the single 48x48 zone was sent whole (D-047). A Schema class holds at most 63 fields, so wide state is split into nested Schemas.
- Entities are visible within 2.5 chunks. Players in the same zone are always visible on the minimap.
- Zones with no players do not tick, except home, which runs while anyone is in the world. A frozen zone's timers wait out the gap when someone enters it; a zone with growth or machines can be caught up with banked time instead when one exists (D-110).

## Movement

- Client predicts movement locally using `sim/movement` with the same collision data.
- Client sends `input { seq, dx, dy, flags, dtMs }`.
- Host simulates, keeps the last processed `seq` per player, and includes it in that player's Schema state.
- Client reconciles: rewinds to the acknowledged state and replays unacknowledged inputs. Other players are interpolated 100 ms in the past.
- Host enforces a speed envelope. Three violations in 5 seconds cause a snap back.

## Core messages (extend per milestone)

The exact v0.1 payloads, rate classes and refusal reasons are in `20-milestone-v0.1-spec.md`, section 7. The tables here are the overview.

Client to server:

| Message | Payload |
|---|---|
| `input` | `seq, dx, dy, flags, dtMs` |
| `requestChunks` | `zoneId, coords[]` |
| `selectSlot` | `slot` (the held hotbar slot) |
| `breakStart` / `breakCancel` | `x, y, z` |
| `place` | `slot, x, y, z` (`rotation` is added with the first block that turns) |
| `interact` | `targetKind, targetId or x,y,z, verb` |
| `craft` | `recipeId, count`, and the station's cell for station recipes |
| `repair` | `slot`, the station's cell |
| `containerClose` | |
| `setAppearance` | `hair, outfit` |
| `moveItem` | `from {container, slot}, to {container, slot}, count` |
| `dropItem` | `slot, count` |
| `chat` | `channel, text` |
| `emote` | `emoteId` (not in v0.1, D-047) |

Server to client:

| Message | Payload |
|---|---|
| `welcome` | `protocolVersion, characterSnapshot, worldSnapshot, zoneId` |
| `chunk` | `zoneId, cx, cy, bytes, tileEntities[]` |
| `blockDelta` | `zoneId, changes[{x,y,z,blockId}]` |
| `tileEntityDelta` | `zoneId, changes[]` |
| `inventoryDelta` | `container, slots[]` |
| `containerOpen` / `containerClosed` | the container's cell, and its slots on open |
| `event` | `kind, data` (toasts, sounds, quest progress, level up) |
| `chat` | `from, channel, text, ts, about?` (`join` or `leave`, a line the host writes when someone comes or goes) |
| `reject` | `seq, reason` |

All schemas live in `packages/protocol` and are shared by both sides.

## Concurrency rules

- Actions are processed in arrival order within a tick. The first valid action wins. Later conflicting actions are rejected with a friendly reason.
- Breaking a block is a held action: host tracks `breakStart` time and completes it when `hardness / toolPower` seconds have passed and the player is still in reach and has not cancelled. Two players breaking the same block add their progress.
- Container transfers are atomic swaps validated against server-side contents.

## Banked time (hybrid offline progress)

When a world goes from empty to live:

1. `elapsed = now - lastActiveAt`, capped at `bankCap` (default 1 real hour, raised by Sundial upgrades to at most 12 hours).
2. The calendar does **not** advance. Seasons, festivals, weather, raids, villager needs and decay never progress offline.
3. Each growable and each processing machine receives `elapsed` as banked time, applied through the same scheduled-event path, limited by its inputs, outputs and energy available at shutdown. Networks are solved once at shutdown to produce a per-machine energy allowance.
4. Players see a "While you were away" summary.

The same routine catches up a zone that had no players while the world was live, using world time instead of real time and with no cap.

## Persistence

- `Storage` interface: `loadWorld`, `saveWorld`, `loadCharacter`, `appendChat`, `loadChat`. `saveWorld` takes everything that changed (world state, chunks, tile entities, characters) and writes it in **one transaction**, so a crash can never save a chest without the character who emptied it (D-046).
- Dirty tracking per chunk, per tile entity group, per character.
- Autosave every 60 seconds and on last player leave, on zone unload and on graceful shutdown (SIGTERM handler flushes all rooms).
- Write-behind queue with retry and backoff. If the database is unreachable for more than 5 minutes, the room warns players and keeps the state in memory.
- Daily rolling backups of each world (7 kept), restorable by the world owner from the world settings screen (not in v0.1, D-047).

## Joining and identity

- Client authenticates with Supabase, gets a JWT, calls `POST /worlds/:id/join-token`, then joins the room with that token.
- The join token is a ticket that says "this player is a member of this world". It lasts 60 seconds and is signed with a key the server process makes at start and never stores (D-041). The room checks it in `static onAuth` before giving a seat, so the room never needs the Supabase token.
- The room verifies the token, loads or creates the character for `(worldId, profileId)`.
- Worlds are invite-only. The owner creates invite codes. Roles: owner, member, guest (guest is used for cross-world visiting, with build and container permissions off by default).

## Disconnects

- On unexpected disconnect, the character stays in the world for 30 seconds (invulnerable), then is removed. Reconnection within that window resumes the session.
- Characters always re-enter at their last safe position on the home island if their last zone was an instance that has since closed.

## Cross-world services

Market, mail, leaderboards and profile pages are HTTP endpoints backed by Postgres, not room state. The host calls them for operations that move items (escrow pattern: the item leaves the character inventory in the same transaction that creates the listing or mail).
