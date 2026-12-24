FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production APP_HOST=0.0.0.0
ARG V4_BUILD
ARG ANGULAR_VARIANT
LABEL org.opencontainers.image.revision=${V4_BUILD}
ENV V4_BUILD=${V4_BUILD} ANGULAR_VARIANT=${ANGULAR_VARIANT}
COPY --chown=node:node browser/ ./browser/
COPY --chown=node:node build-provenance.json server.mjs ./
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
