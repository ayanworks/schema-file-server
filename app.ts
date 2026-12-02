import { route } from "./routes/schema.ts"
import { HttpError, corsHeaders, textResponse } from "./http.ts"
import { verify } from "./utils/jwt.ts"

// Mirrors the old oak `ignorePatterns`: the only ignore rules were for GET
// requests (and the regex among them matched every path containing an
// alphanumeric character), so every GET is public and any other method needs a JWT.
const isPublic = (method: string): boolean => method === "GET"

async function authenticate(request: Request, key: CryptoKey): Promise<void> {
  const authHeader = request.headers.get("authorization")
  if (authHeader === null || !authHeader.startsWith("Bearer ") || authHeader.length <= 7) {
    throw new HttpError(401, "Authentication failed")
  }
  try {
    await verify(authHeader.slice(7), key)
  } catch (error) {
    throw new HttpError(401, (error as Error).message)
  }
}

export function createHandler(key: CryptoKey) {
  return async function handle(request: Request): Promise<Response> {
    try {
      // CORS (origin "*"): preflight is answered immediately.
      if (request.method === "OPTIONS") {
        const headers: Record<string, string> = {
          ...corsHeaders(),
          "access-control-allow-methods": "GET,HEAD,PUT,PATCH,POST,DELETE",
        }
        const requested = request.headers.get("access-control-request-headers")
        if (requested) headers["access-control-allow-headers"] = requested
        return new Response(null, { status: 204, headers })
      }

      if (!isPublic(request.method)) await authenticate(request, key)

      const { pathname } = new URL(request.url)
      const response = await route(request, pathname)
      // Responses to HEAD never carry a body.
      return request.method === "HEAD"
        ? new Response(null, { status: response.status, headers: response.headers })
        : response
    } catch (error) {
      if (error instanceof HttpError) {
        return textResponse(error.status, error.message)
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        // oak mapped Deno's NotFound error to a 404.
        return textResponse(404, "Not Found")
      }
      console.error(error)
      return textResponse(500, "Internal Server Error")
    }
  }
}
