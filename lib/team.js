const {source,generate}=require('../lib/claude')
const { get, put, head } = require('@vercel/blob')
const { pilot, current, run, seal, open, ready:referenceReady, promote, canAnalyze } = require('../lib/core')
const { auth, fresh } = require('../lib/auth')
const leaseMs=310000
const path = 'team/direction-v4.bin'
const tag = value => String(value || '').trim().replace(/^W\//, '').replace(/^"([^"]+)"$/, '$1')
const pause = i => new Promise(resolve => setTimeout(resolve, 50 + Math.random()*Math.min(1600,100*2**i)))
function conflict(e) {
  return /PreconditionFailed|ETag mismatch|already exists|precondition failed/i.test([e.name,e.constructor.name,e.message].join(' '))
}
const messages = {
  read:'저장소에 연결하지 못했습니다.',
  decode:'저장된 계정 정보를 열지 못했습니다.',
  auth:'로그인 처리 중 오류가 발생했습니다.',
  action:'요청을 처리하지 못했습니다.',
  version:'최신 저장 버전을 확인하지 못했습니다.',
  save:'변경 내용을 저장하지 못했습니다.'
}
function analysisError(e,job,step,elapsedMs){
 const status=Number(e.provider)||0
 const messages={
   400:'Claude가 요청을 거절했습니다. 요청 설정과 API 잔액을 확인해 주세요.',
   401:'Claude API 키를 확인해 주세요.',403:'Claude 모델 사용 권한을 확인해 주세요.',
   404:'요청한 Claude 모델을 찾을 수 없습니다.',413:'전송할 자료가 너무 큽니다.',
   429:'Claude 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
   500:'Claude 서비스에 오류가 발생했습니다.',504:'Claude 서비스에서 응답 시간이 초과됐습니다.',
   529:'Claude 서비스가 혼잡합니다. 잠시 후 다시 시도해 주세요.',
   timeout:'Claude가 제한 시간 내에 응답하지 않았습니다.',
   network:'Claude에 연결하지 못했습니다.',refusal:'Claude가 이 자료의 분석을 거절했습니다.',
   max_tokens:'Claude가 분석을 끝내기 전에 응답 길이 한도에 도달했습니다.',
   model_context_window_exceeded:'자료가 Claude의 입력 한도를 넘었습니다.',
   incomplete:'Claude 응답이 중간에 끊겼습니다.',json:'Claude 응답을 읽을 수 없습니다.',
   anchor:'평가 근거가 제출한 기록과 일치하지 않습니다.',edge:'대화 연결 정보가 제출 기록과 다릅니다.',
   context:'Claude의 대화 분석에 필요한 근거가 빠졌습니다.'
 }
 const validation=['application','format','verdict','fairness','criteria','dimension','unsupported','team sample','comparison']
 const code=status?'HTTP-'+status:(Object.hasOwn(messages,e.message)||validation.includes(e.message)?e.message:'internal')
 const ref=job.slice(0,8)
 console.error('analysis_failed',{ref,code,step:step+1,elapsedMs,providerRequest:/^[a-zA-Z0-9_-]{1,100}$/.test(e.requestId||'')?e.requestId:undefined})
 const reason=messages[status||code]||(status?'Claude 서비스가 요청을 처리하지 못했습니다.':validation.includes(code)?'Claude의 평가 내용이 불완전해 저장하지 않았습니다.':'분석 결과를 처리하지 못했습니다.')
 return (step+1)+'단계에서 중단됐습니다. '+reason+(step?' 앞서 완료한 단계는 저장됐습니다.':'')+' 기존 결과와 분석 기회는 유지됩니다. ['+code.toUpperCase()+' / '+ref+']'
}
module.exports = async(req,res) => {
  const startedAt=Date.now()
  res.setHeader('Cache-Control','private, no-store')
  const { DATA_KEY,BLOB_READ_WRITE_TOKEN,VERCEL_ENV }=process.env
  if(!process.env.SUPERVISOR_NAME||!process.env.SUPERVISOR_EMAIL?.endsWith('@from.co.kr')||VERCEL_ENV==='preview'||!BLOB_READ_WRITE_TOKEN||!/^[0-9a-f]{64}$/.test(DATA_KEY))
    return res.status(503).json({error:'운영 환경 설정을 확인하세요.'})
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!=='https://'+req.headers.host||!req.body||JSON.stringify(req.body).length>180000)
    return res.status(403).json({error:'잘못된 요청입니다.'})
  const key=Buffer.from(DATA_KEY,'hex')
  const sid=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-from=([a-f0-9]{64}|s1\.[a-f0-9]{32}\.\d{13}\.[a-f0-9]{64})(?:;|$)/)?.[1]
  let stage='read'
  // Cache only a successful activation within this request, never across accounts.
  let pending,generated,job,failure
  try {
    for(let i=0;i<10;i++){
      if(i)await pause(i-1)
      stage='read'
      const r=await get(path,{access:'private',useCache:false})
      if(r&&!r.stream)throw Error('no stream')
      const raw=r&&Buffer.from(await new Response(r.stream).arrayBuffer())
      stage='decode'
      const db=r?open(raw,key):fresh()
      stage='auth'
      let result
      if(pending){
        const account=[db.supervisor,...db.users].find(u=>u.id===pending.id)
        if(!account||JSON.stringify(account)!==pending.before||Date.now()>=pending.expiry)
          return res.status(409).json({error:'계정 또는 등록 코드가 변경됐습니다. 다시 확인해 주세요.'})
        if(account===db.supervisor)db.supervisor=pending.account
        else db.users[db.users.indexOf(account)]=pending.account
        result=pending.result
      }else{
        result=await auth(db,req.body,sid,process.env.SETUP_CODE===DATA_KEY?null:process.env.SETUP_CODE)
        if(result.activation)pending={...result.activation,result}
      }
      stage='action'
      let start
      if(result.user&&typeof req.body.op==='string'&&req.body.op.startsWith('book')){
        if(req.body.op==='bookAnalyze'&&!job&&(sid.startsWith('s1.')?Number(sid.split('.')[2]):result.user.session?.expiry)<=Date.now()+leaseMs)
          return res.status(401).json({error:'다시 로그인하고 분석을 이어가세요.'})
        result=await require('../lib/book').handle(db,result.user,req.body,key,job,generated)
        start=result.start
      }else if(result.user&&db.book&&(req.body.op==='add'||(req.body.op==='toggle'&&!req.body.disabled&&!db.book.ids.includes(req.body.id)))){
        return res.status(409).json({error:'참여 명단이 확정되었습니다.'})
      }else if(result.user&&['claudePreview','claudeRun'].includes(req.body.op)){
        const admin=result.user===db.supervisor
        if(!admin&&(req.body.id!==result.user.id||!result.user.raw))
          return res.status(403).json({error:'본인이 제출한 업무만 분석할 수 있습니다.'})
        const src=source(db,req.body.id),target=src.target
        const previous=target.claude?.at||0
        const parts=target.inProgress?.hash===src.hash&&target.inProgress.previous===previous?target.inProgress.parts:[]
        if(job){
          if(target.busy?.id!==job)return res.status(409).json({error:'분석 요청이 변경됐습니다. 새로고침해 주세요.'})
          delete target.busy
          if(failure)result={write:true,status:502,out:{error:failure}}
          else if(generated.hash!==src.hash)result={write:true,status:409,out:{error:'분석 중 자료가 변경됐습니다. 다시 확인해 주세요.'}}
          else if(generated.part){
            target.inProgress={hash:src.hash,previous,parts:[...parts,generated.part]}
            result={write:true,out:{nextStage:parts.length+1}}
          }else{
            delete target.inProgress
            const replacement=!!target.pendingCases
            if(!src.team)promote(target)
            target.claude=generated
            if(!admin||(replacement&&!src.team&&target!==db.reference)){target.selfUsed=true;target.qualityUsed=true}
            result={...run(db,{op:'load'},result.user),write:true}
          }
        }else{
          if(!src.team&&target!==db.reference&&target.pendingCases&&!current(target.pendingCases)&&!referenceReady(db))return res.status(409).json({error:'새 제출 내용은 저장했습니다. 대표의 새 기준 평가가 끝나면 분석할 수 있습니다.'})
          if(!admin&&!canAnalyze(db,target))return res.status(409).json({error:'다시 분석할 수 있는 1회를 사용했습니다. 새로고침하면 결과를 볼 수 있습니다.'})
          if(target.busy?.until>Date.now())return res.status(409).json({error:'이미 분석 중입니다. 잠시 후 새로고침해 주세요.'})
          // Require enough session time for the provider call and the final write.
          const expiry=sid.startsWith('s1.')?Number(sid.split('.')[2]):result.user.session?.expiry
          if(expiry<=Date.now()+leaseMs)return res.status(401).json({error:'분석 전에 다시 로그인해 주세요.'})
          const ready=!!process.env.ANTHROPIC_API_KEY?.trim()
          if(req.body.op==='claudePreview')return res.status(200).json({input:!db.releasedAt&&!pilot(db,result.user)?undefined:src.input,hash:src.hash,count:src.count,works:src.works,ready,previous,limited:src.comparable.length<2,step:parts.length})
          if(req.body.hash!==src.hash)return res.status(409).json({error:'기록이 달라졌습니다. 전송 내용을 다시 확인하세요.'})
          // An explicit rerun must name the report shown in the user's preview.
          if((req.body.previous??0)!==previous){
            if(target.claude?.hash===src.hash)return res.status(200).json(run(db,{op:'load'},result.user).out)
            return res.status(409).json({error:'이전 결과가 변경됐습니다. 새로고침해 주세요.'})
          }
          if(req.body.step!==parts.length)return res.status(409).json({error:'분석 단계가 바뀌었습니다. 화면을 새로고침한 뒤 이어서 진행해 주세요.'})
          if(!ready)return res.status(503).json({error:'분석 설정을 확인해 주세요.'})
          target.busy={id:require('node:crypto').randomUUID(),until:Date.now()+leaseMs}
          start={...src,parts}
          result={write:true}
        }
      }else if(result.user){
        result=run(db,req.body,result.user)
        if(['add','reset','toggle'].includes(req.body.op))result.out={activation:result.out.activation}
      }

      if(result.write){
        let expected
        if(r){
          stage='version'
          const meta=await head(path)
          if(!tag(meta.etag))throw Error('missing version')
          if(!tag(r.blob.etag)||tag(meta.etag)!==tag(r.blob.etag)){
            // Confirm the exact bytes after HEAD before using its version for CAS.
            const again=await get(path,{access:'private',useCache:false})
            if(!again?.stream||!raw.equals(Buffer.from(await new Response(again.stream).arrayBuffer())))continue
          }
          expected=meta.etag
        }
        stage='save'
        try{
          await put(path,seal(db,key),{access:'private',addRandomSuffix:false,allowOverwrite:!!r,...(r?{ifMatch:expected}:{})})
        } catch(e){
          if(conflict(e))continue
          throw e
        }
      }
      // Only the request that committed this lease may make a paid call.
      if(start?.kind){
        job=start.job
        try{generated=await require('../lib/book').compute(start,key)}catch(e){generated={failure:require('./book').errorCode(e)};console.error('book_analysis',start.kind,generated.failure)}
        i=-1
        continue
      }
      if(start){
        job=start.target.busy.id
        try{generated=await generate(start,start.parts,startedAt+270000)}catch(e){
          failure=analysisError(e,job,start.parts.length,Date.now()-startedAt)

        }
        i=-1
        continue
      }
      if(result.cookie!==undefined)res.setHeader('Set-Cookie','__Host-from='+result.cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(result.cookie?7200:0))
      return res.status(result.status||200).json(result.out)
    }
    return res.status(409).json({error:'다른 변경과 겹쳤습니다. 다시 시도해 주세요. [conflict]'})
  }catch(e){
    if(e.safe)return res.status(e.status).json({error:e.safe})
    if(e.message==='invalid')return res.status(400).json({error:'입력 내용, 중복 등록 또는 권한을 확인해 주세요.'})
    console.error('team request failed',stage,e.constructor.name)
    return res.status(503).json({error:messages[stage]+' ['+stage+']'})
  }
}
