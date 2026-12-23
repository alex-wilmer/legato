import { scales, midi, type Beat, type Settings } from './music.ts'
const treble=`<path fill="currentColor" d="M24 59C10 52 16 32 31 32C53 32 56 71 27 71C10 71 -1 58 3 42C8 22 39 13 33 -12C24 -8 23 3 24 14L36 81C40 103 11 104 11 89A6.4 6.4 0 1 1 18 95C26 100 36 94 33 81L21 14Q17 -9 31 -24C39 -16 41 1 34 13C27 26 11 34 10 48C8 60 17 69 28 68C49 67 47 39 31 40C18 40 17 54 24 59Z"/>`;
const bass=`<path fill="currentColor" d="M1 60Q37 40 37 16C37 -9 2 -7 2 16C2 29 17 26 15 16Q13 9 6 12C9 -1 28 -5 28 17Q28 39 1 60Z"/><circle fill="currentColor" cx="45" cy="8" r="3.3"/><circle fill="currentColor" cx="45" cy="24" r="3.3"/>`;

export function clefSymbol(clef: string) {
  if(clef==='Grand')return '<g transform="translate(4 0) scale(.62)">'+treble+'</g><g transform="translate(4 68) scale(.62)">'+bass+'</g>'
  return clef==='Treble'?treble:bass
}
function signature(x: number, count: number, lower: boolean) {
  const shift=lower?16:0
  return Array.from({length:Math.abs(count)},(_,i)=>{
    const y=(count>0?[0,24,-8]:[32,8,40])[i]+shift;
    return `<g transform="translate(${x+i*15} ${y})" stroke="currentColor" fill="none">${count>0?'<path stroke-width="1.8" d="M-3 -14v31M3 -17v31"/><path stroke-width="4.2" d="M-7 -3l14-5M-7 8l14-5"/>':'<path stroke-width="2" d="M-4 -23V9Q10 0 5 -5Q2 -8 -4 -2"/><path fill="currentColor" d="M-4 9Q9 -2 2 -6Q14 -3 -4 9"/>'}</g>`
  }).join('');
}

export function notation(cfg: Settings, sequence: readonly Beat[], pos: number, active: readonly number[], wrong: boolean, width: number, height: number, offset = -1, moving = false) {
  const grand=cfg.clef==='Grand', compact=width<650, gap=grand?137:0
  const unit=Math.min(1.21,(height-12)/(grand?336:cfg.level==='Advanced'?218:195),width/(compact?400:710))
  const W=Math.round(width/unit), H=height/unit, count=compact?4:8
  const start=Math.min(sequence.length-count,Math.floor(pos/count)*count)
  const key=scales[cfg.scale],left=grand?30:compact?8:19,right=W-(compact?8:19)
  const time=left+78+Math.abs(key)*16,begin=time+25,spacing=(right-begin)/count
  const x=(i: number)=>begin+(i+.5)*spacing
  const end=64+gap
  const bars = Array.from({length:count-1},(_,i)=>i+1)
    .filter(j=>((offset<0?0:offset)+j)%4===0)
    .map(j=>'M'+(begin+j*spacing)+' 0v'+end).join(' ')
  const slide = moving ? '<animateTransform begin="indefinite" attributeName="transform" type="translate" from="'+spacing+' 0" to="0 0" dur="0.16s" calcMode="spline" keyTimes="0;1" keySplines="0.2 0.6 0.3 1"/>' : ''
  let svg=`<g transform="translate(0 ${H/2-end/2-5})" color="#202027">`
  if(pos<sequence.length){
    const cx=x(pos-start), w=Math.min(57,spacing*.78)
    const ys=[...sequence[pos].treble.map(n=>(10-n)*8),...sequence[pos].bass.map(n=>gap+(-2-n)*8)]
    const top=Math.min(-26,Math.min(...ys)-14), bottom=Math.max(end+26,Math.max(...ys)+14)
    svg+=`<rect x="${cx-w/2}" y="${top}" width="${w}" height="${bottom-top}" rx="10" fill="${wrong?'#ffe5e7':'#eee9ff'}"/><path d="M${cx-6} ${top-14}h12l-6 8z" fill="${wrong?'#c9404a':'#7149e6'}"/>`
  }
  if(grand)svg+=`<path transform="translate(${left-6} 0)" fill="currentColor" d="M0 0 C-29 25 7 68 -20 100.5 C7 133 -29 176 0 201 C-18 175 15 134 -16 100.5 C15 67 -18 25 0 0Z"/>`
  svg+=`<path d="M${left} 0v${end} M${right} 0v${end} " stroke="currentColor" stroke-width="1.6"/>`
  svg+=`<g>${slide}<path d="${bars}" stroke="currentColor" stroke-width="1.6"/></g>`
  for(const lower of grand?[false,true]:[cfg.clef==='Bass']){
    const origin=lower?-2:10
    svg+=`<g transform="translate(0 ${lower?gap:0})"><path d="${[0,16,32,48,64].map(y=>'M'+left+' '+y+'H'+right).join('')}" stroke="#46464d" stroke-width="1.12"/>
      <g transform="translate(${left+8} 0)">${lower?bass:treble}</g>${signature(left+67,key,lower)}
    <g transform="translate(${time} 0)" fill="currentColor">${[0,32].map(y=>`<path transform="translate(0 ${y})" fill-rule="evenodd" d="M1 1H9V21H13V24H9V28L12 29V31H-3V29L0 28V24H-12V21ZM0 9L-8 21H0Z"/>`).join('')}</g>`;

    svg+='<g>'+slide
    for(let j=0;j<count;j++){
      const i=start+j,cx=x(j),notes=lower?sequence[i].bass:sequence[i].treble
      if(!notes.length){
        svg+=`<path transform="translate(${cx} 32)" fill="currentColor" d="M-5 -23L6 -9 Q-3 0 6 7 Q-8 1 0 17 Q-16 3 -1 3L-7 -5 Q3 -11 -5 -23Z"/>`
        continue
      }
      const ys=notes.map(n=>(origin-n)*8),top=Math.min(...ys),bottom=Math.max(...ys)
      const sign=(top+bottom)/2<=32?-1:1
      const color=i<pos?'#19967b':i===pos?(wrong?'#ce3642':'#7042e4'):'#202026'
      for(let y=80;y<=bottom;y+=16)svg+=`<path d="M${cx-15} ${y}h30" stroke="#37373b" stroke-width="1.5"/>`
      for(let y=-16;y>=top;y-=16)svg+=`<path d="M${cx-15} ${y}h30" stroke="#37373b" stroke-width="1.5"/>`
      svg+=`<path d="M${cx+8.7*sign} ${(sign>0?bottom:top)-2*sign} V${sign>0?top-52:bottom+52}" stroke="${color}" stroke-width="2.1"/>`
      ys.forEach((cy,k)=>{
        const held=i===pos && active.includes(midi(notes[k],cfg.scale))
        svg+=`<ellipse transform="translate(${cx} ${cy}) rotate(-23)" fill="${held?'#148b70':color}" rx="10.3" ry="7.25"/>`
      })
    }
    svg+='</g></g>'
  }
  return {viewBox:`0 0 ${W} ${H}`,svg:svg+'</g>'}
}
