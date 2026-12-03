# Build from the repository root:
#   docker build -f apps/server/Dockerfile -t azalea-server .
# Secrets are given to the running container as environment variables by the
# host. Nothing secret is copied in or baked into the image.

FROM node:26-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@12.25.1
COPY . .
RUN pnpm install --frozen-lockfile --filter "@azalea/server..."
RUN pnpm --filter @azalea/server build
# Drop development dependencies, keeping only what the server runs with.
RUN pnpm install --frozen-lockfile --prod --filter "@azalea/server..."

FROM node:26-slim
ENV NODE_ENV=production
# Same layout as the repository, so the links pnpm makes between folders still work.
COPY --from=build /repo/node_modules /app/node_modules
COPY --from=build /repo/apps/server/node_modules /app/apps/server/node_modules
COPY --from=build /repo/apps/server/package.json /app/apps/server/package.json
COPY --from=build /repo/apps/server/dist /app/apps/server/dist
WORKDIR /app/apps/server
USER node
EXPOSE 2567
CMD ["node", "dist/main.js"]
