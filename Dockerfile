# Pinned by version and digest (multi-arch index digest of oven/bun:1.4.4-alpine).
FROM oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a

ENV NODE_ENV=production

# Unprivileged user with uid/gid 1993, the same ids the previous Deno image ran
# as, so existing mounted `schemas` volumes stay writable after the upgrade.
RUN addgroup -g 1993 -S app && adduser -u 1993 -S -G app -h /app app

WORKDIR /app

# The server has no runtime dependencies, so no install step is needed.
COPY --chown=app:app config.ts server.ts app.ts http.ts ./
COPY --chown=app:app controllers ./controllers
COPY --chown=app:app routes ./routes
COPY --chown=app:app utils ./utils
COPY --chown=app:app schemas ./schemas
COPY --chown=app:app scripts ./scripts

USER app

EXPOSE 4000

# Exec form so SIGTERM from `docker stop` reaches the server for a graceful shutdown
CMD ["bun", "run", "server.ts"]
