# Changelog

All notable changes to Azalea are recorded here, one section per release.

## Unreleased (M0 Foundation)

- Monorepo scaffold: pnpm workspaces, Turborepo, strict TypeScript, ESLint, Prettier, Vitest.
- CI on GitHub Actions: typecheck, lint, test, build, content and art checks on every PR and on `main`.
- `packages/content`: Zod schemas for blocks, items, recipes and tile entities, define helpers, id unions, balance and English strings. `pnpm content:validate` checks shapes, duplicate ids, dangling references, missing strings and sprites, and reachability from the starter island.
- `packages/protocol`: protocol version, Zod-validated message registry (welcome, ping, pong, reject), and Colyseus Schema classes for the connected-players list.
