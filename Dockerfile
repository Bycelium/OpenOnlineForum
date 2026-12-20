FROM node:25-bookworm-slim@sha256:81db02c4b671288a03915da9534dbd54f96d0e7c24d80ccc54f5b36b2e684370 AS node-base

FROM node-base AS pnpm
WORKDIR /app
RUN npm install --global pnpm@12.9.0
COPY package.json pnpm-lock.yaml ./

FROM pnpm AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
RUN mkdir /runtime && find client lexicons production server src -type f \
    \( -name '*.ts' -o -name '*.json' \) \
    ! -path client/forum_client.ts \
    ! -path 'src/adapters/persistence/in_memory/*' \
    ! -path 'src/use_cases/subscribe_to_forum_emails/*' \
    ! -path src/domain/delivery_email.ts \
    -exec cp --parents -t /runtime/ '{}' +

FROM pnpm AS production-dependencies
RUN pnpm install --prod --frozen-lockfile

FROM node-base
WORKDIR /app
ENV NODE_ENV=production
COPY --chown=node:node package.json ./
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /runtime/ ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? '3000') + '/api/healthz').then(response => { if (!response.ok) process.exitCode = 1 })"]
CMD ["node", "production/main.ts"]
