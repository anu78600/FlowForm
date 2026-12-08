// Prints fresh random values for the application secrets in .env.local.
// Run on your own machine: npm run secrets:generate
// Nothing is written to disk or sent anywhere; copy the lines you need.
import { randomBytes } from "node:crypto"

const secret = (bytes) => randomBytes(bytes).toString("base64")

console.log(`RESPONDENT_SESSION_SECRET=${secret(48)}`)
console.log(`TOKEN_ENCRYPTION_KEY=${secret(32)}`)
console.log(`CRON_SECRET=${randomBytes(32).toString("hex")}`)
