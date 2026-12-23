import { expect, test } from "bun:test"
import { compose, match, midi, nextKey, scales, target } from "../src/music.ts"
import { parseOptions, type Options } from "../src/protocol.ts"
import { expected, fresh, play } from "../src/session.ts"
import { notation } from "../src/notation.ts"

const options:Options={mode:"Chords",clef:"Grand",scale:"C major",count:8,level:"Beginner"}
const triad={bass:[-7],treble:[2,4]}
test("only simultaneous notes count, even across repeated beats",()=>{
  let state=fresh(options,[triad,triad])
  state=play(state,"bass",48,true)
  state=play(state,"bass",48,false)
  state=play(state,"e",64,true)
  state=play(state,"g",67,true)
  expect(state.position).toBe(0)
  expect(state.attempts).toBe(0)
  state=play(state,"wrong",61,true)
  expect(state.attempts).toBe(1)
  state=play(state,"wrong",61,false)
  state=play(state,"bass",48,true)
  expect(state.position).toBe(1)
  expect(state.held).toEqual([])
  state=play(state,"bass",48,true)
  expect(state.position).toBe(1)
  state=play(state,"e",64,true)
  state=play(state,"g",67,true)
  expect(state.attempts).toBe(3)
  expect(state.status).toBe("complete")
})
test("endless advances indefinitely with bounded memory",()=>{
  let state=fresh(options,compose(options),true)
  for(let i=0;i<2000;i++){
    const upcoming=state.score[1]
    for(const n of expected(state))state=play(state,"tap:"+n,n,true)
    expect(state.position).toBe(i+1)
    expect(state.score[0]).toEqual(upcoming)
    expect(state.score.length).toBeLessThanOrEqual(15)
  }
  expect(state.status).toBe("running")
  expect(state.streak).toBe(2000)
})
test("pitch, key changes and API validation",()=>{
  expect(midi(0,"C major")).toBe(60)
  expect(midi(3,"G major")).toBe(66)
  expect(midi(-1,"F major")).toBe(58)
  expect(match([60,64],[60,64,67])).toBe("extra")
  for(const key of Object.keys(scales))expect(nextKey(key)).not.toBe(key)
  const query=new URLSearchParams({...options,count:"8"})
  expect(parseOptions(query)).toEqual(options)
  query.set("count","9000")
  expect(()=>parseOptions(query)).toThrow()
})
test("all settings yield playable pitches and valid score coordinates",()=>{
  for(const clef of ["Treble","Bass","Grand"] as const)
    for(const level of ["Beginner","Intermediate","Advanced"] as const)
      for(const mode of ["Single notes","Intervals","Chords","Mixed"] as const)
        for(const scale of Object.keys(scales)){
          const settings={clef,level,mode,scale,count:64}
          const beats=compose(settings)
          for(const beat of beats){
            const notes=target(beat,scale)
            expect(notes.every(p=>p>=48&&p<=84)).toBe(true)
            expect(new Set(notes).size).toBe(notes.length)
            if(mode==="Chords")expect(notes.length).toBe(clef==="Grand"&&level==="Advanced"?4:3)
          }
          for(const width of [320,1024])expect(notation(settings,beats,0,[],false,width,300).svg).not.toContain("NaN")
        }
})
