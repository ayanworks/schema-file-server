// Small response helpers that reproduce the headers the Deno/oak implementation sent.

const TEXT = "text/plain; charset=UTF-8"
const JSON_TYPE = "application/json; charset=UTF-8"

/** Error that is rendered as a plain-text response with no CORS headers (oak `ctx.throw`). */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export const corsHeaders = (): Record<string, string> => ({
  "access-control-allow-origin": "*",
})

export const textResponse = (
  status: number,
  body: string,
  headers: Record<string, string> = {},
): Response =>
  new Response(body, { status, headers: { "content-type": TEXT, ...headers } })

export const jsonResponse = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": JSON_TYPE, ...headers },
  })
