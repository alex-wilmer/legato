import { Effect, Layer, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import { Options, Score } from "./protocol.ts"
import { compose, levels, modes, nextKey, scales } from "./music.ts"
import { fresh, play, Session } from "./session.ts"
import { connect, Draw, Input, inputs, sound } from "./instrument.ts"
import "./style.css"

const Result = Schema.Struct({
  options: Options, beats:Schema.Number, endless:Schema.Boolean, attempts: Schema.Number, best: Schema.Number,
  elapsed: Schema.Number, date: Schema.Number
})
const History = Schema.Array(Result)
const Model = Schema.Struct({
  session: Session, history: History, panel: Schema.String,
  octave: Schema.Number, bpm: Schema.Number, click: Schema.Boolean,
  labels: Schema.Boolean, hint: Schema.Boolean, audio: Schema.Boolean,
  auto:Schema.Boolean, today:Schema.Number, day:Schema.String,
  request: Schema.Number, offline: Schema.Boolean, midi: Schema.String
})
type Model = typeof Model.Type
const Message = UiSchema.TaggedEnum({
  Action: {action:Schema.String},
  Input: {event:Input},
  Configure: {options:Options,auto:Schema.Boolean,endless:Schema.Boolean},
  Loaded: {score:Score,options:Options,seed:Schema.Number,request:Schema.Number,offline:Schema.Boolean},
  Tick: {day:Schema.String}, Click: {}, Restored: {history:History,options:Options,auto:Schema.Boolean,endless:Schema.Boolean,day:Schema.String,today:Schema.Number},
  Saved: {history:History}
})
const defaults:Options={level:"Beginner",scale:"C major",mode:"Intervals",clef:"Grand",count:16}
const initial:Model={session:fresh(defaults,[]),history:[],panel:"",octave:4,bpm:80,
  auto:true,day:"",today:0,click:false,labels:true,hint:false,audio:true,request:0,offline:false,midi:"Connect MIDI"}
const restore=Command.make("Restore",{},()=>Effect.sync(()=>{
  let options=defaults
  let history:typeof History.Type=[]
  try {
    const raw=localStorage.getItem("legato.options")
    if(raw)options=Schema.decodeUnknownSync(Options)(JSON.parse(raw))
    history=Schema.decodeUnknownSync(History)(JSON.parse(localStorage.getItem("legato.history")||"[]"))
  } catch { /* Storage can be disabled. */ }
  const day=new Date().toDateString()
  let today=0,auto=true,endless=false
  try{
    today=Number(localStorage.getItem("practice."+day))||0
    auto=localStorage.getItem("legato.auto")!=="false"
    endless=localStorage.getItem("legato.endless")==="true"
  }catch{}
  return Message.Restored({options,history,auto,endless,day,today})
}))
const track=Command.make("PracticeTime",{args:{day:Schema.String,today:Schema.Number}},({day,today})=>
  Effect.sync(()=>{
    try{localStorage.setItem("practice."+day,String(today))}catch{}
    return Component.noop
  }))
const load=Command.make("LoadExercise",{args:{options:Options,request:Schema.Number,auto:Schema.Boolean,endless:Schema.Boolean}},args=>
  Effect.suspend(()=>{
  const {request,auto,endless}=args
  const seed=Math.floor(Math.random()*4294967296)
  const options=auto?Schema.decodeUnknownSync(Options)({...args.options,scale:nextKey(args.options.scale)}):args.options
  return Effect.tryPromise(async signal=>{
    try{
      localStorage.setItem("legato.options",JSON.stringify(options))
      localStorage.setItem("legato.auto",String(auto))
      localStorage.setItem("legato.endless",String(endless))
    }catch{}
    const params=new URLSearchParams({...options,count:String(options.count)})
    const response=await fetch("/api/exercise?"+params,{signal})
    if(!response.ok)throw new Error("Exercise unavailable")
    const score=Schema.decodeUnknownSync(Score)(await response.json())
    if(score.length!==options.count)throw new Error("Incomplete exercise")
    return score
  }).pipe(Effect.match({
    onSuccess:score=>Message.Loaded({options,seed,request,score,offline:false}),
    onFailure:()=>Message.Loaded({options,seed,request,score:compose(options),offline:true})
  }))
}))
const save=Command.make("SaveResult",{args:{session:Session,history:History}},({session,history})=>Effect.sync(()=>{
  const {options,attempts,best,elapsed}=session
  const updated=[{options,beats:session.position,endless:session.endless,attempts,best,elapsed,date:Date.now()},...history].slice(0,500)
  try{localStorage.setItem("legato.history",JSON.stringify(updated))}catch{}
  return Message.Saved({history:updated})
}))
const midi=Command.make("ConnectMidi",{},()=>connect().pipe(
  Effect.match({
    onSuccess:()=>Component.noop,
    onFailure:()=>Message.Input({event:{kind:"status",text:"Retry MIDI · Check permission"}})
  })
))
const tone=Command.make("PlayTone",{args:{note:Schema.Number,velocity:Schema.Number}},({note,velocity})=>
  Effect.sync(()=>{sound(note,velocity);return Component.noop}))
function paused(s:Session):Session{
  return s.status==="running"?{...s,status:"paused",held:[],feedback:""}:s
}
function controls(m:Model,action:string):Model{
  const s=m.session
  switch(action){
    case "play":return {...m,session:s.status==="running"?paused(s):s.status==="complete"||!s.score.length?s:{...s,status:"running"}}
    case "pause":return {...m,session:paused(s)}
    case "restart":return {...m,session:fresh(s.options,s.score,s.endless,s.seed),panel:""}
    case "hint":return {...m,hint:!m.hint}
    case "sound":return {...m,audio:!m.audio}
    case "labels":return {...m,labels:!m.labels}
    case "click":return {...m,click:!m.click}
    case "faster":return {...m,bpm:Math.min(200,m.bpm+5)}
    case "slower":return {...m,bpm:Math.max(35,m.bpm-5)}
    case "lower":return {...m,octave:Math.max(3,m.octave-1)}
    case "higher":return {...m,octave:Math.min(5,m.octave+1)}
    default:return {...m,panel:m.panel===action?"":action,session:paused(s)}
  }
}
const duration=(secs:number)=>[Math.floor(secs/60),secs%60].map(t=>String(t).padStart(2,"0")).join(":")
const accuracy=(n:number,attempts:number)=>attempts?Math.round(100*n/attempts)+"%":"—"
const choices:Record<string,readonly (string|number)[]>={
  clef:["Treble","Bass","Grand"], mode:modes, level:levels, scale:Object.keys(scales),count:[8,16,32,64]
}
function choose(options:Options,field:string,value:string|number):Options{
  const mode=field==="clef"&&value==="Grand"&&options.mode==="Single notes"?"Intervals":options.mode
  return Schema.decodeUnknownSync(Options)({...options,mode,[field]:value})
}
const clefLabel=(clef:string)=>clef==="Grand"?"Grand staff":clef+" clef"
const App=Html.component({name:"Legato",model:Model,message:Message}).make({
  init:$=>$.set(initial).run(restore.make()),
  update:{
    Restored:($,{options,history,day,today,auto,endless})=>$.evolve({day,today,auto,history,request:1,session:fresh(options,[],endless),octave:options.clef==="Bass"?3:4})
      .run(load.make({options,auto,endless,request:1})),
    Configure:($,{options,auto,endless})=>{
      const request=$.model.request+1
      return $.evolve({auto,request,panel:"",session:fresh(options,[],endless),octave:options.clef==="Bass"?3:4})
        .run(load.make({options,auto,endless,request}))
    },
    Loaded:($,{request,score,offline,options,seed})=>request!==$.model.request?$.model:
      $.evolve({offline,session:fresh(options,score,$.model.session.endless,seed)}),
    Saved:($,{history})=>$.evolve({history}),
    Tick:($,{day})=>{
      const m=$.model
      if(m.session.status!=="running")return m
      const today=m.day===day?m.today+1:1
      return $.evolve({today,day,session:{...m.session,elapsed:m.session.elapsed+1}}).run(track.make({day,today}))
    },
    Click:$=>$.run(tone.make({note:-1,velocity:95})),
    Action:($,{action})=>{
      const {session:s,history}=$.model
      if(action==="connect")return $.run(midi.make())
      if(action==="finish"&&s.endless&&s.status!=="complete"){
        const session:Session={...s,status:"complete",held:[]}
        return $.evolve({session}).run(save.make({session,history}))
      }
      return $.set(controls($.model,action))
    },
    Input:($,{event})=>{
      const m=$.model
      if(event.kind==="status")return $.evolve({midi:event.text})
      if(event.kind==="control")return $.set(controls(m,event.action))
      if(m.panel||m.session.status==="complete")return m
      const note=event.id.startsWith("kbd:")?event.note+12*(m.octave+1):event.note
      const session=play(m.session,event.id,note,event.down)
      const result=$.evolve({session})
      const step=event.down&&m.audio?result.run(tone.make({note,velocity:event.velocity})):result
      return session.status==="complete"?step.run(save.make({session,history:m.history})):step
    }
  },
  subscriptions:({model:m})=>[
    Subscription.make("inputs",inputs.pipe(Stream.map(event=>Message.Input({event})))),
    m.session.status==="running"&&Subscription.make("clock",
      Stream.tick("1 second").pipe(Stream.drop(1),Stream.map(()=>Message.Tick({day:new Date().toDateString()})))),
    m.session.status==="running"&&m.click&&Subscription.make("beat",m.bpm,bpm=>
      Stream.tick(60000/bpm).pipe(Stream.as(Message.Click())))
  ],
  view:(h,m)=>{
    const s=m.session,o=s.options
    const button=(text:string,action:string,style="btn")=>h.button.class(style).on("click",Message.Action({action})).children(text)
    const configure=(options:Options,auto=m.auto,endless=s.endless)=>Message.Configure({options,auto,endless})
    const toggleEndless=h.button.class(s.endless?"btn enabled":"btn").on("click",configure(o,m.auto,!s.endless)).children("∞ Endless")
    const next=h.button.class("btn").on("click",configure(o)).children("New exercise")
    const selected=(field:string,value:string|number)=>h.button.class(o[field as keyof Options]===value?"choice selected":"choice")
      .on("click",configure(choose(o,field,value),field==="scale"?false:m.auto,field==="count"?false:s.endless))
      .children(field==="clef"?clefLabel(String(value)):field==="count"?value+" beats":String(value))
    const settings=()=>h.div.class("settingsGrid").children(
      button("− 5 BPM","slower"),button(m.bpm+" BPM · "+(m.click?"On":"Off"),"click"),button("+ 5 BPM","faster"),
      button("Piano sound · "+(m.audio?"On":"Off"),"sound"),button(o.count+" beats","count"),
      button("Key labels · "+(m.labels?"On":"Off"),"labels"))
    const fieldAuto=(panel:string)=>panel==="scale"?
      h.button.class("choice").on("click",configure(o,true)).children("Automatic · change key each session"):h.span("")
    const panel=()=>{
      if(m.panel==="progress")return h.div.class("panel chooser").children(h.h2("Progress"),
        m.history.length?h.div(...m.history.slice(0,30).map(r=>h.div.class("history").children(
          h.span(r.options.mode+" · "+r.options.clef+" · "+r.options.scale),
          h.span(r.beats+(r.endless?" · ∞":" beats")),h.span(accuracy(r.beats,r.attempts)),h.span(duration(r.elapsed)))))
          :h.p("Complete an exercise to see your results."),button("Back to practice",""))
      if(!m.panel)return h.div("")
      return h.div.class("panel chooser").children(
        h.div.class("row between").children(h.h3(m.panel==="count"?"Exercise length":m.panel==="scale"?"Key signature":m.panel),button("Done","")),
        m.panel==="settings"?settings():m.panel==="help"?
          h.p("Match the highlighted notes together. Tap keys one by one on screen. On the computer, use A S D F G H J K for white keys and W E T Y U for black keys. Z and X shift octave. The A key plays C"+m.octave+".")
          :h.div.class("choiceList").children(
            fieldAuto(m.panel),...(choices[m.panel]??[]).map(v=>selected(m.panel,v))))
    }
    return h.div(
      h.header(h.div.class("shell top").children(h.div.class("brand").children("Legato"),
        h.nav(button("Practice","",m.panel==="progress"?"":"active"),button("Progress","progress",m.panel==="progress"?"active":"")),
        h.div.class("actions").children(button(m.midi,"connect"),button("Settings","settings","flat")))),
      h.main.class("shell").children(
        h.div.class("title row").children(h.h1("Sight reading"),h.div.class("options").children(
          button(o.level,"level"),button(clefLabel(o.clef),"clef"),button(o.mode,"mode"),button((m.auto?"Auto · ":"")+o.scale,"scale"))),
        panel(),
        h.div.class("panel studio").children(
          h.div.class("toolbar").children(h.div.class("row controls").children(
            s.status==="complete"?button("Replay","restart","primary"):button(({running:"Pause",ready:"Start",paused:"Resume"})[s.status],"play","primary"),
            button("Restart","restart","flat"),button(m.bpm+" BPM","settings",m.click?"flat enabled":"flat"),toggleEndless),
            h.div.class("metrics").children(h.span("Accuracy "+accuracy(s.position,s.attempts)),h.span("Streak "+s.streak),h.span(duration(s.elapsed)))),
          h.div.class("instrument").onMount(Draw({session:s,labels:m.labels,hint:m.hint})).children(),
          h.div.class("row foot").children(h.span(s.position+(s.endless?" beats":" / "+o.count+" beats")),
            h.span((m.today>=600?"✓ ":"")+"Today "+duration(m.today)+(m.today<600?" / 10:00":"")),
            h.span(s.status==="complete"?"Best streak "+s.best:m.offline?"Local exercise":""),s.endless&&s.attempts>0&&s.status!=="complete"?button("Finish","finish"):next)),
        h.div.class("row bottom").children(button(m.hint?"Hide hint":"Show hint","hint","flat"),
          button(m.labels?"Hide labels":"Show labels","labels","flat"),button("How to play","help","flat"))
      )
    )
  }
})
Effect.runFork(Layer.launch(BrowserHost.mount(App,{},document.getElementById("app")!)))
