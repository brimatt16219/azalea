# Azalea: Design Bible and Build Docs

A cozy co-op sky-island game for browser, mobile and desktop. Start on 25 tiles with one tree. Grow it with friends through farming, sieving, machines and seven schools of magic and a lot of cooking, through five Blooms, until the Azalea is in full flower. Fully playable solo.

## How to use these docs with Claude Code

1. Create an empty repo and copy this folder's contents into its root (`CLAUDE.md`, `docs/`, `.claude/`).
2. Open Claude Code in the repo. `CLAUDE.md` loads the vision, architecture and decisions automatically and points to the rest.
3. First prompt: "Read docs/13-roadmap.md and docs/01-architecture.md, then plan milestone M0 Foundation and wait for my approval."
4. After M0: "Build milestone v0.1 from docs/20-milestone-v0.1-spec.md."
5. For each later milestone, ask for the hardening pass first (a build-ready spec written from the design chapters), approve it, then build.

## Running it locally

Needs Node 24 or newer and pnpm 12.

```bash
pnpm install
cp apps/client/.env.example apps/client/.env.local   # public values only
pnpm --filter @azalea/server dev:memory              # server with worlds in memory, no secret needed
pnpm --filter @azalea/client dev                     # http://localhost:5173
```

`pnpm dev` runs the client and the real server together. The real server needs `apps/server/.env` with the Supabase secret key (see `apps/server/.env.example`). `pnpm smoke` runs the two-browser smoke test. Deploying and rolling back are in `docs/22-deploy-runbook.md`.

## Contents

| File | What it covers |
|---|---|
| `CLAUDE.md` | Project context, rules, workflow, commands |
| `docs/00-vision.md` | Pitch, pillars, tone, shared versus personal, core loops |
| `docs/01-architecture.md` | Stack, repo layout, the 13 engines, testing, deployment |
| `docs/02-netcode.md` | Authority, sync, messages, banked time, persistence |
| `docs/03-data-model.md` | Content schemas, runtime state, chunk format, database |
| `docs/04-world.md` | Tiles and height, building, zones, time, seasons, weather |
| `docs/05-progression.md` | The five Blooms, solo guarantee, Almanac, villager quests, licenses, callings, research, recipe modes, skills |
| `docs/06-resources-and-tech.md` | Resource chain, modular tools, networks, automation, Archive, multiblocks, pockets, transmutation, shrines, rails, airships |
| `docs/07-farming-and-life.md` | Farming, flowers, crossbreeding, resource crops, animals, bees, cooking, artisan, fishing, codex, economy |
| `docs/08-magic.md` | Florabinding, Brewing, Aspectry, Golemcraft, Heartcraft, Stargazing, Spellweaving |
| `docs/09-combat-and-adventure.md` | Combat, death, creatures, dungeons, bosses, raids, islands, traversal, realms, lore |
| `docs/10-villagers-and-social.md` | Villagers, island rating, festivals, minigames, co-op rules, chat, customization, decor, visiting, market, achievements |
| `docs/11-ui-ux-controls.md` | Input on all platforms, HUD, screens, onboarding, accessibility |
| `docs/12-art-direction.md` | Style, sizes, palette, sprite format, pipeline |
| `docs/13-roadmap.md` | Milestones M0 to v1.0 with done criteria |
| `docs/14-decisions.md` | Decision log and open questions |
| `docs/20-milestone-v0.1-spec.md` | Build-ready spec for the first playable |
| `docs/21-milestone-m0-plan.md` | M0 Foundation plan, version check, PR split, owner checklist |
| `docs/22-deploy-runbook.md` | Environments, settings, health checks, rolling back |
| `.claude/skills/azalea-pixel-art/SKILL.md` | Project skill for drawing and reviewing sprites |
