// Bun loads `.env` automatically (without overriding variables that are
// already set), so no dotenv loader is needed.
import { readJwtSecret } from "./utils/secret.ts"

export const APP_PORT = process.env.APP_PORT || 4000
export const JWT_TOKEN_SECRET = readJwtSecret(process.env)
export const ISSUER = process.env.ISSUER || "your_issuer_here"
// Printing a working bearer token on every start leaks it into container logs,
// so it is opt-in. Prefer `bun run token`.
export const PRINT_AUTH_TOKEN = process.env.PRINT_AUTH_TOKEN === "true"
