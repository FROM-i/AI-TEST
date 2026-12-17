const { get, put, head } = require('@vercel/blob')
const { run, seal, open } = require('../lib/core')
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
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!=='https://'+req.headers.host||!req.body||JSON.stringify(req.body).length>30000)
    return res.status(403).json({error:'잘못된 요청입니다.'})
  const key=Buffer.from(DATA_KEY,'hex')
  const sid=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-from=([a-f0-9]{64}|s1\.[a-f0-9]{32}\.\d{13}\.[a-f0-9]{64})(?:;|$)/)?.[1]
  let stage='read'
  // Cache only a successful activation within this request, never across accounts.
  let pending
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
      if(result.user)result=run(db,req.body,result.user)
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
