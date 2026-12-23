import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"
import * as Request from "effect/http/HttpServerRequest"
import * as Response from "effect/http/HttpServerResponse"
import { compose } from "./music.ts"
import { parseOptions } from "./protocol.ts"

export const exercise = (url: URL) => Effect.try(() => parseOptions(url.searchParams)).pipe(
  Effect.match({
    onFailure: () => Response.text("Invalid exercise settings", { status: 400 }),
    onSuccess: settings => Response.text(JSON.stringify(compose(settings)), {
      headers: { "content-type": "application/json", "cache-control": "no-store" }
    })
  })
)

export default Cloudflare.Worker("Practice", {
  main: import.meta.url,
  name: "legato-practice",
  assets: {directory: "./build", runWorkerFirst: ["/api/*"]}
}, Effect.gen(function* () {
  return {
    fetch: Effect.gen(function* () {
      const request = yield* Request.HttpServerRequest
      const url = new URL(request.url, "https://legato.local")
      if (url.pathname !== "/api/exercise") return Response.text("Not found", {status: 404})
      if (request.method !== "GET") return Response.text("Use GET", {status: 405})
      return yield* exercise(url)
    })
  }
}))
