FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/vendor ./web/vendor
RUN pnpm install --frozen-lockfile
COPY web ./web
RUN pnpm run build

FROM node:24-bookworm-slim AS app
WORKDIR /app
ENV NODE_ENV=production
ENV APP_HOST=0.0.0.0
COPY --from=build /app/dist ./dist
COPY server ./server
COPY scripts ./scripts
USER node
EXPOSE 3000
CMD ["node", "server/index.mjs"]
