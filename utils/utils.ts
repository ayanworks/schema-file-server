import { ISSUER, JWT_TOKEN_SECRET } from "../config.ts"
import { create, decodeBase64, type Header, type Payload } from "./jwt.ts"

export const importSecretKey = (base64Secret: string): Promise<CryptoKey> =>
  crypto.subtle.importKey(
    "raw",
    decodeBase64(base64Secret),
    { name: "HMAC", hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )

// HS256 needs a key of at least 256 bits to be as strong as the hash itself.
const MIN_SECRET_BYTES = 32
if (decodeBase64(JWT_TOKEN_SECRET).length < MIN_SECRET_BYTES) {
  console.warn(
    `JWT_TOKEN_SECRET decodes to fewer than ${MIN_SECRET_BYTES} bytes. Use \`openssl rand -base64 32\`.`,
  )
}

export const secretKey = await importSecretKey(JWT_TOKEN_SECRET)

const header: Header = {
  alg: "HS256",
  typ: "JWT",
}

/**
 * Mints a bearer token. Without `ttlSeconds` the token never expires, which is
 * what the generated token always did; pass a ttl to get an `exp` claim.
 */
export const getAuthToken = async (
  key: CryptoKey = secretKey,
  ttlSeconds?: number,
) => {
  const payload: Payload = {
    iss: ISSUER,
    id: crypto.randomUUID(),
    ...(ttlSeconds ? { exp: Math.floor(Date.now() / 1000) + ttlSeconds } : {}),
  }

  const jwt = await create(header, payload, key)

  return {
    token: jwt,
    payload,
  }
}
