# 14. Decisions Log

Append new entries at the bottom. Format: id, date, decision, why, alternatives considered. Never rewrite history. To reverse a decision, add a new entry that supersedes the old one.

| Id | Date | Decision | Why | Alternatives |
|---|---|---|---|---|
| D-001 | 2026-12-02 | Game is named **Azalea** | Owner's choice. Ties to the flower theme and Chrysanthemum | |
| D-002 | 2026-12-02 | World is a **2D tile grid with 16 height layers**, drawn as 3/4 top-down pixel art | Keeps true pixel art sprites and skyblock building, far less work than 3D | True 3D voxels with orthographic camera, flat 2D |
| D-003 | 2026-12-02 | **One TypeScript codebase for browser, mobile and desktop**: Phaser plus React client, wrapped with Capacitor and Tauri | Owner wants all three platforms. Friends can join by link. Strongest fit for Claude Code and existing skills | Godot, separate native clients |
| D-004 | 2026-12-02 | **Colyseus authoritative server**, Supabase Postgres and Auth | Mature room and state sync model, known persistence stack from Chrysanthemum | SpacetimeDB (elegant but newer paradigm), Nakama, custom WebSocket server |
| D-005 | 2026-12-02 | **Shared co-op home island** per world. Solo is a world with one member | Most social, simplest netcode | Island per player with visiting, personal islands in one sky |
| D-006 | 2026-12-02 | **Shared world progress, personal character** (skills, gear, inventory, friendship) | Nobody is left behind, players keep identity | All shared, all personal |
| D-007 | 2026-12-02 | **Hybrid time**: in-game days while live, capped banked time for crops and machines only while empty. Calendar never advances offline | Rewards check-ins without offline punishment | Online-only, full real-time |
| D-008 | 2026-12-02 | **Cozy-first combat**: danger is off-island, raids are forecast and opt-in, builds cannot be destroyed | Top pillar | Terraria-style spawns and raids, no combat |
| D-009 | 2026-12-02 | **Forgiving death**: keep items, small Petal loss, woozy debuff, edge guard. Harsher mode is a world setting | Top pillar | Graves, item loss |
| D-010 | 2026-12-02 | **Linear ages (Seedling, Stone, Copper, Wind), then parallel branches**, convergent endgame | Shared early journey, specialization later | Fully linear, fully open |
| D-011 | 2026-12-02 | **Cozy reskin** for dark-inspired systems (Heartcraft, Kindred Shrines, Underside) | One consistent mood | Keep dark, per-world toggle |
| D-012 | 2026-12-02 | **Tiebreaker pillar is cozy co-op with friends** | Owner's choice when systems conflict | Modpack depth first, adventure first |
| D-013 | 2026-12-02 | **Free, code-drawn pixel art** from palette-indexed sources, guided by a project skill | Owner wants no paid tools | PixelLab MCP, Aseprite MCP, asset packs |
| D-014 | 2026-12-02 | **v1.0 includes every system in the bible.** Roadmap orders them across milestones v0.1 to v0.12 | Owner's decision | Smaller v1.0 with post-launch updates |
| D-015 | 2026-12-02 | Docs: full bible for all systems, **build-ready spec written per milestone** in a hardening pass (v0.1 spec is included now) | Numbers change after playtests, avoids rewriting specs | Build-ready detail for everything up front |
| D-016 | 2026-12-02 | Systems are built on **13 shared engines** | 40 systems are only feasible if they share engines | One-off implementations |
| D-017 | 2026-12-02 | World host logic lives in a **transport-agnostic `host` package** so the same code runs on the server and in a local worker | Enables offline single-player with identical rules | Server-only, separate offline implementation |
| D-018 | 2026-12-02 | Up to **8 players per world**, 16x16 tiles, 16x24 characters, Google sign-in plus guest | Friend-group scale and readability | |
| D-019 | 2026-12-02 | **No romance or marriage** with villagers in v1.0. Friendship caps at 10 hearts | Keeps co-op simple and tone gentle. Proposed default, owner may reverse | Stardew-style marriage |
| D-020 | 2026-12-02 | **No built-in voice chat** in v1.0 | Friends already have their own, large cost | WebRTC voice |
| D-021 | 2026-12-03 | Game renamed to **Azalea** (supersedes D-001) | Owner's choice | Cosmos, Anemone, Edelweiss |
| D-022 | 2026-12-03 | Progression is **five Blooms** (Sprout, Hearth, Gale, Canopy, Full Bloom), one per azalea petal, each ending in a Blooming event (refines D-010) | An azalea has five petals. Fewer, bigger stages | Eight ages |
| D-023 | 2026-12-03 | **100 percent soloable** is a hard rule. All scaling starts at one player | Owner requirement | Co-op only content |
| D-024 | 2026-12-03 | **Callings** are switchable for free with separate ranks | Works for solo and for groups | Main plus secondary, permanent choice |
| D-025 | 2026-12-03 | **Cooking is a pillar**: freeform cooking, variety hearts, connected kitchen, feasts, the cafe | Owner priority | Simple recipe list |
| D-026 | 2026-12-03 | Sprout adds resource orchards, sky nets, land plots, tiny helpers, bonsai pots, compressed blocks, mystery pods, reward satchels | Make Bloom 1 big | |
| D-027 | 2026-12-03 | Hearth adds community projects, craft minigames, licenses and Merit, storage and home upgrades, villager quest chains | Make Bloom 2 big | |
| D-028 | 2026-12-03 | Gale adds sailing the home island and moving contraptions. Creature taming ranch and second settlements were **not** selected | Owner's picks | |
| D-029 | 2026-12-03 | Canopy adds town districts, research tree, recipe modes, void quarry, realm weaving, signals and logic, villager workshops | Owner's picks | |
| D-030 | 2026-12-03 | Full Bloom adds Reseed (optional prestige) and Tempests. Starward voyage and alternate world types were **not** selected | Owner's picks | |
| D-031 | 2026-12-03 | Endgame cozy play relies on **content variety** (events, blocks, furniture, villager slice of life and quests), not new sandbox systems. Dream plot, landscaping powers, showcase tours and event builder are out of scope | Owner judged them excessive | |
| D-032 | 2026-12-03 | Flower-magic resource is named **Nectar** (was Bloom) | Avoids a clash with the Bloom stages | |
| D-033 | 2026-12-03 | **32 villagers**, at least one per system, each with a quest chain across the Blooms | Owner request | 26 villagers |
| D-034 | 2026-12-03 | Rendering uses **Phaser 4**. The chunk rendering technique is chosen in the v0.1 spec | It is the current stable major, v3 pipelines are gone | Stay on Phaser 3 |
| D-035 | 2026-12-03 | **Colyseus 0.18 for rooms and Schema sync only.** Its built-in netcode, database, admin and auth modules are not used | Prediction must live in `sim` and `host` so the offline worker runs the same rules (D-017). Persistence and auth stay on Supabase (D-004) | Adopt Colyseus netcode and database |
| D-036 | 2026-12-03 | Supabase uses **publishable and secret keys** and **asymmetric JWT verification through JWKS**. Legacy `anon` and `service_role` keys are never used | Supabase is retiring the legacy keys and the shared JWT secret | Legacy keys, shared secret verification |
| D-037 | 2026-12-03 | Game server is hosted on **Fly.io**, one always-on instance. Region to be confirmed by the owner at deploy time | Always-on container with WebSockets at low cost. Approved as the plan's recommendation | Railway, small VPS |
| D-038 | 2026-12-03 | **Toolchain majors are pinned in M0** (see `21-milestone-m0-plan.md`) and upgraded only between milestones | Many tools shipped new majors recently, stability during a milestone matters more than being current | Float on latest |
| D-039 | 2026-12-03 | M0 includes a **basic invite code flow** (`world_invites`) | The M0 done check needs a second player to join the same world, and worlds are invite-only | Open join by world id |
| D-040 | 2026-12-03 | **Master palette approved and locked**: 58 colors in 13 ramps (`packages/art/palette.json`). Adding or changing a color needs a new decision entry | Owner approved the swatch sheet and three sample tiles. The earlier figure of 48 colors did not match the listed ramps | 48 colors with shorter ramps |
| D-041 | 2026-12-03 | **Join tokens are signed with a key made fresh when the server process starts.** They last 60 seconds. The server uses `@colyseus/core` and `@colyseus/ws-transport` directly, not the umbrella `colyseus` package | One server process (D-037) means nothing else must read the tokens, so there is no extra secret to store or leak. A restart only makes clients ask for a new token. The umbrella package pulls in uWebSockets.js from git (blocked by pnpm) and the modules D-035 leaves out | A stored signing secret, verifying the Supabase token inside the room |
| D-042 | 2026-12-03 | **Guest accounts in no world are removed after 30 days away.** A guest who is a member or owner of any world is never removed | Anyone can press Play as a guest, so empty accounts pile up. A guest in no world owns nothing, so nothing is lost (rule 5) | Never clean up, clean up all idle guests |
| D-043 | 2026-12-03 | **Terrain is drawn as row strips**: per chunk and world row, the visible faces as plain quads from one atlas page through Phaser 4's normal quad batch, with entities sorted between rows. Checked for speed in the first client PR, with baking strips to textures as the fallback | Entities must be drawn between rows of blocks to hide correctly behind walls and trees, and terrain is edited constantly | `TilemapGPULayer` (one flat layer, nothing can sit between rows), `SpriteGPULayer` (built for static content) |
| D-044 | 2026-12-03 | **v0.1 is playable with keyboard and mouse, touch, and gamepad.** Polish (build mode, remapping, quick chat wheel) comes later | Rule 6 says three platforms always. The first v0.1 draft said keyboard and mouse first | Keyboard and mouse only in v0.1 |
| D-045 | 2026-12-03 | **A world can never run out of trees or dirt.** The sapling roll has a pity counter (sure after 10 misses), and the Azalea bud gives a sapling or a dirt when the island has none left in any form | A first tree had a 19 percent chance of no sapling, which would end a world in its first minutes (pillar 2, rule 5) | Leave it to luck, a regrowing starter tree |
| D-046 | 2026-12-03 | **An empty world is frozen, and every save is one transaction.** No rule runs during the 60 second linger. World state, chunks, tile entities and characters are written together or not at all | Nothing bad happens while a world is empty (rule 5), and a crash between separate writes could duplicate or lose items | Keep ticking during the linger, separate writes per table |
| D-047 | 2026-12-03 | **Left out of v0.1:** emotes, daily world backups, the profanity filter and per-client view filtering. Sapling growth is 4 minutes in v0.1 | None is needed for the core loop with invited friends on one small zone. With one tree and nothing else to do, 8 minutes was a long first wait | Build them all in v0.1 |
| D-048 | 2026-12-03 | **Everything is pixel art, the React UI included.** All text uses the pixel font Pixelify Sans, shipped with the app. Buttons, panels and every other UI surface have hard, notched pixel edges. No rounded corners, blur, gradients or soft shadows. Supersedes the "clean font for body text" and "rounded frames" lines in chapters 11 and 12 | Owner's call after seeing the M0 screens: smooth buttons and a smooth font did not match the game | A pixel font for headings only, smooth CSS panels |

## Open questions for the owner

1. D-019: confirm no romance, or add it to scope.
2. Should offline local worlds be uploadable to online worlds freely, or only before any market use (to prevent item injection into the shared market)? Current plan: uploaded worlds are flagged and cannot list on the global market.
3. Monetization: none planned. Confirm the game stays free for friends, which affects store listing choices.
4. Final villager names and personalities are placeholders. Owner may want to write these personally.
