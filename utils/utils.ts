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

export const secretKey = await importSecretKey(JWT_TOKEN_SECRET)

const header: Header = {
  alg: "HS256",
  typ: "JWT",
}

export const getAuthToken = async (key: CryptoKey = secretKey) => {
  const payload: Payload = {
    iss: ISSUER,
    id: crypto.randomUUID(),
  }

  const jwt = await create(header, payload, key)

  return {
    token: jwt,
    payload,
  }
}
