const c=require('node:crypto'),{readProject,codes,fields,readCoach,readContext,readFlow}=require('../public/rules')
const rand=()=>c.randomBytes(24).toString('hex')
function ok(b){if(!b)throw Error('invalid')}
function clean(v,min,max){ok(typeof v==='string'&&v.trim().length>=min&&v.length<=max);return v.trim()}
function validate(arr,u){
 if(Array.isArray(arr)&&arr.length===1&&arr[0]?.format==='trace2'){
   try{return [readProject(arr[0],1)]}catch{throw Error('invalid')}
 }
 ok(Array.isArray(arr)&&arr.length===3)
 const vals=new Set()
 const result=u.sample.map(slot=>{
 const x=arr.find(t=>t.slot===slot),evidence={}
 ok(x.complete===true&&x.evidence&&Object.getPrototypeOf(x.evidence)===Object.prototype)
 for(const [k,v] of Object.entries(x.evidence)){
 ok(codes.includes(k));let t=clean(v,8,200);ok(!vals.has(t));vals.add(t);evidence[k]=t
 }
 const story=Object.fromEntries(Object.keys(fields).map(k=>[k,clean(x.story?.[k],2,160)]));ok(Number.isInteger(x.intent)&&x.intent>=0&&x.intent<=4);ok(Number.isInteger(x.outcome)&&x.outcome>=0&&x.outcome<=3);const follow=clean(x.follow,x.outcome===2?3:0,140);return {...readFlow(x),...readCoach(x),...readContext(x),story,follow,intent:x.intent,outcome:x.outcome,slot,task:clean(x.task,2,60),complete:true,evidence}
 })
 ok(new Set(result.map(x=>x.task)).size===3)
 return result
}
const {identity,boss,issue,revoke}=require('./auth')
const {forms,accept}=require('./blind')
const nameHash='456c26f5ce8ac068b1c89d01425101187953ab471613afea1fb5c7914a315f13'
const modern=u=>u?.length===1&&u[0]?.format==='trace2'
const current=arr=>modern(arr)&&!!arr[0].history
function pilot(db,u){
 if(u===db.supervisor||u===db.reference)return true
 if(!u?.raw||!db.users.includes(u)||db.users.filter(v=>v.name===u.name).length!==1)return false
 if(db.pilotId)return u.id===db.pilotId
 if(current(u.raw))return false
 return c.createHash('sha256').update(u.name.normalize('NFC')).digest('hex')===nameHash
}
function eligible(db,u){
 return !db.releasedAt&&!!u?.raw&&pilot(db,u)&&(!current(u.raw)||!u.raw[0].sources.some(s=>s.samples.some(e=>e.turns)))
}
function ready(db){
 return db.reference?.claude?.version===require('./claude').version&&!db.reference.pendingCases
}
function migration(db,u){
 return {canReplace:eligible(db,u),pendingCases:current(u.pendingCases)?u.pendingCases:undefined,legacy:!!u.claude&&u.claude.version!==require('./claude').version}
}
function promote(target){
 if(!target.pendingCases)return
 target.raw=target.pendingCases
 delete target.pendingCases
 delete target.review
 delete target.note
 delete target.analysis
 // Staging already advanced the revision used for the saved report hash.
}

function canAnalyze(db,u){
 if(current(u.pendingCases))return pilot(db,u)
 if(current(u.raw))return !u.selfUsed&&!u.claude
 if(u.pendingCases)return ready(db)
 return !u.selfUsed||(!u.qualityUsed&&!!require('./claude').profile(db.reference?.claude))
}
function run(db,b,user){
 const admin=user===db.supervisor,me=admin?null:db.users.find(u=>u===user&&!u.disabled)
 if(!admin&&!me)throw Error('login')
 let write=true,activation
 if(b.op==='release'){
 ok(admin&&!db.releasedAt)
 db.releasedAt=Date.now()
 }else if(b.op==='replace'){
 const t=admin?db.reference:me
 ok(eligible(db,t)&&!(t.busy?.until>Date.now())&&(b.rev===(t.rev||0)))
 ok(!current(t.pendingCases))
 const next=accept(db,user,b)
 if(!admin)db.pilotId=t.id
 t.pendingCases=next
 t.rev=(t.rev||0)+1
 }else if(b.op==='reference'){
 ok(admin&&!db.reference)
 db.reference={id:'reference',raw:accept(db,user,b)}
 }else if(b.op==='add'){
 ok(admin&&db.users.length<80)
 const {name,email}=identity(b)
 ok(email!==boss.email&&!db.users.some(u=>u.email===email))
 const u={name,email,id:rand(),sample:[1,2,3]};db.users.push(u);activation=issue(u)
 }else if(b.op==='reset'){
 ok(admin);const target=db.users.find(u=>u.id===b.id);ok(target&&!target.disabled);activation=issue(target)
 }else if(b.op==='toggle'){
 ok(admin)
 const target=db.users.find(u=>u.id===b.id)
 ok(target&&typeof b.disabled==='boolean')
 target.disabled=b.disabled;revoke(target);delete target.activation
 }else if(b.op==='submit'){
 ok(me&&!me.raw);me.raw=accept(db,user,b);me.consent=b.consent===true
 }else if(b.op==='review'){
 ok(admin);let u=db.users.find(u=>u.id===b.id)
 ok(u.raw&&!u.pendingCases&&b.rev===(u.rev||0))
 const next=validate(b.cases,u)
 if(modern(u.raw))ok(JSON.stringify(next)===JSON.stringify(u.raw))
 const changed=JSON.stringify(next)!==JSON.stringify(u.review||u.raw)
 u.review=next;u.note=clean(b.note,3,400);u.rev=b.rev+1;delete u.analysis;if(changed)delete u.claude
 }else if(b.op==='card'){
 ok(admin);db.cards.unshift(clean(b.body,12,600))
 }else{ok(b.op==='load');write=false}
 const {profile,version,priorReport,lastVersion,previousVersion,flowVersion,traceVersion,resultFor,priorities,rubric}=require('./claude')
 const released=!!db.releasedAt,instant=pilot(db,user),locked=!released&&!instant
 const t=admin?db.reference:user
 const canEnter=!released&&(!t?.raw||(eligible(db,t)&&!current(t.pendingCases)))
 const info={released,instant,locked,forms:canEnter?forms(user):undefined,guide:(released||admin)?{priorities,rubric}:undefined}
 if(locked||!admin&&released&&!me.raw)return {out:{...info,admin:false,cards:[],rows:[{id:me.id,name:me.name,submitted:!!me.raw,selfUsed:!canAnalyze(db,me),done:!!me.claude}]},write}
 const benchmark=ready(db)?profile(db.reference?.claude):null
 const reference=admin&&db.reference?{...migration(db,db.reference),rev:db.reference.rev||0,name:db.supervisor.name,cases:db.reference.raw,...resultFor(db.reference.claude),claude:db.reference.claude&&{...db.reference.claude,previous:![version,priorReport,lastVersion,previousVersion,flowVersion,traceVersion].includes(db.reference.claude.version)}}:undefined
 const rows=(admin?db.users:[me]).map(u=>{
 const cases=u.review||u.raw
 return {...migration(db,u),id:u.id,name:u.name,email:admin?u.email:undefined,disabled:!!u.disabled,sample:u.sample,status:u.review?'확정':cases?'검토 중':'미제출',consent:u.consent,rev:u.rev||0,note:u.note,selfUsed:!canAnalyze(db,u),awaitingReference:!current(u.pendingCases)&&(!!u.pendingCases&&!ready(db)||!!u.selfUsed&&!u.qualityUsed&&!profile(db.reference?.claude)),analysis:u.analysis,claude:u.claude&&{...u.claude,previous:![version,priorReport,lastVersion,previousVersion,flowVersion,traceVersion].includes(u.claude.version)},cases,...resultFor(u.claude)}
 })
 const teamReport=admin&&db.claude&&db.users.some(u=>!u.disabled&&u.review)&&require('./claude').source(db,'team').hash===db.claude.hash?db.claude:undefined
 return {out:{...info,admin,rows,cards:released||admin?db.cards:[],activation,teamReport,reference,benchmark},write}
}
function seal(db,key){
 const iv=c.randomBytes(12),aes=c.createCipheriv('aes-256-gcm',key,iv)
 const buf=Buffer.concat([aes.update(JSON.stringify(db)),aes.final()])
 return Buffer.concat([iv,aes.getAuthTag(),buf])
}
function open(buf,key){
 const aes=c.createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
 aes.setAuthTag(buf.subarray(12,28));return JSON.parse(Buffer.concat([aes.update(buf.subarray(28)),aes.final()]).toString())
}
module.exports={pilot,current,ready,promote,canAnalyze,run,seal,open}
