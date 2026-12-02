# schema-file-server
A file server which can be used to host schemas. Schemas can be used in issuance of w3c credentials

Built on [Bun](https://bun.sh) (1.4.4 or newer). The server has no runtime dependencies.

## API

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/` | none | Returns `Schema List` |
| `GET` | `/schemas/:id` | none | Returns the stored schema JSON (`schemas/<id>.json`) |
| `POST` | `/schemas` | `Authorization: Bearer <jwt>` | Body `{ "schemaId": "<id>", "schema": { ... } }` stores the schema |

On start-up the server prints a ready-to-use token (`Auth Token: <jwt> {...}`). Use it as `SCHEMA_FILE_SERVER_TOKEN` in the platform. Tokens are HS256 JWTs signed with `JWT_TOKEN_SECRET`.

## Configuration

Copy `.env.demo` to `.env` (Bun loads it automatically):

| Variable | Description |
| -------- | ----------- |
| `APP_PORT` | Port to listen on (default `4000`) |
| `JWT_TOKEN_SECRET` | **Base64-encoded** HMAC secret used to sign and verify tokens (required) |
| `ISSUER` | `iss` claim of the generated token |

Generate a secret with `openssl rand -base64 32`.

## Run

```bash
bun install
bun run start        # or: bun run dev  (restarts on change)
```

## Test

```bash
bun test             # behaviour-parity tests
bun run typecheck
```

## Docker

```bash
docker build -t schema-file-server .
docker run -d --env-file .env -p 4000:4000 -v "$PWD/schemas:/app/schemas" --name schema-file-server schema-file-server
```

The container runs as the unprivileged `bun` user (uid 1000); the mounted `schemas` directory must be writable by it.

## Migrating from the Deno version

The HTTP API (routes, status codes, bodies, headers) is unchanged. Differences:

* The runtime is Bun; the container no longer needs Deno permission flags.
* `schemaId` values that would resolve outside the `schemas/` directory (for example `../x`) are rejected with `400 Invalid schema data` and are not served by `GET`.
* The container user is `bun` (uid 1000) instead of `deno` (uid 1993).
