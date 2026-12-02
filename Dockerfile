# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.17.1 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build \
    && pnpm prepack \
    && node scripts/build-runtime-package.mjs
RUN mkdir -p /runtime \
    && cp dist/runtime/package.json dist/runtime/.npmrc /runtime/ \
    && cd /runtime \
    && pnpm install --lockfile-only --prod

FROM base AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
COPY --from=build /runtime/package.json /runtime/pnpm-lock.yaml /runtime/.npmrc ./
RUN pnpm install --prod --frozen-lockfile \
    && rm -rf "$PNPM_HOME/store"
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY docker/entrypoint.sh /usr/local/bin/pagescms-entrypoint
RUN chmod 755 /usr/local/bin/pagescms-entrypoint \
    && mkdir -p /data \
    && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]
ENTRYPOINT ["pagescms-entrypoint"]
