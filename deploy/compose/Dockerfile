ARG NODE_IMAGE=node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6
FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NODE_OPTIONS=--dns-result-order=ipv4first npm_config_fetch_timeout=30000 npm_config_fetch_retries=1
COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts
ARG NPM_OFFLINE=false
RUN --mount=type=cache,id=runoza-npm,target=/root/.npm npm ci --offline=${NPM_OFFLINE} --ignore-scripts --no-audit --no-fund && npm run build:server && rm -rf node_modules && npm ci --offline=${NPM_OFFLINE} --omit=dev --workspace @runoza/server --workspace @runoza/worker --workspace @runoza/migrate --include-workspace-root=false --ignore-scripts --no-audit --no-fund && node --input-type=module -e 'await import("./packages/providers/dist/index.js"); await import("./packages/execution/dist/index.js")'
# Keep the official Node binary on the same Debian release without shipping npm or a shell.
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd AS runtime
COPY --from=build /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/server ./apps/server
COPY --from=build /app/apps/worker ./apps/worker
COPY --from=build /app/apps/migrate ./apps/migrate
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/packages ./packages
COPY --from=build /app/package.json ./package.json
COPY LICENSE ./LICENSE
USER 65532:65532
EXPOSE 3000
CMD ["node","apps/server/dist/main.js"]
