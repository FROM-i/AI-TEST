const c=require('node:crypto')
const boss={name:process.env.SUPERVISOR_NAME?.trim().normalize('NFC'),email:process.env.SUPERVISOR_EMAIL?.trim().toLowerCase(),id:'supervisor'}
const digest=x=>c.createHash('sha256').update(x).digest('hex')
const fresh=()=>({supervisor:{...boss},users:[],cards:[]})
function identity(data){
 const name=typeof data.name==='string'?data.name.trim().normalize('NFC'):''
 const email=typeof data.email==='string'?data.email.trim().toLowerCase():''
 if(!name||name.length>32||!(/^[a-z0-9][a-z0-9._+-]{0,63}@from\.co\.kr$/.test(email)))throw Error('invalid')
 return {email,name}
}
// Derive a per-account signing key. Password changes and sign-out revoke issued cookies.
function signature(u,payload){
 const key=c.createHmac('sha256',Buffer.from(process.env.DATA_KEY,'hex'))
  .update(JSON.stringify(['session-v1',u.id,u.password,u.authEpoch||''])).digest()
 return c.createHmac('sha256',key).update(payload).digest('hex')
}
function matches(u,token,now){
 if(!u.password)return false
 if(/^[a-f0-9]{64}$/.test(token))return u.session?.expiry>now&&u.session.hash===digest(token)
 const parts=token.match(/^(s1\.[a-f0-9]{32}\.(\d{13}))\.([a-f0-9]{64})$/)
 if(!parts||Number(parts[2])<=now||Number(parts[2])>now+7200000)return false
 return c.timingSafeEqual(Buffer.from(signature(u,parts[1]),'hex'),Buffer.from(parts[3],'hex'))
}
function revoke(u){delete u.session;u.authEpoch=c.randomBytes(16).toString('hex')}
function issue(u,now=Date.now()){
 const code=c.randomBytes(16).toString('hex')
 revoke(u);delete u.password;delete u.salt;delete u.blocked;delete u.fail
 u.activation={hash:digest(code),expiry:now+86400000}
 return code
}
function passwordHash(p,salt){
 return new Promise((resolve,reject)=>c.scrypt(p,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024},(e,b)=>e?reject(e):resolve(b.toString('hex'))))
}
async function auth(db,b,session,setup,now=Date.now()){
 const all=[db.supervisor,...db.users].filter(x=>!x.disabled)
 if(['activate','login'].includes(b.op)){
 const {name,email}=identity(b),u=all.find(x=>x.name===name&&x.email===email)
 const failed={out:{error:'등록 정보와 입력 내용을 확인해 주세요. 15분 안에 5회 실패하면 15분간 로그인이 제한됩니다.'},status:401}
 if(!u||u.blocked>now||typeof b.password!=='string'||b.password.length<12||b.password.length>128)return failed
 let valid=false,activation
 if(b.op==='activate'&&!u.password&&typeof b.code==='string'){
 const check=u===db.supervisor?(/^[a-f0-9]{64}$/.test(setup||'')?digest(setup):null):u.activation?.expiry>now?u.activation.hash:null
 if(check&&c.timingSafeEqual(Buffer.from(check,'hex'),Buffer.from(digest(b.code.trim()),'hex'))){
 activation={id:u.id,before:JSON.stringify(u),expiry:u.activation?.expiry??Infinity,account:u}
 u.salt=c.randomBytes(16).toString('hex');u.password=await passwordHash(b.password,u.salt)
 delete u.activation;valid=true
 }
 }else if(b.op==='login'&&u.password){
 valid=c.timingSafeEqual(Buffer.from(u.password,'hex'),Buffer.from(await passwordHash(b.password,u.salt),'hex'))
 }
 if(!valid){
 if(!(u.failureUntil>now)){u.fail=0;u.failureUntil=now+900000}
 u.fail++;if(u.fail>=5){u.blocked=now+900000;u.fail=0}
 return {...failed,write:true}
 }
 const write=b.op==='activate'
 if(write){delete u.fail;delete u.blocked;delete u.failureUntil}
 const payload='s1.'+c.randomBytes(16).toString('hex')+'.'+(now+7200000)
 return {write,activation,out:{verified:true},cookie:payload+'.'+signature(u,payload)}
 }
 const user=session&&all.find(x=>matches(x,session,now))
 if(b.op==='logout'){if(user)revoke(user);return {write:!!user,out:{},cookie:''}}
 if(!user)return {status:401,out:{error:'로그인이 필요합니다.'}}
 return {user}
}
module.exports={auth,fresh,identity,boss,issue,revoke}
