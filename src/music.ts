export type Settings = {
  clef: "Treble" | "Bass" | "Grand"
  mode: "Single notes" | "Intervals" | "Chords" | "Mixed"
  level: "Beginner" | "Intermediate" | "Advanced"
  scale: string
  count: number
}
export type Beat = { treble: readonly number[], bass: readonly number[] }
export const scales: Record<string, number> = {'C major':0,'G major':1,'D major':2,'A major':3,'F major':-1,'B♭ major':-2,'E♭ major':-3}
export const levels = ['Beginner','Intermediate','Advanced']
export const whiteSteps = [0,2,4,5,7,9,11]
export const modes = ['Single notes','Intervals','Chords','Mixed']

// Diatonic staff positions, with middle C = 0. Apply key signatures only at the MIDI boundary.
export function midi(step: number, scale: string) {
  const degree = (step + 14) % 7
  const key = scales[scale]
  const changed = (key < 0 ? 'BEA' : 'FCG').slice(0,Math.abs(key))
  return 60 + 12*Math.floor(step/7) + whiteSteps[degree] +
    (changed.includes('CDEFGAB'[degree]) ? Math.sign(key) : 0)
}
export function target(beat: Beat, scale: string) {
  return [...beat.bass,...beat.treble].map(step => midi(step,scale))
}
export function match(expected: readonly number[], pressed: readonly number[]) {
  if (pressed.some(n => !expected.includes(n))) return 'extra'
  return expected.every(n => pressed.includes(n)) ? 'complete' : 'partial'
}
export function compose(settings: Settings, random: () => number = Math.random) {
  const {clef,mode,scale,count} = settings
  const difficulty = levels.indexOf(settings.level)
  const grand = clef === 'Grand'
  const pick = (values: readonly number[]) => values[Math.floor(random()*values.length)]
  const tonic = ((scales[scale]*4)%7+7)%7
  const roots = (difficulty ? [0,1,2,3,4,5,6] : [0,3,4,5]).map(n => (tonic+n)%7)
  const result: Beat[] = []
  let previous = -99
  for (let i=0; i<count; i++) {
    const kind = mode==='Mixed' ? ['Single notes','Intervals','Chords','Intervals'][i%4] : mode
    const lower = clef==='Bass' || (grand && kind==='Single notes' && i%2===1)
    let notes: number[] = []
    let bass: number[] = []
    if (kind==='Single notes') {
      const [low,high] = lower ? [[-7,0],[-7,grand?-1:2],[-7,grand?-1:4]][difficulty]
        : [[0,7],[grand?0:-2,10],[grand?0:-4,12]][difficulty]
      const options = Array.from({length:high-low+1},(_,j)=>low+j).filter(n=>n!==previous)
      const near = options.filter(n=>Math.abs(n-previous)<=[3,6,20][difficulty])
      notes = [pick(near.length ? near : options)]
    } else if (kind==='Intervals') {
      const spans = difficulty===0 ? [2,4] : difficulty===1 ? [2,3,4,5] : [2,3,4,5,7]
      if (grand) {
        const span = pick(difficulty ? [4,5,7,9,11] : [4,7,9])
        bass = [pick([-7,-6,-5,-4,-3,-2,-1].filter(n=>n+span>=0 && n!==previous))]
        notes = [bass[0]+span]
      } else {
        const span = pick(spans)
        const floor = lower ? -7 : 0
        const max = floor + 7 + difficulty*2 - span
        const options = Array.from({length:max-floor+1},(_,j)=>floor+j).filter(n=>n!==previous)
        notes = [pick(options)]
        notes.push(notes[0]+span)
      }
    } else {
      const root = pick(roots.filter(r => r-(grand||lower?7:0)!==previous))
      if (grand) {
        bass = [root-7]
        const third = root>=5 ? root-5 : root+2
        notes = difficulty===2 ? [root,root+2,root+4] : [third,third+2]
        // Invert the right-hand third into a sixth.
        if (difficulty===1 && i%2) notes = [third+2,third+7]
      } else {
        const base = root - (lower?7:0)
        notes = [base,base+2,base+4]
        for(let j=0,n=pick(difficulty===0?[0]:difficulty===1?[0,1]:[0,1,2]);j<n;j++){
          const high = notes[0]+7
          if(high>(lower?4:12))break
          notes = [notes[1],notes[2],high]
        }
      }
    }
    if(lower){bass=notes;notes=[]}
    previous = bass[0] ?? notes[0]
    result.push({treble:notes,bass})
  }
  return result
}

export function nextKey(current: string, random: () => number = Math.random) {
  const keys = Object.keys(scales).filter(k=>k!==current)
  return keys[Math.floor(random()*keys.length)]
}
