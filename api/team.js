const {source,generate}=require('../lib/claude')
const { get, put, head } = require('@vercel/blob')
const { pilot, current, run, seal, open, ready:referenceReady, promote, canAnalyze } = require('../lib/core')
const { auth, fresh } = require('../lib/auth')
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
module.exports = async(req,res) => {
  res.setHeader('Cache-Control','private, no-store')
  const { DATA_KEY,BLOB_READ_WRITE_TOKEN,VERCEL_ENV }=process.env
  if(!process.env.SUPERVISOR_NAME||!process.env.SUPERVISOR_EMAIL?.endsWith('@from.co.kr')||VERCEL_ENV==='preview'||!BLOB_READ_WRITE_TOKEN||!/^[0-9a-f]{64}$/.test(DATA_KEY))
    return res.status(503).json({error:'운영 환경 설정을 확인하세요.'})
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!=='https://'+req.headers.host||!req.body||JSON.stringify(req.body).length>90000)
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
      if(result.user&&['claudePreview','claudeRun'].includes(req.body.op)){
        const admin=result.user===db.supervisor
        if(!admin&&(req.body.id!==result.user.id||!result.user.raw))
          return res.status(403).json({error:'본인이 제출한 업무만 분석할 수 있습니다.'})
        const src=source(db,req.body.id),target=src.target
        const previous=target.claude?.at||0
        if(job){
          if(target.busy?.id!==job)return res.status(409).json({error:'분석 요청이 변경됐습니다. 새로고침해 주세요.'})
          delete target.busy
          if(failure)result={write:true,status:502,out:{error:failure}}
          else if(generated.hash!==src.hash)result={write:true,status:409,out:{error:'분석 중 자료가 변경됐습니다. 다시 확인해 주세요.'}}
          else{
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
          if(expiry<=Date.now()+210000)return res.status(401).json({error:'분석 전에 다시 로그인해 주세요.'})
          const ready=!!process.env.ANTHROPIC_API_KEY?.trim()
          if(req.body.op==='claudePreview')return res.status(200).json({input:!db.releasedAt&&!pilot(db,result.user)?undefined:src.input,hash:src.hash,count:src.count,works:src.works,ready,previous})
          if(req.body.hash!==src.hash)return res.status(409).json({error:'기록이 달라졌습니다. 전송 내용을 다시 확인하세요.'})
          // An explicit rerun must name the report shown in the user's preview.
          if((req.body.previous??0)!==previous){
            if(target.claude?.hash===src.hash)return res.status(200).json(run(db,{op:'load'},result.user).out)
            return res.status(409).json({error:'이전 결과가 변경됐습니다. 새로고침해 주세요.'})
          }
          if(!ready)return res.status(503).json({error:'분석 설정을 확인해 주세요.'})
          target.busy={id:require('node:crypto').randomUUID(),until:Date.now()+210000}
          start=src
          result={write:true}
        }
      }else if(result.user)result=run(db,req.body,result.user)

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
      if(start){
        job=start.target.busy.id
        try{generated=await generate(start)}catch(e){
          failure=({401:'API 키를 확인하세요.',403:'Claude Fable 5.2 사용 권한을 확인하세요.',429:'Claude 요청 한도에 도달했습니다.',400:'API 잔액과 요청 설정을 확인하세요.'})[e.provider]||'Claude 분석에 실패했습니다. 기존 결과와 남은 횟수는 유지됩니다.'
        }
        i=-1
        continue
      }
      if(result.cookie!==undefined)res.setHeader('Set-Cookie','__Host-from='+result.cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(result.cookie?7200:0))
      return res.status(result.status||200).json(result.out)
    }
    return res.status(409).json({error:'다른 변경과 겹쳤습니다. 다시 시도해 주세요. [conflict]'})
  }catch(e){
    if(e.message==='invalid')return res.status(400).json({error:'입력 내용, 중복 등록 또는 권한을 확인해 주세요.'})
    console.error('team request failed',stage,e.constructor.name)
    return res.status(503).json({error:messages[stage]+' ['+stage+']'})
  }
}
