# schema-file-server

A small, dependency-free file server that hosts JSON / JSON-LD credential schemas for
[CREDEBL](https://credebl.id), part of Linux Foundation Decentralized Trust (LFDT).

Ledger-agnostic W3C credentials (JSON-LD) reference their schema by URL. This server gives
a CREDEBL deployment a place to publish those schemas: the platform stores a schema with an
authenticated `POST` and any verifier, wallet or agent can resolve it with a public `GET`.

## Features

- **Publish schemas** – store a JSON schema under an id of your choice (the platform uses UUIDs).
- **Public, cacheable resolution** – `GET /schemas/:id` needs no credentials, so any party can resolve the schema URL embedded in a credential.
- **Write protection** – schemas can only be created with an HS256 JWT signed with your `JWT_TOKEN_SECRET`; existing schemas are never overwritten.
- **Token on demand** – `bun run token` prints a ready-to-use token for `SCHEMA_FILE_SERVER_TOKEN`; nothing secret is written to the logs unless you opt in.
- **CORS enabled** – any origin may read schemas from a browser.
- **Plain files on disk** – each schema is stored as `schemas/<id>.json`; mount a volume to persist and back them up.
- **Tiny footprint** – built on [Bun](https://bun.sh), no runtime dependencies, runs as an unprivileged user in a ~170 MB container image.

## API

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/` | none | Returns `Schema List` (liveness probe) |
| `GET` | `/schemas/:id` | none | Returns the stored schema JSON |
| `POST` | `/schemas` | `Authorization: Bearer <jwt>` | Stores `{ "schemaId": "<id>", "schema": { ... } }` |

Responses to `POST /schemas`:

| Status | Body |
| ------ | ---- |
| `200` | `{ "success": true, "message": "Schema created successfully", "data": { "schemaId", "schema" } }` |
| `400` | `{ "success": false, "message": "Invalid schema data" \| "Schema already exists", "data": null }` |
| `401` | plain text reason (missing, malformed, expired or wrongly signed token) |

Note: `GET /schemas/:id` answers an unknown id with status `200` and the body `404 Not Found`; this is kept for compatibility with existing clients.

```bash
curl -X POST http://localhost:4000/schemas \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"schemaId":"my-schema","schema":{"@context":["https://www.w3.org/ns/credentials/v2"]}}'

curl http://localhost:4000/schemas/my-schema
```

## Configuration

Copy `.env.demo` to `.env` (Bun loads it automatically):

| Variable | Description |
| -------- | ----------- |
| `APP_PORT` | Port to listen on (default `4000`) |
| `JWT_TOKEN_SECRET` | **Base64-encoded** HMAC secret used to sign and verify tokens. **Required, no default**: the server refuses to start if it is missing or still a placeholder, and warns if it decodes to fewer than 32 bytes |
| `ISSUER` | `iss` claim of the generated token |
| `PRINT_AUTH_TOKEN` | Set to `true` to print a token at start-up. Off by default, because a token in the logs is a credential in the logs |

Generate a secret with `openssl rand -base64 32`.

## Use with the CREDEBL platform

```env
SCHEMA_FILE_SERVER_URL='http://localhost:4000/schemas/'   # note the trailing slash
SCHEMA_FILE_SERVER_TOKEN=<output of `bun run token`>
```

The platform `docker-compose.yml` already includes a `schema-file-server` service.

## Run locally

```bash
bun install
bun run start        # or: bun run dev  (restarts on change)
```

## Docker

```bash
docker build -t schema-file-server .
docker run -d --env-file .env -p 4000:4000 -v "$PWD/schemas:/app/schemas" --name schema-file-server schema-file-server
docker exec schema-file-server bun scripts/token.ts          # prints a token (never expires)
docker exec schema-file-server bun scripts/token.ts 3600     # ...or one that expires in an hour
```

The container runs as uid/gid `1993`; the mounted `schemas` directory must be writable by it.

### Releases

Pushing a `v*` tag runs the Release workflow: it tests, builds `linux/amd64` and `linux/arm64` images on native runners and publishes a multi-arch image to `ghcr.io/<namespace>/schema-file-server:<tag>`. Stable tags (`v1.2.3`) also move `latest`; pre-release tags (`v1.2.3-rc.1`) do not. The namespace is the repository owner, or the `GHCR_NAMESPACE` repository variable when set. Pushing to a namespace this repository does not own needs a `write:packages` token in the `GHCR_TOKEN` secret.

## Development

```bash
bun test             # API behaviour tests
bun run typecheck
```

## Migrating from the Deno version

The HTTP API (routes, status codes, bodies, headers) is unchanged. Differences:

- The runtime is Bun; there are no Deno permission flags.
- `schemaId` values that would resolve outside the `schemas/` directory (for example `../x`) are rejected with `400 Invalid schema data` and are not served by `GET`.
- The image still runs as uid/gid `1993`, so existing volumes keep working.

## Contributing

Contributions are welcome. Please sign off your commits ([DCO](https://developercertificate.org/)): `git commit -s`.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
