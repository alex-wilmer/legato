import { Effect, Queue, Schema, Stream } from "effect"
import { Component, Mount } from "effect/ui"
import { whiteSteps } from "./music.ts"
import { notation } from "./notation.ts"
import { expected, nameOf, Session } from "./session.ts"

export const Input = Schema.Union([
  Schema.Struct({kind:Schema.Literal("key"),id:Schema.String,note:Schema.Number,down:Schema.Boolean,velocity:Schema.Number}),
  Schema.Struct({kind:Schema.Literal("status"),text:Schema.String}),
  Schema.Struct({kind:Schema.Literal("control"),action:Schema.String})
])
export type Input = typeof Input.Type
const codes = "KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon Quote".split(" ")
let audio: AudioContext | undefined
let access: MIDIAccess | undefined
let refresh = () => {}
export function connect() {
  return Effect.tryPromise(async () => {
    if (!navigator.requestMIDIAccess) throw new Error("MIDI unavailable")
    access ??= await navigator.requestMIDIAccess({sysex:false})
    refresh()
  })
}
export const inputs = Stream.callback<Input>(queue => Effect.gen(function*(){
  const send = (event:Input) => { Queue.offerUnsafe(queue,event) }
  const events = new AbortController()
  const signal = events.signal
  const unlock = () => {
    audio ??= new AudioContext()
    if (audio.state==="suspended") void audio.resume()
  }
  const emit = (id:string,note:number,down:boolean,velocity=90) =>
    send({kind:"key",id,note,down,velocity})
  const control = (action:string) => send({kind:"control",action})
  let device: MIDIInput | undefined
  function sync(){
    if(!access)return
    access.onstatechange = sync
    const ports = Array.from(access.inputs.values()).filter(p=>p.state==="connected")
    const selected = ports.find(p=>p.id===device?.id) ?? ports[0]
    if(selected!==device){
      if(device){device.onmidimessage=null;control("pause")}
      device=selected
    }
    if(device)device.onmidimessage = event=>{
      if(!event.data)return
      const [status,note,velocity]=event.data
      const kind=status & 240
      if(kind===144||kind===128)emit("midi:"+(status&15)+":"+note,note,kind===144&&velocity>0,velocity)
      if(kind===176 && (note===120||note===123))control("pause")
    }
    send({kind:"status",text:device?.name|| (device?"MIDI connected":"Waiting for MIDI")})
  }
  refresh=sync
  sync()
  window.addEventListener("blur",()=>control("pause"),{signal})
  window.addEventListener("pointerdown",unlock,{signal})
  window.addEventListener("click",event=>{
    const key=event.target instanceof Element ? event.target.closest<HTMLButtonElement>("[data-note]") : null
    if(key)emit("tap:"+key.dataset.note,Number(key.dataset.note),true)
  },{signal})
  window.addEventListener("keydown",e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
    unlock()
    const index=codes.indexOf(e.code)
    if(index>=0)emit("kbd:"+e.code,index,true)
    else if(e.code==="KeyZ")control("lower")
    else if(e.code==="KeyX")control("higher")
    else if(e.code==="Space" && !(e.target instanceof HTMLButtonElement)){e.preventDefault();control("play")}
  },{signal})
  window.addEventListener("keyup",e=>{
    if(codes.includes(e.code))emit("kbd:"+e.code,0,false)
  },{signal})
  yield* Effect.addFinalizer(()=>Effect.sync(()=>{
    events.abort()
    if(access)access.onstatechange=null
    if(device)device.onmidimessage=null
    refresh=()=>{}
    void audio?.close()
    audio=undefined
  }))
}))

export function sound(note:number,velocity:number) {
  if(!audio)return
  const ctx=audio, time=ctx.currentTime, click=note<0
  const base=click ? 1150 : 440*2**((note-69)/12)
  for(const [index,amount] of (click?[.12]:[.16,.065,.03,.014]).entries()){
    const oscillator=ctx.createOscillator(), envelope=ctx.createGain()
    oscillator.frequency.value=base*(1+index)
    oscillator.connect(envelope).connect(ctx.destination)
    const end=time+(click ? .06 : 1.7/(1+index))
    envelope.gain.setValueAtTime(0,time)
    envelope.gain.linearRampToValueAtTime(amount*velocity/127,time+.005)
    envelope.gain.exponentialRampToValueAtTime(.0001,end)
    oscillator.start(time)
    oscillator.stop(end+.01)
  }
}

// The mount owns only the SVG and piano keys. All state enters through its argument stream.
export const Draw = Mount.make("Instrument",{
  args:{session:Session, hint:Schema.Boolean, labels:Schema.Boolean}
},(node:HTMLDivElement,initial,changes)=>Effect.gen(function*(){
  node.innerHTML='<div id="score"><svg id="music" role="img"></svg><div id="notice" role="status"></div></div><div class="frame"><div id="scroll"><div id="keys"></div></div></div>'
  const box=node.querySelector<HTMLElement>("#score")!
  const svg=node.querySelector<SVGSVGElement>("svg")!
  const feedback=node.querySelector<HTMLElement>("#notice")!
  const keyboard=node.querySelector<HTMLElement>("#keys")!
  const keys=new Map<number,HTMLButtonElement>()
  let whites=0
  for(let m=48;m<=84;m++){
    const key=document.createElement("button")
    const white=whiteSteps.includes(m%12)
    key.className=white?"key white":"key black"
    if(white)whites++
    else key.style.left=(whites*100/22)+"%"
    if(m===60)key.classList.add("middle")
    key.dataset.note=String(m)
    if(white)key.innerHTML="<span>"+nameOf(m,"C major").slice(0,m%12===0?2:1)+"</span>"
    keyboard.append(key)
    keys.set(m,key)
  }
  let args=initial, lastClef="", lastPosition=0
  function paint(){
    const {session:s,hint,labels}=args
    const wanted=expected(s)
    const held=s.held.map(k=>k.note)
    const error=s.feedback.startsWith("Release")||s.feedback.startsWith("Try")
    box.classList.toggle("grand",s.options.clef==="Grand")
    keyboard.classList.toggle("noLabels",!labels)
    const scale=s.options.scale
    const label=(m:number)=>nameOf(m,scale)
    for(const [m,key] of keys){
      key.setAttribute("aria-label",label(m))
      key.classList.toggle("hint",hint&&wanted.includes(m))
      key.classList.toggle("hit",held.includes(m)&&wanted.includes(m))
      key.classList.toggle("miss",held.includes(m)&&!wanted.includes(m))
    }
    if(lastClef!==s.options.clef){
      lastClef=s.options.clef
      const scroll=keyboard.parentElement!
      scroll.scrollLeft=keys.get(lastClef==="Grand"?60:lastClef==="Treble"?67:53)!.offsetLeft-scroll.clientWidth/2
    }
    if(!s.score.length){svg.innerHTML="";feedback.textContent="Preparing exercise…";return}
    const drawing=notation(s.options,s.score,s.endless?0:s.position,held,error,box.clientWidth||960,box.clientHeight||260,
      s.endless?s.position:-1,s.endless&&s.position>lastPosition&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
    lastPosition=s.position
    svg.setAttribute("viewBox",drawing.viewBox)
    svg.setAttribute("aria-label",s.options.clef+" · "+s.options.mode+" · "+scale)
    svg.innerHTML=drawing.svg
    svg.querySelectorAll('animateTransform').forEach(a=>a.beginElement())
    feedback.className=error?"error":""
    feedback.textContent=s.status==="complete"?"Exercise complete":s.status==="paused"?"Paused":
      error?s.feedback:hint?"Play "+wanted.map(label).join(" + "):held.length?
      new Set(held).size+" of "+wanted.length+" held":s.feedback||(wanted.length>1?"Hold all notes together or tap each piano key.":"")
  }
  const observer=new ResizeObserver(paint)
  observer.observe(box)
  yield* Effect.addFinalizer(()=>Effect.sync(()=>observer.disconnect()))
  yield* Stream.runForEach(changes,next=>Effect.sync(()=>{args=next;paint()}))
  return Component.noop
}))
