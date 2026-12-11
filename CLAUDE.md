# Azalea: Claude Code Context

Azalea is a cozy co-op sky-island game. Players start on a tiny floating island with one tree and grow it, through skyblock-modpack style progression, into a thriving village with farms, machines, magic and friends. It runs in the browser, on mobile and on desktop from one TypeScript codebase, with a live authoritative server.

The docs in `docs/` are the source of truth. Read the relevant chapter before writing code for a system. If code and docs disagree, stop and flag it, then update whichever is wrong in the same PR.

## Always-loaded context

@docs/00-vision.md
@docs/01-architecture.md
@docs/14-decisions.md

## Read on demand

| Working on | Read |
|---|---|
| Networking, rooms, sync, saves | `docs/02-netcode.md` |
| Content definitions, DB tables, save format | `docs/03-data-model.md` |
| Tiles, height, islands, zones, time, weather | `docs/04-world.md` |
| Ages, quest book, skills, perks | `docs/05-progression.md` |
| Sieving, tools, machines, automation, storage | `docs/06-resources-and-tech.md` |
| Crops, animals, bees, cooking, fishing, codex | `docs/07-farming-and-life.md` |
| Any magic school | `docs/08-magic.md` |
| Combat, dungeons, bosses, raids, traversal, lore | `docs/09-combat-and-adventure.md` |
| Villagers, festivals, chat, market, co-op rules | `docs/10-villagers-and-social.md` |
| HUD, menus, input on each platform | `docs/11-ui-ux-controls.md` |
| Any sprite, tile, icon or animation | `docs/12-art-direction.md` and the `azalea-pixel-art` skill |
| What to build next and what "done" means | `docs/13-roadmap.md` |
| The first playable milestone | `docs/20-milestone-v0.1-spec.md` |
| The second milestone (Sprout, the first Blooming) | `docs/23-milestone-v0.2-spec.md` |
| The third milestone (Forge and Kitchen) | `docs/24-milestone-v0.3-spec.md` |
| The fourth milestone (Town) | `docs/25-milestone-v0.4-spec.md` |
| The fifth milestone (Gale) | `docs/26-milestone-v0.5-spec.md` |
| The sixth milestone (Spark and Signals) | `docs/27-milestone-v0.6-spec.md` |
| The seventh milestone (First Magic) | `docs/28-milestone-v0.7-spec.md` |
| The eighth milestone (Living Things) | `docs/29-milestone-v0.8-spec.md` |
| The ninth milestone (Deep Magic) | `docs/30-milestone-v0.9-spec.md` |
| M0 Foundation plan, pinned versions | `docs/21-milestone-m0-plan.md` |
| Deploying, environments, rolling back | `docs/22-deploy-runbook.md` |

## Non-negotiable rules

1. **Server authoritative.** Clients send intents. Only the world host mutates game state. Never trust a client-supplied quantity, position jump, item id or timestamp.
2. **Simulation is pure.** `packages/sim` has no DOM, no Phaser, no Colyseus, no Supabase, no `Date.now()`, no `Math.random()`. Time and randomness are injected. Everything in it is unit tested with Vitest.
3. **Content is data.** Blocks, items, recipes, quests, crops, creatures and villagers are definitions in `packages/content`, validated with Zod at build time. Adding content must not require engine changes. If it does, extend the engine generically first.
4. **Build engines, not features.** The design lists about 40 systems that sit on 13 shared engines (see `docs/01-architecture.md`). Before building a system, check which engine it belongs to and reuse it.
5. **Cozy tiebreaker.** When a design choice is unclear, pick the option that is kinder to a casual player hanging out with friends. Nothing destroys player builds. Nothing bad happens while a world is empty.
6. **Three platforms always.** Every screen must work with keyboard and mouse, touch, and gamepad. No hover-only interactions. Test at 360x640 and 1920x1080.
7. **Fully soloable.** Nothing may require two players. Anything that scales with players starts at one. Every milestone passes a solo check.
8. **No secrets in the client.** The Supabase secret key (`sb_secret_...`) lives only on the server. The client uses the publishable key.
9. **Art goes through its tool (D-050).** Tiles, items, icons, UI pieces and the player character are drawn in Dotquill, set-piece effects are baked from pixelfx and small effects are engine particles (D-064), detailed creatures, bosses and portraits from local diffusion. Never type a sprite as a text grid. Always use the `azalea-pixel-art` skill, and only colors from the locked palette.

## Workflow

- Work one roadmap milestone at a time. Each milestone starts with a hardening pass: turn the design chapter sections for that milestone into a build-ready spec in `docs/2x-milestone-*.md` (schemas, formulas, message types, acceptance tests), get owner approval, then build.
- Branch per feature, PR into `main`, conventional commits, CI must pass (`typecheck`, `lint`, `test`, `build`, `content:validate`, `art:build`, `art:lint`).
- Every gameplay rule gets a sim unit test. Every network message gets a host integration test using the in-memory transport.
- Record every significant decision in `docs/14-decisions.md` (date, decision, why, alternatives).
- Keep `CHANGELOG.md` updated per release.
- Balance numbers in the docs are starting values. Put them in `packages/content/src/balance.ts`, never inline.

## Commands (create these in M0)

```bash
pnpm dev              # client + server + content watcher
pnpm test             # vitest across packages
pnpm typecheck
pnpm lint
pnpm content:validate # zod validation + referential integrity of all content ids
pnpm art:build        # compile sprite sources into atlases
pnpm art:preview <id> # render one sprite at 8x to a PNG for visual review
pnpm art:lint         # palette compliance, stray pixels, outlines, tile seams
pnpm fx:bake [path]   # bake pixelfx set pieces to sprites (by hand, needs a pixelfx checkout, D-064)
pnpm build
pnpm smoke            # two-browser smoke test against a local stack
pnpm load             # 8 bots on one host for 10 game minutes, tick budget checked
pnpm bugs:issue <id>  # copy one in-game bug report to a GitHub issue, private details left out (D-300)
```

## Style

- TypeScript strict, no `any`, no default exports, named ids as string literal unions generated from content.
- Written content (docs, in-game text, commit bodies) avoids em-dashes. Use commas, periods or parentheses.
- In-game text is warm, short and lightly playful. All user-facing strings go through the i18n table (`packages/content/src/strings/en.ts`).
