import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { resolve, sep } from "node:path"
import {
  HttpError,
  corsHeaders,
  jsonResponse,
  textResponse,
} from "../http.ts"

const SCHEMAS_DIR = resolve("schemas")

/** True when `filePath` resolves to a location inside the schemas directory. */
const isInsideSchemasDir = (filePath: string): boolean =>
  resolve(filePath).startsWith(SCHEMAS_DIR + sep)

const textStream = (text: string): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text))
      controller.close()
    },
  })

export default {
  createSchema: async (request: Request): Promise<Response> => {
    const raw = await request.text()
    if (raw === "") throw new Error("Empty request body")
    let data: { schemaId: string; schema: object }
    try {
      data = JSON.parse(raw)
    } catch {
      throw new HttpError(400, "Bad Request")
    }

    if (!data.schemaId || !data.schema) {
      return jsonResponse(
        400,
        { success: false, message: "Invalid schema data", data: null },
        corsHeaders(),
      )
    }

    const filePath = `schemas/${data?.schemaId}.json`

    // Behaviour change vs the Deno server: ids that would resolve outside the
    // schemas directory (e.g. "../x") are rejected instead of written.
    if (!isInsideSchemasDir(filePath)) {
      return jsonResponse(
        400,
        { success: false, message: "Invalid schema data", data: null },
        corsHeaders(),
      )
    }

    const alreadyExists = () => {
      console.log(
        `Schema already exists in the system with id: ${data?.schemaId}}`,
      )
      return jsonResponse(
        400,
        { success: false, message: "Schema already exists", data: null },
        corsHeaders(),
      )
    }

    if (existsSync(filePath)) return alreadyExists()

    console.log(`Creating schema with id: ${data?.schemaId} on system`)

    try {
      // "wx" fails if the file appeared since the check above (concurrent POST).
      await writeFile(filePath, JSON.stringify(data.schema, null, 2), {
        flag: "wx",
      })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        return alreadyExists()
      }
      throw error
    }

    return jsonResponse(
      200,
      { success: true, message: "Schema created successfully", data },
      corsHeaders(),
    )
  },

  getSchemaById: async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    // Throws URIError on malformed escapes -> 500, as before.
    const filepath = decodeURIComponent(url.pathname)
    const target = "." + filepath + ".json"

    let content: string
    try {
      if (!isInsideSchemasDir(target)) throw new Error("outside schemas dir")
      content = await readFile(target, "utf8")
    } catch {
      // The Deno server answered a missing schema with status 200 and a
      // "404 Not Found" body (no content-type). Kept for client compatibility.
      // A stream body (rather than bytes) keeps Bun from adding a content-type.
      return new Response(
        request.method === "HEAD" ? null : textStream("404 Not Found"),
        { status: 200, headers: corsHeaders() },
      )
    }

    return jsonResponse(200, JSON.parse(content), corsHeaders())
  },
}
