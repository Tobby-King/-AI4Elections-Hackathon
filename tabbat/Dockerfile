# syntax=docker/dockerfile:1
# Tabbat web app: Next.js standalone server on Node 22.
# Build:  docker build -t tabbat .
# Run:    see docker-compose.yml

FROM node:22.23.5-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Optional: behind a corporate proxy, pass its CA as a build secret:
#   docker build --secret id=npm_ca,src=/path/to/ca.crt .
RUN --mount=type=secret,id=npm_ca,required=false sh -c '[ -f /run/secrets/npm_ca ] && export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; npm ci --no-audit --no-fund'

FROM node:22.23.5-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The result files in docs/ are already saved; the organisers' claims are outside this folder.
RUN npm run build

FROM node:22.23.5-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 TABBAT_DATA_DIR=/app/data
# Safe for the internet unless the operator decides otherwise (docs/security-check.md):
# public demo mode is on, and the well-known demo passcode never works.
ENV TABBAT_PUBLIC_DEMO=true TABBAT_REQUIRE_STRONG_PASSCODE=true
RUN addgroup -S tabbat && adduser -S tabbat -G tabbat && mkdir -p /app/data && chown tabbat:tabbat /app/data
COPY --from=build --chown=tabbat:tabbat /app/.next/standalone ./
COPY --from=build --chown=tabbat:tabbat /app/.next/static ./.next/static
COPY --from=build --chown=tabbat:tabbat /app/public ./public
COPY --from=build --chown=tabbat:tabbat /app/docs/evaluation.json /app/docs/evaluation-claims.json /app/docs/evaluation-final.json /app/docs/evaluation-report.md ./docs/
USER tabbat
EXPOSE 3000
# The data is in SQLite files here (state.db, keys.db and their -wal and -shm side files).
# SQLite is built into Node 22.13 and newer, so there is nothing native to build.
# An old state.json and keys.json in this folder are moved in once on first start, and kept.
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
