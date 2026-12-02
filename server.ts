import { APP_PORT, PRINT_AUTH_TOKEN } from "./config.ts"
import { createHandler } from "./app.ts"
import { getAuthToken, secretKey } from "./utils/utils.ts"

const server = Bun.serve({
  port: Number(APP_PORT),
  fetch: createHandler(secretKey),
})

console.log(`Listening on port: ${APP_PORT}...`)

// Opt-in only: a token in the logs is a credential in the logs.
if (PRINT_AUTH_TOKEN) {
  const { token, payload } = await getAuthToken()
  console.log("Auth Token:", token, payload)
}

// Graceful shutdown (docker stop sends SIGTERM)
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop()
    process.exit(0)
  })
}
