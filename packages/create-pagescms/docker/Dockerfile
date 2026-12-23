FROM node:22-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /app /data
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node . .
RUN npm run build
ENV NODE_ENV=production DATABASE_URL=file:/data/pagescms.db
EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && exec ./node_modules/.bin/pagescms start --host 0.0.0.0 --port 3000"]
