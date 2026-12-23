# syntax = docker/dockerfile:1

# The build context is the repo root: `docker build --build-arg APP=budget --build-arg
# NODE_VERSION="$(cat .node-version)" .`

ARG NODE_VERSION
FROM node:${NODE_VERSION}-slim AS base

LABEL fly_launch_runtime="SvelteKit"

WORKDIR /app

ENV NODE_ENV="production"


FROM base AS deps

# ca-certificates: the sentry-cli binary needs it for TLS; it doesn't use Node's cert store.
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y build-essential node-gyp pkg-config python-is-python3 ca-certificates

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# Fetch from the lockfile alone so this layer stays cached across source-only changes.
# NODE_ENV=production would otherwise make pnpm skip the devDependencies the build needs.
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch --prod=false


# The virtual store sits inside the app's node_modules so that folder can be copied on its own. Its
# links to packages/ dangle in the final image, which is fine: Vite bundles them.
FROM deps AS prod-deps

ARG APP
RUN test -n "$APP" || (echo "APP build arg is required (e.g. --build-arg APP=budget)" >&2; exit 1)

# Not /repo: `pnpm fetch` left a node_modules there with a different virtual store.
WORKDIR /prod
COPY --parents package.json pnpm-lock.yaml pnpm-workspace.yaml packages/*/package.json apps/${APP}/package.json ./
RUN pnpm install --offline --frozen-lockfile --prod --fail-if-no-match --filter "./apps/${APP}" \
    --config.virtual-store-dir="apps/${APP}/node_modules/.pnpm"


FROM deps AS build

ARG APP

# The braces are needed for `...` to pull in workspace dependencies of a path filter.
COPY . .
RUN pnpm install --offline --frozen-lockfile --prod=false --fail-if-no-match --filter "{./apps/${APP}}..."

WORKDIR /repo/apps/${APP}

# SENTRY_AUTH_TOKEN is a BuildKit secret so it never lands in an image layer or the build cache.
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/SENTRY_AUTH_TOKEN 2>/dev/null || true)" pnpm run build

# Strip source maps from server bundle (adapter-node hardcodes sourcemap: true)
RUN find build -name "*.map" -delete


FROM base

ARG APP

# Install sqlite3 CLI for database backups
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y sqlite3 && \
    rm -rf /var/lib/apt/lists/*

COPY --from=prod-deps /prod/apps/${APP}/package.json /app
COPY --from=prod-deps /prod/apps/${APP}/node_modules /app/node_modules

COPY --from=build /repo/apps/${APP}/build /app/build

COPY --from=build /repo/apps/${APP}/src/lib/server/db/migrations /app/src/lib/server/db/migrations
COPY --from=build /repo/scripts/migrate.js /app/scripts/migrate.js

RUN mkdir -p /data
VOLUME /data

COPY scripts/start.sh /app/start.sh
RUN chmod +x /app/start.sh

EXPOSE 3000
CMD [ "/app/start.sh" ]
