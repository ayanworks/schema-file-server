# Pinned by version and digest (multi-arch index digest of oven/bun:1.4.4-alpine).
FROM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a

ENV NODE_ENV=production

WORKDIR /app

# The server has no runtime dependencies, so no install step is needed.
COPY --chown=bun:bun config.ts server.ts app.ts http.ts ./
COPY --chown=bun:bun controllers ./controllers
COPY --chown=bun:bun routes ./routes
COPY --chown=bun:bun utils ./utils
COPY --chown=bun:bun schemas ./schemas

# Run as the unprivileged user shipped with the image
USER bun

EXPOSE 4000

# Exec form so SIGTERM from `docker stop` reaches the server for a graceful shutdown
CMD ["bun", "run", "server.ts"]
