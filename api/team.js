const {get,put}=require('@vercel/blob'),{run,seal,open}=require('../lib/core'),{auth,fresh}=require('../lib/auth')
const path='team/direction-v4.bin'
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 const {DATA_KEY,BLOB_READ_WRITE_TOKEN,VERCEL_ENV}=process.env
 if(!process.env.SUPERVISOR_NAME||!process.env.SUPERVISOR_EMAIL?.endsWith('@from.co.kr')||VERCEL_ENV==='preview'||!BLOB_READ_WRITE_TOKEN||!/^[0-9a-f]{64}$/.test(DATA_KEY))return res.status(503).json({error:'운영 환경 설정을 확인하세요.'})
 if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!=='https://'+req.headers.host||!req.body||JSON.stringify(req.body).length>30000)return res.status(403).json({error:'잘못된 요청입니다.'})
 const key=Buffer.from(DATA_KEY,'hex'),sid=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-from=([a-f0-9]{64})(?:;|$)/)?.[1]
 try{
 for(let i=0;i<4;i++){
 const r=await get(path,{access:'private',useCache:false})
 if(r&&!r.blob.etag)throw Error('etag')
 const db=r?open(Buffer.from(await new Response(r.stream).arrayBuffer()),key):fresh()
 let result=await auth(db,req.body,sid,process.env.SETUP_CODE===DATA_KEY?null:process.env.SETUP_CODE)
 if(result.user)result=run(db,req.body,result.user)
 if(result.write){
 try{await put(path,seal(db,key),{access:'private',addRandomSuffix:false,allowOverwrite:!!r,...(r?{ifMatch:r.blob.etag}:{})})}
 catch(e){if(i<3&&(!r||/PreconditionFailed/.test(e.name+e.constructor.name)))continue;throw e}
 }
 if(result.cookie!==undefined)res.setHeader('Set-Cookie','__Host-from='+result.cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(result.cookie?7200:0))
 return res.status(result.status||200).json(result.out)
 }
 }catch(e){
 return res.status(409).json({error:e.message==='invalid'?'입력 내용, 중복 등록 또는 권한을 확인해 주세요.':'저장 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.'})
 }
}
