# Production image for rechly.de and self-hosted installs.
# Built by .github/workflows/image.yml on GitHub, so the server that runs the
# site never has to build it. NEXT_PUBLIC_* values are inlined at build time
# and come in as build args; every other variable is read at runtime.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts skips Electron's binary download, which the web build doesn't need.
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_APPWRITE_ENDPOINT
ARG NEXT_PUBLIC_APPWRITE_PROJECT_ID
ARG NEXT_PUBLIC_REPOSITORY_URL
ARG NEXT_PUBLIC_CONTACT_EMAIL
ARG NEXT_PUBLIC_LINKEDIN_URL
ARG NEXT_PUBLIC_TWITTER_HANDLE
ARG NEXT_PUBLIC_GOOGLE_ANALYTICS_ID
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
ARG NEXT_PUBLIC_RECHLY_WORKSPACE_ENABLED
ARG NEXT_PUBLIC_RECHLY_TERMINE_ENABLED
ARG NEXT_PUBLIC_RECHLY_MCP_ENABLED
ARG NEXT_PUBLIC_RECHLY_INBOX_ENABLED
ARG NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
# output: "standalone" (next.config.ts) holds the server and only the
# node_modules it needs; static assets and public/ are copied next to it.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# The standalone server bundles node-appwrite into its own code, so the package
# is not there for the one-off scripts in /app/scripts (migrate-*.mjs). Copy it
# and its only dependency, so `node scripts/migrate-....mjs` works in a shell
# inside the running container.
COPY --from=deps --chown=node:node /app/node_modules/node-appwrite ./node_modules/node-appwrite
COPY --from=deps --chown=node:node /app/node_modules/node-fetch-native-with-agent ./node_modules/node-fetch-native-with-agent
USER node
EXPOSE 3000
CMD ["node", "server.js"]
