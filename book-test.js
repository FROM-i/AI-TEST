const assert=require('node:assert/strict'),rand=()=>require('node:crypto').randomBytes(32).toString('hex')
const setup=rand(),admin={email:'admin@from.co.kr',name:'테스트',password:rand()}
Object.assign(process.env,{SUPERVISOR_NAME:admin.name,SUPERVISOR_EMAIL:admin.email,SETUP_CODE:setup,DATA_KEY:rand(),BLOB_READ_WRITE_TOKEN:'mock',VERCEL_ENV:'production'})
const blobs=new Map()
let count=0
require.cache[require.resolve('@vercel/blob')]={exports:{
 head:async k=>({etag:blobs.get(k).etag}),
 get:async(k,opt)=>{
   assert.equal(opt.access,'private');assert.equal(opt.useCache,false)
   const file=blobs.get(k)
   return file?{stream:new Response(file.buf).body,blob:{etag:file.etag}}:null
 },
 put:async(k,buf,opt)=>{
   assert.equal(opt.access,'private')
   if(blobs.get(k)?.etag!==opt.ifMatch)throw Error('ETag mismatch')
   blobs.set(k,{buf,etag:String(++count)})
 }
}}
const fn=require('./api/team')
async function single(cookie,body,status=200){
 let http=200
 let value,issued
 await fn({headers:{host:'test.local',origin:'https://test.local','content-type':'application/json',cookie},method:'POST',body},{setHeader(k,v){if(k==='Set-Cookie')issued=v},status(n){http=n;assert([status].flat().includes(n),n+" expected "+status);return this},json(v){value=v}})
 return {...value,cookie:issued,http}
}
process.env.ANTHROPIC_API_KEY='fake'
let ready=true,broken=false,calls=0
global.fetch=async(url,opt)=>{
 const payload=JSON.parse(opt.body),schema=payload.output_config.format.schema
 assert.equal(payload.output_config.effort,schema.properties.ready?'medium':'high')
 calls++
 if(broken)return new Response(null,{status:529})
 function fake(s){return s.properties?Object.fromEntries(Object.entries(s.properties).map(([k,v])=>[k,fake(v)])):s.enum?s.enum.at(-1):s.type==='boolean'?ready:'관찰 예시'}
 const answer=fake(schema)
 if(answer.transfer){
   answer.first.before=answer.second.before=3
   answer.first.after=answer.second.after=6
   answer.transfer='지침 전용 단서'
   assert(!payload.messages[0].content.includes('전사패턴'))
 }
 if(answer.one){
   assert(!payload.messages[0].content.includes('지침 전용 단서'))
   answer.three.level=-1
   answer.one.reason='원문에만 있는 소재'
   assert(payload.messages[0].content.includes('대화 기록'))
 }
 if(answer.A){
   assert(payload.messages[0].content.includes('지침 전용 단서'))
   assert(!payload.messages[0].content.includes('대화 기록'))
   assert(!payload.messages[0].content.includes('원문에만 있는 소재'))
   assert.deepEqual(schema.properties.A.properties.axis.enum,[1,2])
   for(const k of 'ABCD')answer[k].action+=k
 }
 return Response.json({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(answer)}]})
}
;(async()=>{
 const owner=(await single('',{...admin,op:'activate',code:setup})).cookie
 const staff={name:'직원',email:'staff@from.co.kr'}
 const code=(await single(owner,{...staff,op:'add'})).activation
 const user=(await single('',{...staff,op:'activate',password:rand(),code})).cookie
 const run=(c,op,p={},status)=>single(c,{op:'book'+op,round:0,...p},status)
 const direction=['탐색','적용','판단']
 await run(user,'Admin',{},403)
 await run(user,'Load',{id:'supervisor'},403)
 await run(owner,'Define',{direction},409)
 for(const c of [owner,user]){
   let d=await run(c,'Load')
   assert.equal(d.rev,0)
   await run(c,'Profile',{rev:0},409)
   for(const index of [0,1]){
     ready=index===0
     d=await run(c,'Start',{rev:d.rev,agree:true})
     const turn=()=>({index,text:'대화 기록',rev:d.rev})
     if(index===0){
       broken=true
       await run(c,'Turn',turn(),502);broken=false
       await run(c,'Turn',turn(),409)
       d=await run(c,'Load');assert(d.runs[0].waiting)
       d=await run(c,'Resume',{index,rev:d.rev})
     }else{
       const before=calls
       const tasks=await Promise.all([0,1].map(()=>run(c,'Turn',turn(),[200,409])))
       assert.equal(calls,before+1)
       d=tasks.find(x=>x.http===200)
     }
     while(!d.runs[index].closed)d=await run(c,'Turn',turn())
     assert.equal(d.runs[index].n,index?9:6)
     assert.equal(d.runs[index].messages.filter(x=>x.role==='event').length,1)
     await run(c,'Turn',turn(),409)
   }
   d=await run(c,'Profile',{rev:d.rev})
   assert(d.profile&&!d.final)
   await run(c,'Start',{rev:d.rev,agree:true},409)
 }
 await run(owner,'Define',{direction})
 await run(owner,'Publish',{},409)
 await run(owner,'Reset',{confirm:'초기화',published:0},409)
 await run(user,'Analyze',{step:0},403)
 for(let step=0;step<6;step++)await run(owner,'Analyze',{step})
 await run(owner,'Analyze',{step:3},409)
 assert(!(await run(user,'Load')).final)
 await run(owner,'Publish')
 const result=await run(user,'Load')
 assert(!JSON.stringify(result).includes('지침 전용 단서'))
 const {verifiedContext}=require('./lib/book')
 const invalid={before:3,after:2}
 assert(!verifiedContext({first:invalid,second:invalid},result).흐름)
 assert.equal(result.final.grade.band,'S')
 assert(result.final.guide.D.action&&!result.rows)
 for(const key of 'ABCD'){
   const tip=result.final.guide[key]
   assert(tip.thinking&&tip.directing&&tip.why&&tip.when&&tip.action&&tip.check)
 }
 assert.equal(result.final.grade.coverage,2)
 assert.equal(result.final.grade.parts[2].band,'미확인')
 const snap=await run(owner,'Admin')
 const reset={confirm:'초기화',published:snap.book.published}
 await run(user,'Reset',reset,403)
 await run(owner,'Reset',{...reset,published:0},409)
 await run(owner,'Reset',{...reset,confirm:''},409)
 const revision={direction:['수정',...direction.slice(1)],published:snap.book.published}
 await run(user,'Revise',revision,403)
 await run(owner,'Revise',revision)
 await run(owner,'Reset',reset,409)
 assert.deepEqual((await run(user,'Load')).final,result.final)
 for(let step=0;step<6;step++)await run(owner,'Analyze',{step,round:1})
 assert.deepEqual((await run(user,'Load')).final,result.final)
 await run(owner,'Publish',{round:1})
 assert.equal((await run(user,'Load')).final.direction[0],'수정')
 const revised=await run(owner,'Admin')
 await run(owner,'Reset',{...reset,round:1,published:revised.book.published})
 const next=await run(owner,'Admin')
 assert.equal(next.round,2)
 assert(!next.book)
 const after=await run(user,'Load')
 assert(!after.final&&!after.locked&&!after.published)
 assert.deepEqual(after.profile,result.profile)
 assert.deepEqual(after.runs,result.runs)
 await run(owner,'Define',{direction},409)
 await run(owner,'Define',{round:2,direction})
 await run(owner,'Analyze',{step:0},409)
 for(let step=0;step<6;step++)await run(owner,'Analyze',{round:2,step})
 await run(owner,'Publish',{},409)
 await run(owner,'Reset',{round:2,confirm:'초기화',published:0})
 assert((await single(owner,{op:'add',name:'신규',email:'new@from.co.kr'})).activation)
 await run(owner,'Define',{round:3,direction},409)
 assert.equal(blobs.size,3)
 for(const {buf} of blobs.values())assert(!buf.includes('대화 기록'))
 const {guideWarnings,errorCode}=require('./lib/book')
 assert.deepEqual(guideWarnings({...result.final.guide,enough:'미션 예시'}),['미션 관련 표현'])
 assert.equal(errorCode(Error('max_tokens')),'max_tokens')
 assert.equal(errorCode(Error('private text')),'internal')
 const {distance}=require('./lib/book')
 for(const [level,band] of [...'DCBAS','보류'].entries())assert.equal(distance(Object.fromEntries(['one','two','three'].map(k=>[k,{level:level===5?-1:level}]))).band,band)
 const partial=distance({one:{level:2},two:{level:4},three:{level:-1}})
 assert.equal(partial.gap,25)
 assert.equal(partial.band,'A')
 assert.deepEqual(partial.parts.map(x=>x.band),['B','S','미확인'])
 assert.equal(distance({one:{level:0},two:{level:-1},three:{level:-1}}).band,'D')
 console.log('Whitebook OK',count,'encrypted writes,',calls,'mock calls')
})().catch(e=>{console.error(e);process.exitCode=1})
