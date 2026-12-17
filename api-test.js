const assert=require('node:assert/strict'),rand=()=>require('node:crypto').randomBytes(32).toString('hex')
const setup=rand(),admin={email:'admin@from.co.kr',name:'테스트',password:rand()}
Object.assign(process.env,{SUPERVISOR_NAME:admin.name,SUPERVISOR_EMAIL:admin.email,SETUP_CODE:setup,DATA_KEY:rand(),BLOB_READ_WRITE_TOKEN:'mock',VERCEL_ENV:'production'})
let data,rev=0
require.cache[require.resolve('@vercel/blob')]={exports:{
 get:async(path,opt)=>{assert.equal(opt.access,'private');assert.equal(opt.useCache,false);return data?{stream:new Response(data).body,blob:{etag:String(rev)}}:null},
 put:async(path,buf,opt)=>{assert.equal(opt.access,'private');if(data)assert.equal(opt.ifMatch,String(rev));data=buf;rev++}
}}
const fn=require('./api/team')
async function call(cookie,body,status=200){
 let value,issued
 await fn({headers:{host:'test.local',origin:'https://test.local','content-type':'application/json',cookie},method:'POST',body},{setHeader(k,v){if(k==='Set-Cookie')issued=v},status(n){assert.equal(n,status);return this},json(v){value=v}})
 return {...value,cookie:issued}
}
;(async()=>{
 const load={op:'load'}
 await call('',load,401)
 const owner=(await call('',{...admin,op:'activate',code:setup})).cookie
 assert.match(owner,/HttpOnly; Secure; SameSite=Strict/)
 await call('',{...admin,op:'activate',code:setup},401)
 const staff={name:'직원',email:'staff@from.co.kr'},pass=rand()
 const code=(await call(owner,{...staff,op:'add'})).activation
 const reg={...staff,op:'activate',password:pass,code}
 await call('',{...reg,name:'다른 사람'},401)
 await call('',{...reg,code:'bad'},401)
 const a=(await call('',reg)).cookie
 await call('',reg,401)
 const u=(await call(a,load)).rows[0]
 assert.deepEqual(u.sample,[1,2,3])
 await call(a,{op:'reset',id:u.id},409)
 await call(a,{op:'logout'})
 await call(a,load,401)
 const b=(await call('',{...staff,password:pass,op:'login'})).cookie
 assert.equal((await call(b,load)).admin,false)
 await call(owner,{op:'reset',id:u.id})
 await call(b,load,401)
 await call('',{...staff,password:pass,op:'login'},401)
 await call(owner,{op:'toggle',id:u.id,disabled:true})
 await call('',reg,401)
 console.log('PASS login, identity, registration, cookies, revocation, mock private storage')
})()
