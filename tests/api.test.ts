// Behaviour-parity tests. Every expectation below was captured from the original
// Deno/oak server (same requests, same responses) before the migration.
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const SECRET = Buffer.from("parity-test-secret-0123456789abcdef").toString(
  "base64",
)
const originalCwd = process.cwd()
const workDir = mkdtempSync(join(tmpdir(), "schema-file-server-"))

let handle: (req: Request) => Promise<Response>
let token: string
let makeToken: (
  header: object,
  payload: Record<string, unknown>,
) => Promise<string>

const url = (path: string) => `http://localhost:4000${path}`
const auth = (t = token) => ({ authorization: `Bearer ${t}` })
const post = (body: string, headers: Record<string, string> = auth()) =>
  handle(new Request(url("/schemas"), { method: "POST", headers, body }))
const SAMPLE = { "@context": [{ "@version": 1.1 }] }

beforeAll(async () => {
  process.env.JWT_TOKEN_SECRET = SECRET
  process.env.ISSUER = "Credebl"
  mkdirSync(join(workDir, "schemas"))
  writeFileSync(join(workDir, "schemas", "sample.json"), JSON.stringify(SAMPLE))
  process.chdir(workDir) // the server resolves ./schemas relative to the CWD

  const { createHandler } = await import("../app.ts")
  const { secretKey, getAuthToken } = await import("../utils/utils.ts")
  const { create } = await import("../utils/jwt.ts")
  handle = createHandler(secretKey)
  token = (await getAuthToken()).token
  makeToken = (header, payload) => create(header as never, payload, secretKey)
})

afterAll(() => {
  process.chdir(originalCwd)
  rmSync(workDir, { recursive: true, force: true })
})

describe("GET /", () => {
  test("returns the schema list text", async () => {
    const res = await handle(new Request(url("/")))
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("text/plain; charset=UTF-8")
    expect(res.headers.get("access-control-allow-origin")).toBe("*")
    expect(await res.text()).toBe("Schema List")
  })
})

describe("GET /schemas/:id", () => {
  test("serves a stored schema as compact JSON without a token", async () => {
    const res = await handle(new Request(url("/schemas/sample")))
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe(
      "application/json; charset=UTF-8",
    )
    expect(res.headers.get("access-control-allow-origin")).toBe("*")
    expect(await res.text()).toBe('{"@context":[{"@version":1.1}]}')
  })

  test("accepts query strings and percent-encoded ids", async () => {
    expect((await handle(new Request(url("/schemas/sample?x=1")))).status).toBe(
      200,
    )
    const res = await handle(new Request(url("/schemas/s%61mple")))
    expect(await res.json()).toEqual(SAMPLE)
  })

  test("missing schema keeps the legacy 200 + '404 Not Found' body (no content-type)", async () => {
    for (const path of [
      "/schemas/nonexistent",
      "/schemas/sample/",
      "/schemas/..%2Fpackage",
    ]) {
      const res = await handle(new Request(url(path)))
      expect(res.status).toBe(200)
      expect(res.headers.get("content-type")).toBeNull()
      expect(res.headers.get("access-control-allow-origin")).toBe("*")
      expect(await res.text()).toBe("404 Not Found")
    }
  })

  test("malformed percent-encoding is a 500", async () => {
    const res = await handle(new Request(url("/schemas/%E0%A4%A")))
    expect(res.status).toBe(500)
    expect(await res.text()).toBe("Internal Server Error")
  })

  test("HEAD with a valid token returns headers and no body", async () => {
    const res = await handle(
      new Request(url("/schemas/sample"), { method: "HEAD", headers: auth() }),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe(
      "application/json; charset=UTF-8",
    )
    expect(await res.text()).toBe("")
  })
})

describe("POST /schemas", () => {
  test("creates a schema, echoes the payload and stores pretty-printed JSON", async () => {
    const body = { schemaId: "par1", schema: { x: 1, y: [1, 2] } }
    const res = await post(JSON.stringify(body))
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe(
      "application/json; charset=UTF-8",
    )
    expect(res.headers.get("access-control-allow-origin")).toBe("*")
    expect(await res.json()).toEqual({
      success: true,
      message: "Schema created successfully",
      data: body,
    })
    expect(readFileSync(join(workDir, "schemas", "par1.json"), "utf8")).toBe(
      JSON.stringify(body.schema, null, 2),
    )
    const fetched = await handle(new Request(url("/schemas/par1")))
    expect(await fetched.json()).toEqual(body.schema)
  })

  test("duplicate id -> 400 'Schema already exists'", async () => {
    const res = await post(
      JSON.stringify({ schemaId: "par1", schema: { x: 1 } }),
    )
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      success: false,
      message: "Schema already exists",
      data: null,
    })
  })

  test.each([
    ['{"schemaId":"p2"}'],
    ["{}"],
    ["[]"],
    ['{"schemaId":"p2","schema":null}'],
  ])("invalid payload %s -> 400 'Invalid schema data'", async (body) => {
    const res = await post(body)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      success: false,
      message: "Invalid schema data",
      data: null,
    })
  })

  test("content-type is ignored (text/plain and none still parse as JSON)", async () => {
    const t = { ...auth(), "content-type": "text/plain" }
    expect((await post('{"schemaId":"par3","schema":{}}', t)).status).toBe(200)
    expect((await post('{"schemaId":"par4","schema":{"a":1}}')).status).toBe(
      200,
    )
  })

  test("unparseable JSON -> 400 'Bad Request' text without CORS headers", async () => {
    const res = await post("not json")
    expect(res.status).toBe(400)
    expect(res.headers.get("content-type")).toBe("text/plain; charset=UTF-8")
    expect(res.headers.get("access-control-allow-origin")).toBeNull()
    expect(await res.text()).toBe("Bad Request")
  })

  test.each([[""], ["null"]])("empty or null body %p -> 500", async (body) => {
    const res = await post(body)
    expect(res.status).toBe(500)
    expect(await res.text()).toBe("Internal Server Error")
  })

  test("a missing sub-directory -> 404 'Not Found' (oak mapped ENOENT)", async () => {
    const res = await post('{"schemaId":"sub/dir","schema":{"a":1}}')
    expect(res.status).toBe(404)
    expect(await res.text()).toBe("Not Found")
  })

  test("DELIBERATE CHANGE: ids escaping the schemas directory are rejected, not written", async () => {
    const res = await post('{"schemaId":"../esc1","schema":{"a":1}}')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      success: false,
      message: "Invalid schema data",
      data: null,
    })
    expect(existsSync(join(workDir, "esc1.json"))).toBe(false)
  })

  test("DELIBERATE CHANGE: traversal reads are answered like a missing schema", async () => {
    writeFileSync(join(workDir, "secret.json"), '{"secret":true}')
    const res = await handle(new Request(url("/schemas/..%2Fsecret")))
    expect(await res.text()).toBe("404 Not Found")
  })
})

describe("authentication (non-GET requests)", () => {
  const body = '{"schemaId":"authx","schema":{"a":1}}'
  const cases: [string, Record<string, string>, string][] = [
    ["no Authorization header", {}, "Authentication failed"],
    ["non-Bearer scheme", { authorization: "Basic abc" }, "Authentication failed"],
    ["empty bearer token", { authorization: "Bearer " }, "Authentication failed"],
    [
      "malformed token",
      { authorization: "Bearer bad.token.here" },
      "The serialization of the jwt is invalid.",
    ],
    [
      "alg none",
      { authorization: "Bearer eyJhbGciOiJub25lIn0.eyJhIjoxfQ." },
      "The alg 'none' does not allow a key.",
    ],
    [
      "bad signature",
      {
        authorization:
          "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJDcmVkZWJsIn0.AAAA",
      },
      "The jwt's signature does not match the verification signature.",
    ],
  ]
  test.each(cases)("%s -> 401", async (_name, headers, message) => {
    const res = await post(body, headers)
    expect(res.status).toBe(401)
    expect(res.headers.get("content-type")).toBe("text/plain; charset=UTF-8")
    expect(res.headers.get("access-control-allow-origin")).toBeNull()
    expect(await res.text()).toBe(message)
  })

  test("HEAD, PUT, DELETE and POST to other paths are also guarded", async () => {
    for (const [method, path] of [
      ["HEAD", "/schemas/sample"],
      ["PUT", "/schemas"],
      ["DELETE", "/schemas/sample"],
      ["POST", "/"],
      ["POST", "/other"],
    ]) {
      expect((await handle(new Request(url(path), { method }))).status).toBe(
        401,
      )
    }
    expect(existsSync(join(workDir, "schemas", "authx.json"))).toBe(false)
  })

  test("expired and not-yet-valid tokens are rejected, valid claims accepted", async () => {
    const now = Math.floor(Date.now() / 1000)
    const header = { alg: "HS256", typ: "JWT" }
    const expired = await makeToken(header, { exp: now - 60 })
    const early = await makeToken(header, { nbf: now + 60 })
    const ok = await makeToken(header, { exp: now + 60 })
    expect(await (await post(body, auth(expired))).text()).toBe(
      "The jwt is expired.",
    )
    expect(await (await post(body, auth(early))).text()).toBe(
      "The jwt is used too early.",
    )
    expect((await post(body, auth(ok))).status).toBe(200)
  })

  test("a token with another HMAC alg is rejected", async () => {
    const hs512 = await makeToken({ alg: "HS512", typ: "JWT" }, { a: 1 })
    expect(await (await post(body, auth(hs512))).text()).toBe(
      "The jwt's alg 'HS512' does not match the key's algorithm.",
    )
  })
})

describe("routing, 404/405 and CORS", () => {
  test("unknown paths -> 404 text, GET /schemas -> 405", async () => {
    for (const path of ["/foo", "/schemas", "//schemas/sample"]) {
      const res = await handle(new Request(url(path)))
      expect(res.status).toBe(path === "/schemas" ? 405 : 404)
      expect(await res.text()).toBe("404 Not Found")
      expect(res.headers.get("access-control-allow-origin")).toBe("*")
    }
  })

  test("405 responses carry the Allow header", async () => {
    const put = await handle(
      new Request(url("/schemas"), { method: "PUT", headers: auth() }),
    )
    expect([put.status, put.headers.get("allow")]).toEqual([405, "POST"])
    const del = await handle(
      new Request(url("/schemas/par1"), { method: "DELETE", headers: auth() }),
    )
    expect([del.status, del.headers.get("allow")]).toEqual([405, "HEAD, GET"])
    const root = await handle(
      new Request(url("/"), { method: "POST", headers: auth() }),
    )
    expect([root.status, root.headers.get("allow")]).toEqual([405, "HEAD, GET"])
  })

  test("POST to an unknown path with a token -> 404", async () => {
    const res = await handle(
      new Request(url("/other"), { method: "POST", headers: auth() }),
    )
    expect(res.status).toBe(404)
  })

  test("preflight returns 204 without authentication and reflects requested headers", async () => {
    const res = await handle(
      new Request(url("/schemas"), {
        method: "OPTIONS",
        headers: {
          origin: "http://x.test",
          "access-control-request-method": "POST",
          "access-control-request-headers": "authorization,content-type",
        },
      }),
    )
    expect(res.status).toBe(204)
    expect(res.headers.get("access-control-allow-origin")).toBe("*")
    expect(res.headers.get("access-control-allow-methods")).toBe(
      "GET,HEAD,PUT,PATCH,POST,DELETE",
    )
    expect(res.headers.get("access-control-allow-headers")).toBe(
      "authorization,content-type",
    )
  })

  test("preflight without requested headers omits Allow-Headers", async () => {
    const res = await handle(
      new Request(url("/anything"), { method: "OPTIONS" }),
    )
    expect(res.status).toBe(204)
    expect(res.headers.get("access-control-allow-headers")).toBeNull()
  })
})

describe("auth token utility", () => {
  test("getAuthToken signs {iss, id} with HS256 using the configured secret", async () => {
    const { getAuthToken, secretKey } = await import("../utils/utils.ts")
    const { verify } = await import("../utils/jwt.ts")
    const { token: t, payload } = await getAuthToken()
    expect(payload.iss).toBe("Credebl")
    expect(await verify(t, secretKey)).toEqual(payload)
    expect(
      JSON.parse(Buffer.from(t.split(".")[0], "base64url").toString()),
    ).toEqual({ alg: "HS256", typ: "JWT" })
  })

  test("an invalid base64 secret is rejected like the Deno server did", async () => {
    const { importSecretKey } = await import("../utils/utils.ts")
    expect(() => importSecretKey("your_secret_key_here")).toThrow()
  })
})
