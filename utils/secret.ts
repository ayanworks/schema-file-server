// Pure helper (no side effects) so it can be unit-tested without loading the config.

// Values that ship in examples and docs. A deployment that still uses one of
// them signs tokens with a key anyone can read, so they are refused at start-up.
const PLACEHOLDER_SECRETS = new Set([
  "your_secret_key_here",
  "your-secret-here",
  "changeme",
  "secret",
])

/**
 * Returns the configured JWT secret or throws. There is deliberately no
 * default: a built-in fallback secret would let anyone mint valid tokens for
 * any deployment that forgot to set one.
 */
export function readJwtSecret(
  env: Record<string, string | undefined>,
): string {
  const secret = env.JWT_TOKEN_SECRET?.trim()
  if (!secret) {
    throw new Error(
      "JWT_TOKEN_SECRET is not set. Set it to a base64-encoded secret, e.g. `openssl rand -base64 32`.",
    )
  }
  if (PLACEHOLDER_SECRETS.has(secret.toLowerCase())) {
    throw new Error(
      "JWT_TOKEN_SECRET is still a placeholder value. Generate a real one with `openssl rand -base64 32`.",
    )
  }
  return secret
}
