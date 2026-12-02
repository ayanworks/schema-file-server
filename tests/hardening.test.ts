// Secret handling and token exposure. The server is run as a child process so
// start-up behaviour (refusing to boot, what reaches stdout) is tested as shipped.
import { describe, expect, test } from "bun:test"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const SECRET = Buffer.from("hardening-test-secret-0123456789abcdef").toString("base64")

const run = async (args: string[], env: Record<string, string>, ms = 1500) => {
  const proc = Bun.spawn(["bun", ...args], {
    cwd: root,
    // A clean env: nothing from the developer's shell or `.env` leaks in.
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", APP_PORT: "0", ...env },
    stdout: "pipe",
    stderr: "pipe",
  })
  // Servers never exit on their own: stop them once start-up output is in.
  const timer = setTimeout(() => proc.kill(), ms)
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  const code = await proc.exited
  clearTimeout(timer)
  return { out, err, code }
}

describe("readJwtSecret", () => {
  const load = async () => (await import("../utils/secret.ts")).readJwtSecret

  test("returns a real secret, trimmed", async () => {
    expect((await load())({ JWT_TOKEN_SECRET: ` ${SECRET} ` })).toBe(SECRET)
  })

  test("throws when unset or blank - there is no built-in default", async () => {
    const read = await load()
    expect(() => read({})).toThrow("not set")
    expect(() => read({ JWT_TOKEN_SECRET: "" })).toThrow("not set")
    expect(() => read({ JWT_TOKEN_SECRET: "   " })).toThrow("not set")
  })

  test("throws for the placeholders that ship in examples", async () => {
    const read = await load()
    for (const v of ["your_secret_key_here", "your-secret-here", "CHANGEME", "secret"]) {
      expect(() => read({ JWT_TOKEN_SECRET: v })).toThrow("placeholder")
    }
  })
})

describe("server start-up", () => {
  test("refuses to start without a secret", async () => {
    const { err, code } = await run(["run", "server.ts"], {})
    expect(code).not.toBe(0)
    expect(err).toContain("JWT_TOKEN_SECRET is not set")
  })

  test("refuses to start with a placeholder secret", async () => {
    const { err, code } = await run(["run", "server.ts"], {
      JWT_TOKEN_SECRET: "your_secret_key_here",
    })
    expect(code).not.toBe(0)
    expect(err).toContain("placeholder")
  })

  test("does not print a bearer token by default", async () => {
    const { out, err } = await run(["run", "server.ts"], { JWT_TOKEN_SECRET: SECRET })
    expect(out).toContain("Listening")
    expect(out + err).not.toMatch(/Auth Token|eyJ[\w-]+\.[\w-]+\./)
  })

  test("prints one only when PRINT_AUTH_TOKEN=true", async () => {
    const { out } = await run(["run", "server.ts"], {
      JWT_TOKEN_SECRET: SECRET,
      PRINT_AUTH_TOKEN: "true",
    })
    expect(out).toContain("Auth Token:")
  })

  test("warns about a short secret but still starts", async () => {
    const short = Buffer.from("too-short").toString("base64")
    const { out, err } = await run(["run", "server.ts"], { JWT_TOKEN_SECRET: short })
    expect(err).toContain("fewer than 32 bytes")
    expect(out).toContain("Listening")
  })
})

describe("bun run token", () => {
  const SECRET_KEY = SECRET
  test("prints only the token, and it verifies", async () => {
    const { out, code } = await run(["scripts/token.ts"], { JWT_TOKEN_SECRET: SECRET_KEY })
    expect(code).toBe(0)
    const token = out.trim()
    expect(token.split(".")).toHaveLength(3)
    // jwt.ts is side-effect free; build the key locally rather than loading config via utils.ts.
    const { verify, decodeBase64 } = await import("../utils/jwt.ts")
    const key = await crypto.subtle.importKey(
      "raw",
      decodeBase64(SECRET_KEY),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    )
    const payload = await verify(token, key)
    expect(payload.exp).toBeUndefined()
  })

  test("a ttl argument adds an exp claim", async () => {
    const { out } = await run(["scripts/token.ts", "3600"], { JWT_TOKEN_SECRET: SECRET_KEY })
    const claims = JSON.parse(Buffer.from(out.trim().split(".")[1], "base64url").toString())
    expect(claims.exp).toBeGreaterThan(Date.now() / 1000 + 3500)
    expect(claims.exp).toBeLessThanOrEqual(Date.now() / 1000 + 3600)
  })

  test("rejects a bad ttl", async () => {
    const { code, err } = await run(["scripts/token.ts", "abc"], { JWT_TOKEN_SECRET: SECRET_KEY })
    expect(code).toBe(2)
    expect(err).toContain("usage")
  })
})
