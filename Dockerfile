# syntax = docker/dockerfile:1

# One image definition for every app in apps/. Pick the app with the APP build arg
# (its folder name under apps/), e.g. `docker build --build-arg APP=budget .`
# The build context is the monorepo root (see .github/workflows/fly-deploy.yml).
# NODE_VERSION comes from the root .node-version, e.g.
# `docker build --build-arg APP=budget --build-arg NODE_VERSION="$(cat .node-version)" .`

ARG NODE_VERSION
FROM node:${NODE_VERSION}-slim AS base

LABEL fly_launch_runtime="SvelteKit"

# SvelteKit app lives here
WORKDIR /app

# Set production environment
ENV NODE_ENV="production"


# Toolchain and package store shared by the two stages below. Neither ends up in the final image.
FROM base AS deps

# Install packages needed to build node modules. ca-certificates is required for the
# bundled sentry-cli binary (used by the Sentry vite plugin) to verify TLS when uploading
# source maps — it doesn't share Node's bundled cert store.
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y build-essential node-gyp pkg-config python-is-python3 ca-certificates

# pnpm via corepack, pinned by the root package.json's packageManager field
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# The workspace lockfile and packages/ are visible from the repo-root context. Fetch from
# the lockfile alone first so the dependency layer stays cached across source-only changes.
# NODE_ENV=production (set in base) would otherwise make pnpm skip the devDependencies the
# build needs.
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch --prod=false


# Production node_modules for the runtime image, installed from the lockfile. It only sees
# package.json files, so it runs alongside the build and stays cached until dependencies change.
# The virtual store sits inside the app's node_modules so that folder can be copied on its own.
# Its links to packages/ dangle in the final image: Vite bundles those packages into the build.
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

# Copy the workspace, then install only this app and the workspace packages it uses.
# The filter selects the app by path (braces are needed for `...` to also pull in its
# workspace dependencies), so no package name is needed.
COPY . .
RUN pnpm install --offline --frozen-lockfile --prod=false --fail-if-no-match --filter "{./apps/${APP}}..."

WORKDIR /repo/apps/${APP}

# Build application. SENTRY_AUTH_TOKEN (optional) lets the Sentry vite plugin upload source
# maps. It is passed as a BuildKit secret (`flyctl deploy --build-secret`, see fly-deploy.yml)
# rather than an ARG/ENV, so it reaches only this RUN step and never lands in an image layer
# or the build cache. Without it the build succeeds and just skips the upload.
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/SENTRY_AUTH_TOKEN 2>/dev/null || true)" pnpm run build

# Strip source maps from server bundle (adapter-node hardcodes sourcemap: true)
RUN find build -name "*.map" -delete


# Final stage for app image
FROM base

ARG APP

# Install sqlite3 CLI for database backups
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y sqlite3 && \
    rm -rf /var/lib/apt/lists/*

COPY --from=prod-deps /prod/apps/${APP}/package.json /app
COPY --from=prod-deps /prod/apps/${APP}/node_modules /app/node_modules

# Copy built application
COPY --from=build /repo/apps/${APP}/build /app/build

# Copy migrations and the standalone migration runner (uses drizzle-orm, not the
# drizzle-kit CLI, so drizzle-kit can stay a devDependency)
COPY --from=build /repo/apps/${APP}/src/lib/server/db/migrations /app/src/lib/server/db/migrations
COPY --from=build /repo/scripts/migrate.js /app/scripts/migrate.js

# Setup sqlite3 on a separate volume
RUN mkdir -p /data
VOLUME /data

# Copy and set permissions for startup script
COPY scripts/start.sh /app/start.sh
RUN chmod +x /app/start.sh

# Start the server by default, this can be overwritten at runtime. DATABASE_URL and other
# runtime env come from each app's fly.toml [env] and Fly secrets.
EXPOSE 3000
CMD [ "/app/start.sh" ]
