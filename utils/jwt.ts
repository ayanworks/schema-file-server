// Minimal HS256 JWT create/verify built on Web Crypto. It mirrors the behaviour
// (including the error messages) of the `djwt` + `oak_middleware_jwt` modules the
// Deno implementation used, so API clients see identical 401 responses.

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export type Payload = Record<string, unknown>
export type Header = { alg: string; [key: string]: unknown }

const BASE64URL = /^[A-Za-z0-9_-]*$/

const base64urlEncode = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64url")

const base64urlDecode = (input: string): Uint8Array<ArrayBuffer> => {
  if (!BASE64URL.test(input) || input.length % 4 === 1) {
    throw new Error("invalid base64url")
  }
  return Uint8Array.from(Buffer.from(input, "base64url"))
}

/** Strict standard-base64 decode (throws on invalid input, like atob). */
export const decodeBase64 = (input: string): Uint8Array<ArrayBuffer> => {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(input) || input.length % 4 === 1) {
    throw new Error("Invalid base64 string")
  }
  return Uint8Array.from(Buffer.from(input, "base64"))
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

function decode(jwt: string): [unknown, unknown, Uint8Array<ArrayBuffer>] {
  try {
    const parts = jwt.split(".").map(base64urlDecode)
    if (parts.length !== 3) throw new Error()
    return [
      JSON.parse(decoder.decode(parts[0])),
      JSON.parse(decoder.decode(parts[1])),
      parts[2],
    ]
  } catch {
    throw new Error("The serialization of the jwt is invalid.")
  }
}

const LEEWAY_SECONDS = 1

export async function verify(jwt: string, key: CryptoKey): Promise<Payload> {
  const [header, payload, signature] = decode(jwt)
  const alg = (header as { alg?: unknown } | null)?.alg
  if (typeof alg !== "string") {
    throw new Error(`The jwt's 'alg' header parameter value must be a string.`)
  }
  if (!isObject(payload)) {
    throw new Error(`The jwt claims set is not a JSON object.`)
  }
  const { exp, nbf } = payload
  if (
    (exp !== undefined && typeof exp !== "number") ||
    (nbf !== undefined && typeof nbf !== "number")
  ) {
    throw new Error(`The jwt has an invalid 'exp' or 'nbf' claim.`)
  }
  const now = Date.now() / 1000
  if (typeof exp === "number" && exp + LEEWAY_SECONDS < now) {
    throw new RangeError("The jwt is expired.")
  }
  if (typeof nbf === "number" && nbf - LEEWAY_SECONDS > now) {
    throw new RangeError("The jwt is used too early.")
  }

  if (alg === "none") throw new Error("The alg 'none' does not allow a key.")
  if (alg !== "HS256") {
    throw new Error(`The jwt's alg '${alg}' does not match the key's algorithm.`)
  }
  const signingInput = jwt.slice(0, jwt.lastIndexOf("."))
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    signature,
    encoder.encode(signingInput),
  )
  if (!valid) {
    throw new Error(
      "The jwt's signature does not match the verification signature.",
    )
  }
  return payload
}

export async function create(
  header: Header,
  payload: Payload,
  key: CryptoKey,
): Promise<string> {
  const signingInput = `${base64urlEncode(
    encoder.encode(JSON.stringify(header)),
  )}.${base64urlEncode(encoder.encode(JSON.stringify(payload)))}`
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(signingInput),
  )
  return `${signingInput}.${base64urlEncode(new Uint8Array(signature))}`
}
