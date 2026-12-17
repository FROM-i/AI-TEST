const c=require('node:crypto'),{codes,fields,readCoach,readContext}=require('../public/rules')
const rand=()=>c.randomBytes(24).toString('hex')
function ok(b){if(!b)throw Error('invalid')}
function clean(v,min,max){ok(typeof v==='string'&&v.trim().length>=min&&v.length<=max);return v.trim()}
function validate(arr,u){
 ok(Array.isArray(arr)&&arr.length===3)
 const vals=new Set()
 const result=u.sample.map(slot=>{
 const x=arr.find(t=>t.slot===slot),evidence={}
 ok(x.complete===true&&x.evidence&&Object.getPrototypeOf(x.evidence)===Object.prototype)
 for(const [k,v] of Object.entries(x.evidence)){
 ok(codes.includes(k));let t=clean(v,8,200);ok(!vals.has(t));vals.add(t);evidence[k]=t
 }
 const story=Object.fromEntries(Object.keys(fields).map(k=>[k,clean(x.story?.[k],2,160)]));ok(Number.isInteger(x.intent)&&x.intent>=0&&x.intent<=4);ok(Number.isInteger(x.outcome)&&x.outcome>=0&&x.outcome<=3);const follow=clean(x.follow,x.outcome===2?3:0,140);return {...readCoach(x),...readContext(x),story,follow,intent:x.intent,outcome:x.outcome,slot,task:clean(x.task,2,60),complete:true,evidence}
 })
 ok(new Set(result.map(x=>x.task)).size===3)
 return result
}
const {identity,boss,issue,revoke}=require('./auth')
// Legacy users get one replacement analysis once the supervisor baseline is ready.
function canAnalyze(db,u){
 return !u.selfUsed||(!u.qualityUsed&&!!require('./claude').profile(db.reference?.claude))
}
function run(db,b,user){
 const admin=user===db.supervisor,me=admin?null:db.users.find(u=>u===user&&!u.disabled)
 if(!admin&&!me)throw Error('login')
 let write=true,activation
 if(b.op==='reference'){
 ok(admin&&!db.reference)
 db.reference={id:'reference',raw:validate(b.cases,{sample:[1,2,3]})}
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
 ok(me&&!me.raw);me.raw=validate(b.cases,me);me.consent=b.consent===true
 }else if(b.op==='analysis'){
 ok(me&&me.raw&&b.rev===(me.rev||0)&&b.analysis)
 me.analysis=Object.fromEntries(['pattern','evidence','risk','ask','check'].map(k=>[k,clean(b.analysis[k],1,400)]))
 }else if(b.op==='review'){
 ok(admin);let u=db.users.find(u=>u.id===b.id)
 ok(u.raw&&b.rev===(u.rev||0))
 const next=validate(b.cases,u)
 const changed=JSON.stringify(next)!==JSON.stringify(u.review||u.raw)
 u.review=next;u.note=clean(b.note,3,400);u.rev=b.rev+1;delete u.analysis;if(changed)delete u.claude
 }else if(b.op==='card'){
 ok(admin);db.cards.unshift(clean(b.body,12,600))
 }else{ok(b.op==='load');write=false}
 const {profile,version,resultFor}=require('./claude')
 const benchmark=profile(db.reference?.claude)
 const reference=admin&&db.reference?{name:db.supervisor.name,cases:db.reference.raw,...resultFor(db.reference.claude),claude:db.reference.claude&&{...db.reference.claude,previous:db.reference.claude.version!==version}}:undefined
 const rows=(admin?db.users:[me]).map(u=>{
 const cases=u.review||u.raw
 return {id:u.id,name:u.name,email:admin?u.email:undefined,disabled:!!u.disabled,sample:u.sample,status:u.review?'확정':cases?'검토 중':'미제출',consent:u.consent,rev:u.rev||0,note:u.note,selfUsed:!canAnalyze(db,u),awaitingReference:!!u.selfUsed&&!u.qualityUsed&&!benchmark,analysis:u.analysis,claude:u.claude&&{...u.claude,previous:u.claude.version!==require('./claude').version},cases,...resultFor(u.claude)}
 })
 const teamReport=admin&&db.claude&&db.users.some(u=>!u.disabled&&u.review)&&require('./claude').source(db,'team').hash===db.claude.hash?db.claude:undefined
 return {out:{admin,rows,cards:db.cards,activation,teamReport,reference,benchmark},write}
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
module.exports={canAnalyze,run,seal,open}
