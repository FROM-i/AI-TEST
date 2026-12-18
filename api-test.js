const assert=require('node:assert/strict'),rand=()=>require('node:crypto').randomBytes(32).toString('hex')
const setup=rand(),admin={email:'admin@from.co.kr',name:'테스트',password:rand()}
Object.assign(process.env,{SUPERVISOR_NAME:admin.name,SUPERVISOR_EMAIL:admin.email,SETUP_CODE:setup,DATA_KEY:rand(),BLOB_READ_WRITE_TOKEN:'mock',VERCEL_ENV:'production'})
let data,rev=0,conflicts=0,missing=false
require.cache[require.resolve('@vercel/blob')]={exports:{
 head:async()=>({etag:String(rev)}),
 get:async(path,opt)=>{assert.equal(opt.access,'private');assert.equal(opt.useCache,false);return data?{stream:new Response(data).body,blob:{etag:missing?'':'"'+rev+'"'}}:null},
 put:async(path,buf,opt)=>{assert.equal(opt.access,'private');if(data&&opt.ifMatch!==String(rev))throw Error('ETag mismatch');if(conflicts>0){conflicts--;throw Error('ETag mismatch')}data=buf;rev++}
}}
const fn=require('./api/team')
async function call(cookie,body,status=200){
 if(body.op!=='claudeRun'||body.step!==undefined)return single(cookie,body,status)
 let step=0
 for(;;){
   const response=await single(cookie,{...body,step},[200,status])
   if(response.nextStage===undefined){assert.equal(response.http,status);return response}
   assert.equal(response.nextStage,++step)
   assert(step<=2)
   assert.deepEqual(Object.keys(response).sort(),['cookie','http','nextStage'])
 }
}
async function single(cookie,body,status=200){
 let http=200
 let value,issued
 await fn({headers:{host:'test.local',origin:'https://test.local','content-type':'application/json',cookie},method:'POST',body},{setHeader(k,v){if(k==='Set-Cookie')issued=v},status(n){http=n;assert([status].flat().includes(n),n+" expected "+status);return this},json(v){value=v}})
 return {...value,cookie:issued,http}
}
;(async()=>{
 const load={op:'load'}
 await call('',load,401)
 const owner=(await call('',{...admin,op:'activate',code:setup})).cookie
 assert.match(owner,/HttpOnly; Secure; SameSite=Strict/)
 await call('',{...admin,op:'activate',code:setup},401)
 const staff={name:'직원',email:'staff@from.co.kr'},pass=rand()
 conflicts=1;missing=true
 const code=(await call(owner,{...staff,op:'add'})).activation
 missing=false
 const reg={...staff,op:'activate',password:pass,code}
 await call('',{...reg,name:'다른 사람'},401)
 await call('',{...reg,code:'bad'},401)
 const a=(await call('',reg)).cookie
 await call('',reg,401)
 const u=(await call(a,load)).rows[0]
 assert(!u.submitted&&!u.cases)
 await call(a,{op:'reset',id:u.id},400)
 await call(a,{op:'logout'})
 await call(a,load,401)
 const before=rev
 const b=(await call('',{...staff,password:pass,op:'login'})).cookie
 assert.equal(rev,before)
 assert.equal((await call(b,load)).admin,false)
 const second=(await call('',{...staff,password:pass,op:'login'})).cookie
 assert.equal(rev,before)
 const changed=b.replace(/=(s1\.)(.)/,(_,s,x)=>'='+s+(x==='0'?'1':'0'))
 await call(changed,load,401)
 await call(second,{op:'logout'})
 await call(b,load,401)
 const third=(await call('',{...staff,password:pass,op:'login'})).cookie
 assert.equal((await call(third,load)).admin,false)
 await call(owner,{op:'reset',id:u.id})
 await call(third,load,401)
 await call('',{...staff,password:pass,op:'login'},401)
 await call(owner,{op:'toggle',id:u.id,disabled:true})
 await call('',reg,401)
 const batch=[]
 const count=Number(process.env.TEST_STAFF_COUNT||8)
 for(let i=0;i<count;i++){
   const person={name:'테스트 '+i,email:'sample'+i+'@from.co.kr'}
   const {activation}=await call(owner,{op:'add',...person})
   batch.push({...person,password:rand(),code:activation})
 }
 const first=await Promise.all(batch.map(x=>call('',{op:'activate',...x})))
 const baseline=rev
 const sessions=await Promise.all(batch.map(({email,name,password})=>call('',{op:'login',name,email:email.toUpperCase(),password})))
 assert.equal(rev,baseline)
 for(const [i,x] of sessions.entries()){
   for(const cookie of [x.cookie,first[i].cookie]){
     const user=await call(cookie,load)
     assert.equal(user.admin,false)
     assert.deepEqual(user.rows.map(row=>row.name),[batch[i].name])
   }
 }
 console.log("PASS",count,"simultaneous staff activations and logins;",2*count,"isolated sessions")
 const cases=[1,2,3].map(slot=>({task:'업무 '+slot,slot,intent:2,outcome:0,follow:'',complete:true,evidence:{Y1:'기록이 충분한 업무 '+slot},story:{start:batch[0].name,offer:batch[0].email,decision:'결정',result:'결과',limit:'한계'}}))
 cases[0].context='처음 목적과 달라진 조건'
 const user=sessions[0].cookie
 const {open,seal}=require('./lib/core')
 const key=Buffer.from(process.env.DATA_KEY,'hex')
 const id=(await call(user,load)).rows[0].id
 await call(user,{op:'submit',cases},400)
 const seed=open(data,key)
 seed.users.find(u=>u.id===id).raw=cases
 seed.releasedAt=1
 data=seal(seed,key)
 const other=sessions[1].cookie
 await call(other,{op:'claudePreview',id},403)
 await call(user,{op:'claudePreview',id:'team'},403)
 assert.equal((await call(user,{op:'claudePreview',id})).previous,0)
 const clock=Date.now
 try{
   const end=Number(owner.split('.')[2])
   assert(Number.isFinite(end))
   Date.now=()=>end-90000
   await call(owner,{op:'claudePreview',id},401)
   await call(owner,{op:'claudeRun',id,hash:'stale'},401)
   Date.now=()=>end+1
   await call(owner,{op:'claudePreview',id},401)
 }finally{Date.now=clock}
 console.log('PASS near-expiry protection before paid evaluation')
 const preview=await call(owner,{op:'claudePreview',id})
 assert(preview.input.includes(cases[0].context))
 assert(!preview.input.includes(batch[0].email)&&!preview.input.includes(batch[0].name))
 const ask={op:'claudeRun',id,hash:preview.hash}
 delete process.env.ANTHROPIC_API_KEY
 await call(owner,ask,503)
 process.env.ANTHROPIC_API_KEY='mock'
 let requests=0,scans=0,audits=0,omitted
 global.fetch=async(url,opts)=>{
   assert.equal(url,'https://api.anthropic.com/v1/messages')
   const payload=JSON.parse(opts.body)
   assert.equal(payload.model,'claude-fable-5-2')
   assert.equal(payload.max_tokens,16384)
   assert.equal(payload.output_config.effort,requests!==1?'high':'xhigh')
   const prompt=payload.system
   assert(prompt.includes('한 문장에 한 가지 생각'))
   assert(prompt.includes('정답, 오류, 완성품'))
   const input=JSON.parse(payload.messages[0].content)
   const send=a=>Response.json({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(a)}]})
   const required=payload.output_config.format.schema.required
   if(required.includes('coverage')){
     scans++
     assert(!input.대표기준)
     const ids=Object.keys(input)
     omitted=ids.at(-1)
     return send({coverage:Object.fromEntries(ids.map(k=>[k,k.startsWith('W')?{start:'시작',exchange:'주고받은 내용',shift:'변화',limit:'범위'}:'자료별 해석'])),hypothesis:'FIRST_ONLY',alternative:'다른 관점',contrast:'차이',omit:[omitted]})
   }
   if(required.includes('independent')){
     audits++
     assert(!input[omitted]&&!input.대표기준&&!JSON.stringify(input).includes('FIRST_ONLY'))
     return send({independent:'독립 해석',challenge:'검토',missing:'한계',transfer:'적용'})
   }
   assert.equal(input.첫검토.hypothesis,'FIRST_ONLY')
   assert.equal(input.독립검토.independent,'독립 해석')
   assert(!required.includes('application'))
   assert(prompt.includes(requests!==1?'개인에게 답합니다':'대표에게 팀의 AI 활용'))
   assert(prompt.includes('행동 횟수, 점수 합산'))
   const scenes={verdict:requests===1?'보류':'A',counter:'반대 근거',reason:'01에서 전제 검증',boundary:'판단 범위',styles:{frame:'목적부터 설정',steer:'실행 위임',learn:'기준 유지'},axisGrades:{frame:{grade:'A',why:'목표'},steer:{grade:'B',why:'선택'},learn:{grade:'보류',why:'미확인'}}}
   assert(prompt.includes('실측 평균이 아닙니다')&&prompt.includes('다른 사람의 대화에 그대로'))
   scenes.fairness='업무 조건'
   scenes.criteria=Object.fromEntries(['definition','leverage','selection','expansion','control'].map(k=>[k,'근거']))
   if(input.대표기준){
     assert.deepEqual(input.대표기준,{frame:'목적부터 설정',steer:'실행 위임',learn:'기준 유지'})
     assert(!payload.messages[0].content.includes('private baseline'))
     assert(payload.output_config.format.schema.required.includes('relative'))
     assert(prompt.includes('대표는 정답이나 상한선이 아닙니다'))
     scenes.relative={axis:'steer',insight:'두 대화에서 AI가 맡은 일을 바꿨어요.'}
   }
   const records=Object.entries(input.자료).filter(([k])=>k.startsWith('W')).map(([,v])=>v)
   if(requests!==1)for(let i=1;i<=(records[0]?.장면?1:records.length);i++){
     assert(payload.output_config.format.schema.required.includes('session'+i))
     scenes['session'+i]={anchors:[records[i-1].장면?'1-1':String(i)],connections:[],reading:'흐름 '+i}
   }
   const limited=requests===1
   if(limited)for(const v of Object.values(scenes.axisGrades))v.grade='보류'
   Object.assign(scenes,{support:Object.keys(input.자료),mode:limited?'limited':'experiment',tradeoff:'비용',history:'누적 비교',resilience:'제외 후 판단',transfer:limited?[]:Object.keys(input.자료).filter(k=>k.startsWith("W")).slice(0,2).map(source=>({source,change:source+'에서의 변화'})),ask:limited?'':'질문'})
   requests++
   return Response.json({stop_reason:'end_turn',content:[{type:'thinking'},{type:'text',text:JSON.stringify({...scenes,pattern:'선택',evidence:'실제 사례',risk:'위험',check:limited?'':'확인'})}]})
 }
 await call(other,ask,403)
 await call(user,{...ask,id:'team'},403)
 await call(owner,{...ask,hash:'stale'},409)
 conflicts=1
 await call(owner,ask)
 await call(owner,ask)
 assert.equal(requests,1);assert.equal(scans,1);assert.equal(audits,1)
 assert.equal((await call(user,load)).rows[0].claude.answer.ask,'질문')
 assert(!JSON.stringify(await call(sessions[1].cookie,load)).includes('실제 사례'))
 await call(owner,{op:'review',id,cases,rev:0,note:'첫 검토'})
 const team=await call(owner,{op:'claudePreview',id:'team'})
 const output=await call(owner,{op:'claudeRun',id:'team',hash:team.hash})
 assert.equal(output.teamReport.count,1)
 assert.equal(requests,2)
 assert(!(await call(user,load)).teamReport)
 assert(!(await call(owner,{op:'review',id,cases,rev:1,note:'다시 검토'})).teamReport)
 const previewSelf=await call(user,{op:'claudePreview',id})
 const own={op:'claudeRun',id,hash:previewSelf.hash,previous:previewSelf.previous}
 const good=global.fetch
 global.fetch=async()=>Response.json({},{status:429})
 await call(user,own,502)
 assert.equal((await call(user,load)).rows[0].selfUsed,false)
 let release,started
 const gate=new Promise(resolve=>{release=resolve})
 const ready=new Promise(resolve=>{started=resolve})
 global.fetch=async(...args)=>{started();await gate;return good(...args)}
 const running=call(user,own)
 await ready
 await call(first[0].cookie,own,409)
 await call(owner,own,409)
 conflicts=1
 release()
 const saved=await running
 assert(saved.rows[0].selfUsed)
 assert.equal(saved.rows.length,1)
 assert.equal(requests,3)
 await call(user,own,409)
 await call(user,{op:'claudePreview',id},409)
 global.fetch=good
 for(let j=0;j<2;j++){
   const v=await call(owner,{op:'claudePreview',id})
   assert(v.previous)
   await call(owner,{...own,previous:v.previous})
 }
 assert.equal(requests,5)
 assert((await call(user,load)).rows[0].selfUsed)
 await call(owner,{op:'review',id,cases,rev:2,note:'동일 자료 검토'})
 assert((await call(user,load)).rows[0].claude)
 const old=open(data,key)
 const account=old.users.find(u=>u.id===id)
 delete account.qualityUsed
 account.claude.version='legacy'
 data=seal(old,key)
 assert((await call(user,load)).rows[0].awaitingReference)
 await call(user,own,409)
 const baselineCases=cases.map(c=>({...c,task:'private baseline '+c.slot}))
 await call(user,{op:'reference',cases:baselineCases},400)
 const withRef=open(data,key);withRef.reference={id:'reference',raw:baselineCases};data=seal(withRef,key)
 await call(user,{op:'claudePreview',id:'reference'},403)
 const ref=await call(owner,{op:'claudePreview',id:'reference'})
 const job={op:'claudeRun',id:'reference',hash:ref.hash}
 await call(user,job,403)
 const result=await call(owner,job)
 assert.deepEqual(result.benchmark,['목적부터 설정','실행 위임','기준 유지'])
 assert.equal(result.reference.claude.sessions.length,3)
 assert.equal(result.reference.g,'A')
 assert.equal(result.reference.total,undefined)
 assert.deepEqual(result.reference.a,['A','B','보류'])
 assert.equal(result.reference.claude.version,require('./lib/claude').version)
 const after=await call(user,load)
 assert(!after.reference&&!JSON.stringify(after).includes('private baseline'))
 assert(!after.rows[0].selfUsed)
 const attempt=await call(user,{op:'claudePreview',id})
 const finalJob={op:'claudeRun',id,hash:attempt.hash,previous:attempt.previous}
 const compared=await call(user,finalJob)
 assert.equal(compared.rows[0].claude.relative.axis,'steer')
 assert.deepEqual(compared.rows[0].claude.relative.baseline,['목적부터 설정','실행 위임','기준 유지'])
 assert(!compared.reference)
 await call(user,finalJob,409)
 assert(!(await call(owner,{op:'claudePreview',id:'team'})).input.includes('private baseline'))
 const event={at:'시작',context:'새 흐름',cue:'초기 제안',request:'대상은 누구인가?',phrase:'무엇을 보려는가',link:'새 요청',reply:'NEVER SEND'}
 const fragment={format:'trace2',slot:1,role:'main',task:'기획',scope:'현재 창',samples:[event]}
 const history={s:'현재 범위',x:[['M','예전 상황','관찰 기록','']]}
 const paired={...fragment,role:'other',task:'운영',samples:[{...event,turns:[['U','다른 일'],['A','첫 응답'],['U','후속 질문']]}]}
 const refreshed=[{format:'trace2',slot:1,sources:[fragment,paired],history}]
 const prior=open(data,key)
 delete prior.releasedAt
 prior.reference.claude.version=require('./lib/claude').flowVersion
 data=seal(prior,key)
 await call(user,{op:'replace',cases:refreshed,rev:3},400)
 await call(owner,{op:'replace',cases,rev:0},400)
 await call(owner,{op:'replace',cases:refreshed.slice(1),rev:0},400)
 const ticket=async cookie=>{const {h,w}= (await call(cookie,load)).forms;return {h,w}}
 const auth=await ticket(owner)
 await call(owner,{op:'replace',cases:refreshed,rev:0},400)
 const staged=await call(owner,{op:'replace',...auth,allowPhrases:true,cases:refreshed,rev:0})
 assert.equal(staged.reference.g,'A');assert(staged.reference.pendingCases)
 assert(!JSON.stringify(await call(user,load)).includes('새 흐름'))
 const next=await call(owner,{op:'claudePreview',id:'reference'})
 assert(!next.limited)
 const sameWork=structuredClone(open(data,key))
 sameWork.reference.pendingCases[0].sources[1].role='branch'
 assert.deepEqual(require('./lib/claude').source(sameWork,'reference').comparable,['W1'])
 assert(next.input.includes('후속 질문')&&next.input.includes('첫 응답'))
 assert(next.input.includes('새 흐름')&&!next.input.includes('NEVER SEND'))
 const freshJob={op:'claudeRun',id:'reference',hash:next.hash,previous:next.previous}
 const log=console.error, diagnostics=[]
 console.error=(...args)=>diagnostics.push(args)
 try{
   for(const [expected,reply] of [
     ['HTTP-529',()=>Response.json({},{status:529})],
     ['TIMEOUT',()=>{throw new DOMException('sensitive-content','TimeoutError')}],
     ['MAX_TOKENS',()=>Response.json({stop_reason:'max_tokens'})],
     ['JSON',()=>Response.json({stop_reason:'end_turn',content:[{type:'text',text:'sensitive-content'}]})]
   ]){
     global.fetch=reply
     const failed=await call(owner,freshJob,502)
     assert(failed.error.includes(expected)&&!failed.error.includes('sensitive-content'))
     const retained=(await call(owner,load)).reference
     assert(retained.pendingCases&&retained.claude.at===next.previous)
   }
   assert(!JSON.stringify(diagnostics).includes('sensitive-content'))
 }finally{console.error=log}
 const withAnswer=mutate=>async(...args)=>{
   const body=await (await good(...args)).json()
   const item=body.content.find(x=>x.type==='text'),a=JSON.parse(item.text)
   mutate(a);item.text=JSON.stringify(a)
   return Response.json(body)
 }
 global.fetch=good
 const firstStage=await call(owner,{...freshJob,step:0})
 assert.equal(firstStage.nextStage,1)
 await call(owner,{...freshJob,step:0},409)
 const replay=await call(owner,{op:'claudePreview',id:'reference'})
 assert.equal(replay.step,1)
 assert(!JSON.stringify(await call(owner,load)).includes('FIRST_ONLY'))
 const secondStage=await call(owner,{...freshJob,step:1})
 assert.equal(secondStage.nextStage,2)
 const finish={...freshJob,step:2},beforeRetry=[scans,audits]
 assert.equal(require('./vercel.json').functions['api/team.js'].maxDuration,300)
 const nativeTimeout=AbortSignal.timeout
 let timeoutMs,attempts=0
 AbortSignal.timeout=ms=>{timeoutMs=ms;return nativeTimeout(ms)}
 try{
   global.fetch=async()=>{attempts++;return {ok:true,json:async()=>{throw new DOMException('body','AbortError')}}}
   const expired=await call(owner,finish,502)
   assert(expired.error.includes('3단계')&&expired.error.includes('TIMEOUT'))
   assert(timeoutMs>250000&&timeoutMs<=270000)
   assert.equal(attempts,1)
   const resume=await call(owner,{op:'claudePreview',id:'reference'})
   assert.equal(resume.step,2)
   assert.equal(resume.previous,next.previous)
   assert.equal(resume.hash,next.hash)
   console.log('PASS final timeout preserves both checkpoints without automatic billing retry')
 }finally{AbortSignal.timeout=nativeTimeout}
 global.fetch=withAnswer(a=>{a.support=['W1']})
 assert((await call(owner,finish,502)).error.includes('UNSUPPORTED'))
 global.fetch=withAnswer(a=>{a.support=['W1','H99']})
 assert((await call(owner,finish,502)).error.includes('ANCHOR'))
 global.fetch=withAnswer(a=>{a.transfer[1]=a.transfer[0]})
 assert((await call(owner,finish,502)).error.includes('APPLICATION'))
 global.fetch=withAnswer(a=>{a.criteria.control='';a.axisGrades.learn.why=''})
 const renewed=await call(owner,finish)
 assert.deepEqual(beforeRetry,[scans,audits])
 console.log('PASS isolated audit, stage replay protection, single-source rejection and checkpoint recovery')
 global.fetch=good
 assert.equal(renewed.reference.claude.evaluation.criteria.control,'미확인')
 console.log('PASS provider diagnostics, privacy, evidence validation and retry')
 const priorState=structuredClone(open(data,key))
 priorState.reference.raw[0].sources.pop()
 priorState.reference.claude.version=require('./lib/claude').priorReport
 const pilotView=require('./lib/core').run(priorState,load,priorState.supervisor).out
 assert(pilotView.reference.canReplace&&pilotView.reference.g==='A'&&pilotView.forms.work.includes('Protocol B8'))
 assert(!renewed.reference.pendingCases&&!renewed.reference.canReplace)
 assert.equal(renewed.reference.cases[0].format,'trace2')
 assert.equal(renewed.reference.claude.sessions[0].anchors[0],'1-1')
 assert(next.input.includes(event.phrase))
 assert.equal(renewed.reference.claude.evaluation.criteria.definition,'근거')
 await call(owner,{op:'replace',cases:refreshed,rev:1},400)
 const alt=sessions[2].cookie
 const make=(request)=>[{...refreshed[0],sources:[{...fragment,samples:[{...event,request}]},{...paired,samples:[{...paired.samples[0],turns:[['U',request+'별도'],['A','답'],['U','다시']]}]}]}]
 const token=await ticket(other), foreign=await ticket(alt)
 assert(!JSON.stringify(await call(other,load)).includes('priorities'))
 await call(other,{op:'submit',...foreign,cases:make('기록 B'.repeat(16))},400)
 await call(other,{op:'submit',...token,cases:[{...refreshed[0],history:undefined}]},400)
 const receipt=await call(other,{op:'submit',...token,cases:make('기록 B'.repeat(16))})
 assert(receipt.locked&&receipt.rows[0].submitted&&!receipt.guide&&!receipt.forms)
 assert(!receipt.rows[0].cases&&!receipt.rows[0].claude)
 await call(other,{op:'submit',...token,cases:make('수정')},400)
 await call(alt,{op:'submit',...foreign,cases:make('기록 B'.repeat(16))},400)
 const staffId=receipt.rows[0].id
 const pr=await call(other,{op:'claudePreview',id:staffId})
 assert(!pr.input)
 const blindResult=await call(other,{op:'claudeRun',id:staffId,hash:pr.hash,previous:0})
 assert(blindResult.rows[0].done&&!blindResult.rows[0].claude&&!blindResult.rows[0].g)
 const record=(await call(owner,load)).rows.find(v=>v.id===staffId)
 assert.equal(record.g,'A')
 assert(!record.cases[0].sources[0].samples[0].phrase)
 assert(!JSON.stringify(await call(other,load)).includes('실제 사례'))
 await call(other,{op:'release'},400)
 await call(owner,{op:'release'})
 const published=await call(other,load)
 assert.equal(published.rows.length,1)
 assert(published.guide&&published.rows[0].g==='A')
 await call(alt,{op:'submit',...foreign,cases:make('마감 후')},400)
 console.log('PASS sealed intake, duplicate protection, private results and release')
 console.log('PASS private resubmission, previous grade retention, failed retry and promotion')
 console.log('PASS private supervisor baseline, 3 independent sessions and one legacy retry')
 console.log('PASS staff self-service, one saved run, failed retry, parallel lock and unrestricted supervisor reruns')
 console.log('PASS mock Claude access, redaction, retries, caching and report invalidation')
 console.log('PASS login, identity, registration, cookies, revocation, mock private storage')
})()
