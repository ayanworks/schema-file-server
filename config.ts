// Bun loads `.env` automatically (without overriding variables that are
// already set), so no dotenv loader is needed.
export const APP_PORT = process.env.APP_PORT || 4000
export const JWT_TOKEN_SECRET =
  process.env.JWT_TOKEN_SECRET || "your_secret_key_here"
export const ISSUER = process.env.ISSUER || "your_issuer_here"
