import { APP_PORT } from "./config.ts"
import { createHandler } from "./app.ts"
import { getAuthToken, secretKey } from "./utils/utils.ts"

const server = Bun.serve({
  port: Number(APP_PORT),
  fetch: createHandler(secretKey),
})

console.log(`Listening on port: ${APP_PORT}...`)

// Get auth token
const { token, payload } = await getAuthToken()
console.log("Auth Token:", token, payload)

// Graceful shutdown (docker stop sends SIGTERM)
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop()
    process.exit(0)
  })
}
