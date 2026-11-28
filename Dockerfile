# syntax=docker/dockerfile:1.7
# Multi-stage single-container build (Frontend + API + SQLite)
FROM node:22-slim AS builder
WORKDIR /app

ARG NPM_REGISTRY=https://registry.npmjs.org
ENV NODE_OPTIONS="--dns-result-order=ipv4first"

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
  npm config set registry "${NPM_REGISTRY}" \
  && npm config set fetch-retries 5 \
  && npm config set fetch-retry-mintimeout 10000 \
  && npm config set fetch-retry-maxtimeout 60000 \
  && npm ci --no-audit --no-fund --prefer-offline

COPY tsconfig.json tsconfig.server.json vite.config.ts components.json index.html ./
COPY src ./src
COPY server ./server

RUN npm run build \
  && npm prune --omit=dev

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/phone-hub.db

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server

RUN mkdir -p /app/data

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist-server/index.js"]
