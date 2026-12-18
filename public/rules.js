const axes=['방향 설정','AI 활용과 선별','사고의 확장']
const rules=['목적','결정권','선택 기준','탐색의 자유','새 관점','제안의 가치','판단','실행','내 가정','반대 근거','생각의 변화','다음 적용'].map(x=>[x])
const codes=rules.map((_,i)=>'XYZ'[i>>2]+(i%4+1))
const fields={start:'처음 생각',offer:'AI의 제안',decision:'내 선택과 이유',result:'실제로 달라진 점',limit:'판단하기 어려운 점'}
const flowFields={bounds:'고정된 조건과 바꿀 수 있던 조건',opening:'첫 요청에서 이미 달라진 것',room:'탐색할 여지와 이탈 비용',kept:'유지한 판단과 멈춘 이유',defaultPath:'추정 · 후속 개입이 없었다면',otherPath:'추정 · 당시 가능했던 다른 접근'}
const sourceNames={main:'최근 업무',other:'별개 업무',before:'이전 대화',after:'이어진 대화',branch:'다른 갈래'}
function readSource(x,slot,role){
 const str=(t,max,empty=false)=>{if(typeof t!=='string'||(!empty&&!t.trim())||t.length>max)throw Error('text');return t.trim()}
 if(x?.format!=='trace2'||x.slot!==slot||x.role!==role||!Object.hasOwn(sourceNames,role)||!Array.isArray(x.samples)||!x.samples.length||x.samples.length>6)throw Error('source')
 let count=0
 const samples=x.samples.map(e=>{
   if(!['이어짐','간격 있음','새 요청','불명'].includes(e.link))throw Error('link')
   if(e.turns!==undefined){
     if(!Array.isArray(e.turns)||(count+=e.turns.length)>36)throw Error('turns')
     const turns=e.turns.map(pair=>{
       if(!Array.isArray(pair)||pair.length!==2||!['U','A','G'].includes(pair[0]))throw Error('speaker')
       return [pair[0],str(pair[1],400)]
     })
     const request=turns.find(([who])=>who==='U')?.[1]
     if(!request)throw Error('human')
     return {at:str(e.at,60),request,phrase:str(e.phrase??'',100,true),context:str(e.context,400,true),cue:turns.find(([who])=>who==='A')?.[1]||'',link:e.link,turns}
   }
   return {at:str(e.at,60),request:str(e.request,400),phrase:str(e.phrase??'',100,true),context:str(e.context,400,true),cue:str(e.cue,400,true),link:e.link}
 })
 return {format:'trace2',slot,role,task:str(x.task,70),scope:str(x.scope,400),samples}
}
function readHistory(h){
 const field=(t,optional=false)=>{
  if(typeof t!=='string'||t.length>480||(!optional&&!t.trim()))throw Error('field')
  return t.trim()
 }
 if(!h||!Array.isArray(h.x)||h.x.length>8)throw Error('history')
 const seen=new Set()
 const x=h.x.map(r=>{
  if(!Array.isArray(r)||r.length!==4||!['D','M'].includes(r[0]))throw Error('entry')
  const key=field(r[1])+field(r[2])
  if(seen.has(key))throw Error('duplicate')
  seen.add(key)
  return [r[0],field(r[1]),field(r[2]),field(r[3],true)]
 })
 return {s:field(h.s),x}
}
function readProject(x,slot){
 if(x.format!=='trace2'||x.slot!==slot||!Array.isArray(x.sources)||!x.sources.length||x.sources.length>6)throw Error('sources')
 const seen=new Set()
 const sources=x.sources.map((v,i)=>{
   if(i&&v.role==='main')throw Error('duplicate')
   const s=readSource(v,slot,i?v.role:'main')
   const signature=JSON.stringify(s.samples.map(e=>[e.request,e.cue]))
   if(seen.has(signature))throw Error('duplicate')
   seen.add(signature)
   return s
 })
 return {format:'trace2',slot,task:sources[0].task,sources,...(x.history?{history:readHistory(x.history)}:{})}
}
function readFlow(x){
 if(x.format==null)return {}
 if(x.format!=='flow1'||typeof x.context!=='string'||!x.context.trim()||x.context.length>1100)throw Error('invalid')
 const review={}
 for(const k of Object.keys(flowFields)){
   const t=x.review?.[k]
   if(typeof t!=='string'||!t.trim()||t.length>300)throw Error('invalid')
   review[k]=t.trim()
 }
 return {format:x.format,review}
}
function readContext(x){
 const v=x.context
 return typeof v==='string'&&v.trim()&&v.length<=1100?{context:v.trim()}:{}
}
function readCoach(x){
 const a=x.coach
 if(!a||!['risk','ask','check'].every(k=>typeof a[k]==='string'&&a[k].trim().length>=5&&a[k].length<=240))return {}
 return {coach:{risk:a.risk.trim(),ask:a.ask.trim(),check:a.check.trim()}}
}
if(typeof module!=='undefined')module.exports={readProject,sourceNames,readFlow,flowFields,codes,fields,readCoach,readContext}
