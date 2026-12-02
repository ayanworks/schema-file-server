import schemaController from "../controllers/schema.ts"
import { corsHeaders, textResponse } from "../http.ts"

type Handler = (request: Request) => Response | Promise<Response>
type Route = { pattern: RegExp; methods: Record<string, Handler> }

const getHandler: Handler = (request) =>
  request.method === "HEAD"
    ? new Response(null, {
        headers: {
          "content-type": "text/plain; charset=UTF-8",
          ...corsHeaders(),
        },
      })
    : textResponse(200, "Schema List", corsHeaders())

// Same matching rules as the oak router: case-insensitive, optional trailing slash.
const routes: Route[] = [
  { pattern: /^\/(?:\/(?=$))?$/i, methods: { GET: getHandler, HEAD: getHandler } },
  {
    pattern: /^\/schemas\/([^/#?]+?)(?:\/(?=$))?$/i,
    methods: {
      GET: schemaController.getSchemaById,
      HEAD: schemaController.getSchemaById,
    },
  },
  {
    pattern: /^\/schemas(?:\/(?=$))?$/i,
    methods: { POST: schemaController.createSchema },
  },
]

export async function route(request: Request, pathname: string): Promise<Response> {
  const matched = routes.filter((r) => r.pattern.test(pathname))
  for (const r of matched) {
    const handler = r.methods[request.method]
    if (handler) return handler(request)
  }
  if (matched.length > 0) {
    // oak `allowedMethods()`: 405 + Allow, then falls through to the 404 body.
    const allow = Object.keys(matched[0].methods)
      .sort((a, b) => (a === "HEAD" ? -1 : b === "HEAD" ? 1 : 0))
      .join(", ")
    return textResponse(405, "404 Not Found", { allow, ...corsHeaders() })
  }
  return textResponse(404, "404 Not Found", corsHeaders())
}
