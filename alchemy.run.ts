import * as Alchemy from "alchemy"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"
import Legato from "./src/worker.ts"

export default Alchemy.Stack("Legato", {
  providers: Cloudflare.providers(),
  state: process.env.LEGATO_LOCAL === "1" ? Alchemy.localState() : Cloudflare.state({ workerName: "legato-state" })
}, Effect.gen(function* () {
  const web = yield* Legato
  return { url: web.url }
}))
