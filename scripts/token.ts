// Prints a bearer token signed with JWT_TOKEN_SECRET (and nothing else), so it can be captured:
//   bun run token [ttlSeconds]
//   TOKEN=$(docker exec schema-file-server bun scripts/token.ts 3600)
import { getAuthToken } from "../utils/utils.ts"

const arg = process.argv[2]
const ttl = arg === undefined ? undefined : Number(arg)
if (ttl !== undefined && (!Number.isInteger(ttl) || ttl <= 0)) {
  console.error("usage: bun run token [ttlSeconds]  (a positive integer)")
  process.exit(2)
}

const { token } = await getAuthToken(undefined, ttl)
console.log(token)
