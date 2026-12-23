import { Schema } from "effect"
import { Score } from "../src/protocol.ts"

const base = new URL(process.argv[2])
const read = (path:string) => fetch(new URL(path,base), {signal:AbortSignal.timeout(5000)})
async function check(){
  const page = await read("/")
  const html = await page.text()
  if(!page.ok || !html.includes("Legato"))throw new Error("Missing Legato home page")
  const asset = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  if(!asset)throw new Error("Missing Vite entry point")
  const script = await read(asset)
  if(!script.ok || !script.headers.get("content-type")?.includes("javascript"))throw new Error("Missing script")
  const response = await read("/api/exercise?clef=Grand&level=Beginner&mode=Chords&scale=C+major&count=8")
  if(!response.ok)throw new Error("Exercise request failed with "+response.status)
  const score = Schema.decodeUnknownSync(Score)(await response.json())
  if(score.length!==8 || score.some(beat=>beat.bass.length!==1 || beat.treble.length!==2))
    throw new Error("Invalid grand staff chord exercise")
  const invalid = await read("/api/exercise?count=999")
  if(invalid.status!==400)throw new Error("Invalid request should return 400")
}
for(let i=0; ; i++){
  try {
    await check()
    console.log("Legato assets and exercise endpoint verified at",base.origin)
    break
  } catch (error) {
    if(i>=29)throw error
    if(i%5===0)console.log("Waiting for Worker",String(error).slice(0,180))
    await Bun.sleep(2000)
  }
}
