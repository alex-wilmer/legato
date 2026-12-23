import { Schema } from "effect"

export const Options = Schema.Struct({
  clef: Schema.Literals(["Treble","Bass","Grand"]),
  mode: Schema.Literals(["Single notes","Intervals","Chords","Mixed"]),
  level: Schema.Literals(["Beginner","Intermediate","Advanced"]),
  scale: Schema.Literals(["C major","G major","D major","A major","F major","B♭ major","E♭ major"]),
  count: Schema.Literals([8,16,32,64])
})
export type Options = typeof Options.Type
export const Score = Schema.Array(Schema.Struct({
  treble: Schema.Array(Schema.Number),
  bass: Schema.Array(Schema.Number)
}))
export function parseOptions(query: URLSearchParams) {
  return Schema.decodeUnknownSync(Options)({...Object.fromEntries(query), count: Number(query.get("count"))})
}
