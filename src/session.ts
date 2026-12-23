import { Schema } from "effect"
import { compose, match, target } from "./music.ts"
import { Options, Score } from "./protocol.ts"

export const Session = Schema.Struct({
  options: Options,
  score: Score, endless: Schema.Boolean, seed: Schema.Number,
  position: Schema.Number,
  attempts: Schema.Number,
  streak: Schema.Number,
  best: Schema.Number,
  held: Schema.Array(Schema.Struct({ id: Schema.String, note: Schema.Number })),
  status: Schema.Literals(["ready","running","paused","complete"]),
  elapsed: Schema.Number,
  feedback: Schema.String
})
export type Session = typeof Session.Type
export const fresh = (options: Options, score: typeof Score.Type, endless=false, seed=1): Session => ({
  options, score, endless, seed, position: 0, attempts: 0, streak: 0, best: 0, held: [],
  status: "ready", elapsed: 0, feedback: ""
})
export function expected(s: Session) {
  if(s.endless&&s.score.length)return target(s.score[0],s.options.scale)
  return s.position < s.score.length ? target(s.score[s.position],s.options.scale) : []
}
export function nameOf(m: number, scale: string) {
  const notes = /♭|^F /.test(scale) ? "C D♭ D E♭ E F G♭ G A♭ A B♭ B" : "C C♯ D D♯ E F F♯ G G♯ A A♯ B"
  return notes.split(" ")[m%12]+(Math.floor(m/12)-1)
}
export function play(s: Session, id: string, note: number, down: boolean): Session {
  if (!s.score.length || s.status==="paused" || s.status==="complete") return s
  const wanted = expected(s)
  const held = s.held.filter(k=>k.id!==id)
  const tap = id.startsWith("tap:")
  if (!down || (tap && held.length!==s.held.length)) {
    if(held.length===s.held.length)return s
    if(match(wanted,held.map(k=>k.note))!=="complete")return {...s, held, feedback:""}
    return advance(s,wanted)
  }
  const pressed = [...held,{id,note}]
  const result = match(wanted,pressed.map(k=>k.note))
  if (result==="extra") {
    const extra = pressed.find(k=>!wanted.includes(k.note))!
    return {...s, status:"running", streak:0, attempts:s.attempts+Number(!wanted.includes(note)),
      held:tap ? held : pressed,
      feedback:(tap ? "Try again · " : "Release ")+nameOf(extra.note,s.options.scale)}
  }
  if (result==="partial") return {...s,status:"running",held:pressed,feedback:""}
  return advance(s,wanted)
}
function advance(s:Session,wanted:readonly number[]):Session{
  const position = s.position+1
  // Keep eight beats visible without accumulating the played score. The
  // continuation is deterministic so Effect UI can replay input messages.
  let score=s.score, seed=s.seed
  if(s.endless){
    score=score.slice(1)
    if(score.length<8){
      const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
      score=[...score,...compose(s.options,random)]
    }
  }
  return {...s, score, seed, position, held:[], attempts:s.attempts+1, streak:s.streak+1,
    best:Math.max(s.best,s.streak+1),status:!s.endless&&position===s.score.length?"complete":"running",
    feedback:"Correct · "+wanted.map(m=>nameOf(m,s.options.scale)).join(" + ")}
}
