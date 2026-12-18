const demo=false,$=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let replacing=null
let blind=false,state,step=0,draft=[],active=0,screen='work',timer
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',4200)}
function bind(id,fn){if($(id))$(id).onclick=fn}
function scene(){return '<div class="space"><canvas tabindex="0" aria-label="AI 대화 그래픽. 드래그 또는 방향키로 회전"></canvas><div class="vizbar"><button id="pause">회전</button><button id="resetView">↺ 처음 시점</button></div></div>'}
const controls=html=>html?'<div class="inlineActions">'+html+'</div>':''
function sheet(left,center,right,actions=''){
 return '<div class="workspace"><aside class="rail">'+left+'</aside><section class="editor"><div class="paper">'+center+controls(actions)+'</div></section><aside class="output">'+right+'</aside></div>'
}
const caption=(title,sub='')=>'<div class="row caption"><h2>'+title+'</h2><small>'+sub+'</small></div>'
const lineItem=(num,label,content)=>'<div class="lineItem"><b><i>'+num+'</i> '+label+'</b><div>'+content+'</div></div>'
const actionInfo=(n,unit,copy)=>'<div class="amount"><strong>'+n+'</strong>'+unit+'</div><small>'+copy+'</small>'
async function request(data){
 let r=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const v=await r.json().catch(()=>{throw Object.assign(Error('응답을 확인하지 못했습니다. 다시 실행하기 전에 새로고침해서 분석 상태를 확인해 주세요.'),{status:r.status})})
 if(!r.ok)throw Object.assign(Error(v.error||'잠시 후 다시 시도해 주세요.'),{status:r.status})
 return v
}
async function logout(){try{await request({op:'logout'});location.replace('/')}catch{toast('로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.')}}
function login(first=false){
 screen='login';replacing=null;state=null;draft=[];step=active=0;$('nav').innerHTML=''
 const field=(id,label,attr)=>'<input id="'+id+'" aria-label="'+label+'" placeholder="'+label+'" '+attr+' required>'
 $('root').innerHTML='<div class="cover"><h1><span>THE FROM</span><br>AI 생활백서</h1>'+
   '<form id="entry"><div role="group" aria-label="로그인 또는 가입">'+
   '<button type="button" id="signin" aria-pressed="'+!first+'">로그인</button>'+
   '<button type="button" id="join" aria-pressed="'+first+'">가입</button></div>'+
   field('person','이름','autocomplete="name" maxlength="32"')+
   field('mail','사내 이메일','type="email" autocomplete="username"')+
   (first?field('activation','일회용 등록 코드','autocomplete="off"'):'')+
   field('pw',first?'새 비밀번호 · 12자 이상':'비밀번호','type="password" autocomplete="'+(first?'new-password':'current-password')+'" minlength="12" maxlength="128"')+
   (first?field('again','비밀번호 확인','type="password" autocomplete="new-password" maxlength="128"'):'')+
   '<button id="enter">'+(first?'가입':'로그인')+' →</button><div id="issue" role="alert"></div></form></div>'
 bind('signin',()=>{if(first)login(false)})
 bind('join',()=>{if(!first)login(true)})
 $('entry').onsubmit=async e=>{
 e.preventDefault()
 if(first&&$('again').value!==$('pw').value){$('issue').textContent='비밀번호가 서로 다릅니다.';return}
 $('issue').textContent='';$('enter').disabled=true
 try{await request({op:first?'activate':'login',email:$('mail').value,name:$('person').value,password:$('pw').value,code:$('activation')?.value});await go(0)}
 catch(e){$('issue').textContent=e.message}
 finally{if($('enter'))$('enter').disabled=false}
 }
}
let page=0,team,working=false
const btn=(id,t,cls='cta')=>'<button id="'+id+'" class="'+cls+'">'+t+'</button>'
const block=(h,t)=>'<section class="wbblock"><h3>'+esc(h)+'</h3><p>'+esc(t)+'</p></section>'
const title=(k,t)=>'<div class="heading"><small>'+esc(k)+'</small><h1>'+t+'</h1></div>'
const bands={S:'가장 가까움',A:'가까움',B:'일부 일치',C:'차이가 큼',D:'가장 멂',보류:'관찰 근거 부족'}
const explain='<p>거리 등급은 THE FROM이 지향하는 AI 사용 방식과 얼마나 가까운지 보여줍니다. 업무 실력이나 인사 평가와는 무관합니다.</p>'
const release=()=>caption('내 결과')+block('01　미션 완료 후','AI 사용 페르소나와 두 미션에서 나타난 사용 패턴을 바로 확인하세요.')+block('02　통합 분석 후','회사 방향과의 거리, 이미 충분한 점과 보완할 점, 나만의 생활 지침 네 가지를 공개합니다.')+explain
const steps=()=>caption('두 가지 미션',state.runs.filter(x=>x.closed).length+' / 2')+state.missions.map((m,i)=>'<div class="step '+(i===state.runs.filter(x=>x.closed).length?'here':'')+'"><i>0'+(i+1)+'</i><span>'+esc(m.title)+'</span><small>'+(state.runs[i]?.closed?'완료':state.runs[i]?'진행 중':'대기')+'</small></div>').join('')+'<p>대화는 자동으로 저장됩니다. 잠시 자리를 비워도 이어갈 수 있어요.</p>'
const chat=r=>r.messages.map(m=>'<div class="turn '+m.role+'"><small>'+({user:'나',ai:'AI',event:'새 소식'})[m.role]+'</small><div>'+esc(m.text)+'</div></div>').join('')
function nav(){
 $('nav').innerHTML='<div class="flow">'+['홈','미션','내 결과',...state.admin?['참여 현황','통합 분석']:[]].map((v,i)=>'<button id="tab'+i+'" '+(i===page?'aria-current="page"':'')+'>'+v+'</button>').join('')+'</div><div class="account"><small>'+esc(state.name)+'</small>'+btn('logout','로그아웃','ghost')+'</div>'
 for(let i=0;i<5;i++)bind('tab'+i,()=>go(i))
 bind('logout',logout)
}
bind('home',()=>state?go(0):login())
let generation=0
async function go(n){
 const g=++generation
 try{
   const data=await request({op:'bookLoad'})
   const info=n>=3&&data.admin?await request({op:'bookAdmin'}):null
   if(g!==generation)return
   team=info;state=data;page=n;scrollTo(0,0);draw()
 }catch(e){if(g!==generation)return;if(e.status===401||!state)login();if(e.status!==401)toast(e.message)}
}
function draw(){
 nav()
 if(page===0){
   $('root').innerHTML=sheet(steps(),title('THE FROM   /   AI WHITEBOOK','우리는 AI와<br>어떻게 <mark>일하고 있을까?</mark>')+'<p>THE FROM 프렌들이 AI를 쓰는 방법을 모아 서로 배울 수 있는 생활 백서를 만듭니다.</p><p><strong><mark>두 미션 모두 평소 업무에서 AI와 대화하는 그대로 진행해 주세요.</mark></strong> 모두의 참여가 끝나면 각자에게 맞는 지침을 전해 드립니다.</p>'+controls(btn('next',state.profile?'내 결과 보기':state.runs.length?'미션 이어가기':'첫 미션 보기')+(!state.profile?'<small>기존 업무 자료는 필요 없어요.</small>':''))+scene(),release())
   map3d([{a:[6,6,6]}],null,null,true)
   bind('next',()=>go(state.profile?2:1))
 }else if(page===1)mission()
 else if(page===2){
   $('root').innerHTML=sheet(steps(),state.profile?report(state):title('MY REPORT','두 미션을 마치면<br>결과가 열립니다.'),release(),btn('next',state.profile?'홈으로':'미션으로'))
   bind('next',()=>go(state.profile?0:1))
 }else admin()
}
const pendingReply='AI가 대화를 이어가기 위해 준비하고 있어요.'
const pendingProfile='두 대화에서 AI 사용 패턴을 분석하고 있어요.'
const spinner=message=>'<div class="replyStatus" role="status"><i aria-hidden="true"></i>'+esc(message)+'</div>'
function showLatest(){
 const el=document.querySelector('.editor')
 el.scrollTop=el.scrollHeight
 if(innerWidth<=900)el.querySelector('.inlineActions')?.scrollIntoView({block:'nearest'})
}
function mission(){
 const r=state.runs.at(-1),active=r&&!r.closed,i=state.runs.filter(x=>x.closed).length,m=state.missions[i]
 let body=m?title('MISSION   /   0'+(i+1)+' OF 02',esc(m.title))+'<p class="brief">'+esc(m.brief)+'</p>':title('COMPLETE','두 미션을 마쳤습니다.')
 let bar='',op=''
 if(active)body+=chat(r)
 if(state.busy||working)bar=spinner(i===2?pendingProfile:pendingReply)+btn('reload','진행 상태 확인')
 else if(state.profile)bar=btn('see','내 결과 보기')
 else if(i===2){op='bookProfile';bar=btn('send','페르소나와 패턴 분석하기')}
 else if(!active){
   body+=block('어떻게 진행하나요?','AI가 먼저 제안합니다. 6~9번 답하면 미션이 자동으로 닫히며, 끝난 대화는 바꿀 수 없습니다.')+block('무엇이 저장되나요?','대화에서 경험과 지식을 어떻게 활용하는지 살펴 맞춤 지침에 반영합니다. 대화 전체를 암호화해 저장합니다. 본인과 슈퍼바이저가 볼 수 있습니다. 진행과 분석을 위해 대화가 Anthropic API로 전송됩니다. 실명과 기밀 정보는 입력하지 마세요.')+'<div class="practice"><strong><mark>평소 업무에서 AI를 쓰는 방식이 이번 분석의 핵심입니다.</mark></strong>말투도, 요청하는 순서도 평소와 똑같이 해 주세요. 평가를 의식해 문장을 다듬거나 설명을 덧붙일 필요는 없습니다.</div><label><input type="checkbox" id="agree">대화 저장과 AI 분석에 동의합니다.</label>'
   op='bookStart';bar=btn('send','미션 시작하기')
 }else if(r.waiting){op='bookResume';bar='<small>보낸 내용은 저장됐습니다.</small>'+btn('send','응답 다시 받기')}
 else{op='bookTurn';bar='<textarea id="msg" aria-label="내 메시지" maxlength="1600" placeholder="평소 업무에서 AI에게 말하듯 입력하세요."></textarea>'+btn('send','보내기 ↑')}
 $('root').innerHTML=sheet(steps(),body,release(),bar)
 bind('reload',()=>go(1));bind('see',()=>go(2))
 bind('send',async()=>{
   if(working)return
   if($('agree')&&!$('agree').checked)return toast('미션을 시작하려면 동의가 필요합니다.')
   const text=$('msg')?.value
   if(op==='bookTurn'&&!text.trim())return toast('메시지를 입력하세요.')
   const g=generation
   const input={op,rev:state.rev,index:i,agree:$('agree')?.checked,text}
   working=true
   const actions=$('send').closest('.inlineActions')
   if(op==='bookTurn')actions.insertAdjacentHTML('beforebegin',chat({messages:[{role:'user',text:text.trim()}]}))
   actions.innerHTML=spinner(op==='bookProfile'?pendingProfile:op==='bookStart'?'미션을 준비하고 있어요.':pendingReply)
   showLatest()
   try{
     let data=await request(input)
     const closed=active&&!!data.runs[i]?.closed
     const final=closed&&i===1
     if(closed&&g===generation){
       const next=final?spinner(pendingProfile):'<small>두 번째 미션으로 이동합니다.</small>'
       actions.innerHTML='<div class="missionEnd" role="status"><strong><mark>이번 미션은 종료되었습니다.</mark></strong>'+next+'</div>'
       showLatest()
     }
     const hold=closed&&g===generation?new Promise(resolve=>setTimeout(resolve,2200)):null
     if(final&&!data.profile)data=await request({op:'bookProfile',rev:data.rev})
     await hold
     working=false
     if(g!==generation){if(page<3)go(page);return}
     state=data;if(data.profile)page=2
     if(closed||data.profile)scrollTo(0,0)
     draw()
     if(!data.runs.at(-1)?.closed){
       const last=document.querySelector('.paper .inlineActions')?.previousElementSibling
       if(last?.classList.contains('ai'))last.classList.add('newReply')
       $('msg')?.focus({preventScroll:true})
     }
   }catch(e){
     working=false
     if(g===generation){await go(1);if($('msg')&&text&&state.rev===input.rev)$('msg').value=text}
     toast(e.message)
   }
 })
 if($('msg'))$('msg').onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&!e.shiftKey&&matchMedia('(pointer:fine)').matches){e.preventDefault();$('send').click()}}
 if(active)showLatest()
}
const directionHints=[
 '예시  ·  AI가 무난한 해법을 내면, 그 안이 놓친 사용자나 목적을 찾아 다른 해결 경로를 탐색한다.',
 '예시  ·  답이 갈릴 때 AI에게 선택에 영향을 주는 차이를 분석하게 하고, 무엇을 우선할지는 스스로 판단한다.',
 '예시  ·  상황이 달라졌을 때도 지킬 기준과 바꿀 부분을 구별해 AI의 다음 제안에 반영한다.'
]
function directionForm(values=[]){
 return '<p>한 사람이 AI와 대화하는 동안 확인할 수 있는 행동을 적어 주세요. 세 방향의 비중은 같습니다.</p><p class="dirHint">두 미션으로는 팀 전체가 합의했는지 알 수 없어요. 일관성을 보고 싶다면 “조건이 바뀌어도 중요한 기준을 이어 가는가”처럼 써 주세요.</p>'+
 directionHints.map((hint,i)=>'<label>방향 0'+(i+1)+'<textarea maxlength="360" id="dir'+(i+1)+'" placeholder="'+esc(hint)+'">'+esc(values[i])+'</textarea></label>').join('')
}
const scaleInfo='<details><summary>거리 등급 산정 방식</summary><p>각 방향에 얼마나 가까운지 S부터 D까지 표시합니다. S는 두 상황에 맞게 적용한 경우, A는 대체로 일치, B는 일부 일치, C는 중요한 선택에서 벗어난 경우, D는 반복해서 충돌한 경우입니다.</p><p>확인할 수 없는 방향은 계산에서 뺍니다. S부터 D까지 4~0으로 환산한 뒤 평균을 반올림합니다. 세 방향이 모두 미확인이면 종합 등급을 보류합니다. 확인된 방향이 다른 사람끼리 등급을 직접 비교하기는 어렵습니다.</p></details>'
function distancePanel(a,direction){
 const coverage=a.coverage
 return '<section class="distances">'+caption('회사 방향과의 거리',coverage+' / 3개 방향 확인')+
   '<h3>'+(coverage?(coverage<3?'부분 종합　':'종합　')+a.band+' · '+bands[a.band]:'종합 판단 보류')+'</h3>'+
   (coverage<3?'<p>미확인 항목은 등급에 반영하지 않습니다.</p>':'')+
   direction.map((x,i)=>{
     const p=a.parts[i]
     return '<details class="axis"><summary><span>방향 0'+(i+1)+'</span><b>'+(p.level<0?'미확인':p.band+' · '+bands[p.band])+'</b></summary><p>'+esc(x)+'</p><p>'+esc(p.reason)+'</p></details>'
   }).join('')+scaleInfo+'</section>'
}
function tip(k,v){
 const linked=v.axis?'　/　방향 0'+v.axis:''
 if(v.thinking&&v.directing)return '<article class="tip practiceTip"><small>지침 '+k+linked+'</small><h3>'+esc(v.title)+'</h3><p>'+esc(v.why)+'</p>'+
   '<h4>더 키워 볼 관점</h4><p>'+esc(v.thinking)+'</p><h4>디렉팅에 적용하면</h4><p><mark>'+esc(v.directing)+'</mark></p>'+
   '<details><summary>실무 예시 보기</summary><p>'+esc(v.when)+'</p><p>'+esc(v.action)+'</p><p>'+esc(v.check)+'</p></details></article>'
 return '<article class="tip"><small>지침 '+k+linked+'</small><h3>'+esc(v.title||v.when)+'</h3>'+
   (v.title?'<div>'+esc(v.when)+'</div>':'')+'<p><mark>'+esc(v.action)+'</mark></p><details><summary>왜 이 방법인가요?</summary><p>'+esc(v.why)+'</p>'+block('이런 변화가 생기면 유용합니다',v.check)+'</details></article>'
}
function report(d){
 const p=d.profile,f=d.final
 let s=title('AI PERSONA',esc(d.name)+'님의 AI 사용 페르소나')+'<h2 class="persona"><mark>'+esc(p.persona)+'</mark></h2><p>'+esc(p.definition)+'</p>'+caption('AI 사용 패턴')+block('두 대화에서 보인 차이',p.contrast)+'<details><summary>미션별 흐름 보기</summary>'+block(d.missions[0].title,p.first)+block(d.missions[1].title,p.second)+'</details>'
 if(!f)return s+block('다음 공개','전사 통합 분석이 끝나면 이곳에 맞춤 지침이 열립니다.')
 const {grade:a,guide:t,direction}=f
 return s+'<hr>'+title('THE FROM   /   GUIDE',esc(d.name)+'님을 위한<br>THE FROM AI 생활 지침')+distancePanel(a,direction)+explain+block('이미 충분한 점',t.enough)+block('더 시도해 볼 점',t.develop)+(t.A.title?'':'<p class="dirHint">아래 지침은 이전 분석에서 작성했습니다. 거리 등급만 새 계산 방식으로 표시합니다.</p>')+[...'ABCD'].map(k=>tip(k,t[k])).join('')
}
function dialog(body){
 $('modal').innerHTML='<div class="row"><b>THE FROM　/　백서</b>'+btn('close','닫기 ×','ghost')+'</div>'+body
 if(!$('modal').open)$('modal').showModal()
 bind('close',()=>$('modal').close())
}
async function manage(data){
 try{
   const v=await request(data)
   $('modal').close()
   if(v.activation)dialog(block('일회용 등록 코드','24시간 안에 당사자에게만 전달하세요.')+'<input readonly aria-label="등록 코드" value="'+esc(v.activation)+'">')
   await go(3)
 }catch(e){if($('modal').open)alert(e.message);else toast(e.message)}
}
function analysisProgress(b,rows,running){
 const total=b.ids.length,step=b.step,phases=b.phases||2,grading=step<total
 const observing=phases===3&&!grading&&step<2*total
 const name=rows.find(r=>r.id===b.ids[step%total])?.name
 const stage=(label,count,current)=>'<div class="phase '+(current?'current':'')+'"><div class="row"><b>'+label+'</b><small>'+count+' / '+total+'명 완료</small></div></div>'
 const status=b.done?(b.published?'개인별 결과를 공개했습니다.':'모든 지침을 작성했습니다. 결과를 검토한 뒤 공개하세요.'):
   running?spinner((name?name+'님의 ':'')+(grading?'두 미션을 회사의 세 가지 AI 활용 방향과 비교하고 있어요.':observing?'두 대화에서 경험과 지식을 어떻게 활용했는지 살펴보고 있어요.':'AI 사용 패턴과 거리 분석을 바탕으로 맞춤 지침 네 가지를 작성하고 있어요.')):
   (step?'저장된 단계부터 이어갈 수 있습니다.':'거리 등급을 먼저 정합니다. 경험과 지식을 활용한 방식은 맞춤 지침에만 반영합니다.')
 return caption('통합 분석 진행',Math.round(100*step/(phases*total))+'% 완료')+
   stage('01　회사 방향과의 거리 분석',Math.min(step,total),running&&grading)+
   (phases===3?stage('02　경험과 지식의 활용 방식',Math.min(total,Math.max(0,step-total)),running&&observing):'')+
   stage('0'+phases+'　개인별 생활 지침 작성',Math.max(0,step-(phases-1)*total),running&&!grading&&!observing&&!b.done)+
   '<div class="phaseStatus" aria-live="polite">'+status+'</div>'+
   (running?'<small>화면을 벗어나면 현재 요청까지만 진행됩니다.</small>':'')
}
function admin(){
 const {rows,book:b,round}=team,list=rows.filter(x=>b?b.ids.includes(x.id):!x.disabled),n=list.filter(x=>x.profile).length,total=list.length
 const summary=caption('참여 완료',n+' / '+total+'명')+block('참여 대상','슈퍼바이저를 포함한 활성 계정 전원입니다. 두 미션을 마치고 패턴 분석까지 끝나야 완료됩니다.')+btn('refresh','새로고침 ↻','ghost')
 const help=caption('공개 순서')+block('01　개인 결과','미션 직후 각자 페르소나와 패턴을 확인합니다.')+block('02　방향 설정','모두 마친 뒤 슈퍼바이저가 회사 방향을 정합니다.')+block('03　통합 분석','방향별로 두 대화를 읽고 거리를 산출합니다. 가까운 그룹의 사용법을 참고해 지침을 작성합니다.')+block('04　2차 공개','검토 후 공개하면 각자 자기 결과만 볼 수 있습니다.')
 let body,bar=''
 const scope=u=>page===4&&b?.grades[u.id]?b.grades[u.id].parts.map((p,i)=>'0'+(i+1)+' '+p.band).join('　'):null
 const person=u=>'<div class="wbrow"><button data-id="'+esc(u.id)+'">'+esc(u.name)+' ↗<small>'+esc(u.email)+'</small></button><span>'+(scope(u)||(u.disabled?'비활성':u.profile?'완료':u.count===2?'패턴 대기':u.count+' / 2'))+'</span></div>'
 if(page===3){
   body='<div class="peopleTitle">'+title('PEOPLE','참여 현황')+(b?'':btn('add','+ 프렌 등록'))+'</div>'+rows.map(person).join('')
 }else if(!b){
   body=title('DIRECTION','THE FROM의<br>AI 활용 방향')
   if(round&&total===2)body+=block('통합 분석을 초기화했습니다.','두 분의 미션과 패턴은 남아 있습니다. 참여 현황에서 전사 테스트에 참여할 프렌을 등록하세요.')
   if(n!==total||total<2)body+=block('참여를 기다리고 있습니다.','최소 두 명이 필요합니다. 아래 구성원이 모두 완료하면 방향을 입력할 수 있습니다.')+list.filter(x=>!x.profile).map(person).join('')
   else{
     body+=directionForm()+'<p>분석이 끝날 때까지 참여 명단과 방향이 고정됩니다.</p>'
     bar=btn('define','명단과 방향 확정')
   }
 }else{
   if(!b.published)bar=b.busy?'':b.done?btn('publish','전원에게 개인 결과 공개'):btn('analyze',b.step?'분석 이어가기':'통합 분석 시작')
   body=title('DIRECTION',b.published?'2차 공개 완료':'통합 분석')+b.direction.map((x,i)=>block('방향 0'+(i+1),x)).join('')+'<section id="progress">'+analysisProgress(b,rows,b.busy)+'</section>'+controls(bar)+explain+scaleInfo
   if(b.failure&&!b.busy)body+='<p class="error">마지막 요청이 중단됐습니다. 완료한 단계는 저장됐습니다. ['+esc(b.failure)+']</p>'
   if(b.warnings&&!b.published)body+='<p class="dirHint">공개 전 검토가 필요한 표현이 있습니다. '+list.filter(u=>b.warnings[u.id]).map(u=>esc(u.name)+' · '+esc(b.warnings[u.id].join(', '))).join(' / ')+'</p>'
   if(b.prior)body+='<p>새 결과를 공개하기 전까지 구성원에게는 이전에 공개한 결과가 보입니다.</p>'
   if(b.done)body+='<details class="revise"><summary>방향 수정 및 재분석</summary>'+directionForm(b.direction)+'<p>같은 참여자의 두 대화를 다시 사용합니다. 새 분석을 준비하면 미공개 초안은 교체됩니다. 이미 공개한 결과는 새 결과를 공개할 때까지 유지됩니다.</p>'+btn('revise','새 분석 준비')+'</details>'
   body+='<div id="groups">'
   for(const [band,label] of Object.entries(bands)){
     const group=list.filter(x=>b.grades[x.id]?.band===band)
     body+='<details class="band" data-band="'+band+'"><summary>'+band+'　'+label+'　'+group.length+'명</summary>'+group.map(person).join('')+'</details>'
   }
   body+='</div>'
   if(b.done)body+='<details class="resetAnalysis"><summary>통합 분석 초기화</summary><p>회사 방향과 모든 참여자의 거리 등급, 보완점, 생활 지침을 삭제합니다. 공개한 결과도 더 이상 조회할 수 없습니다.</p><p>계정과 두 미션의 대화, 페르소나, 사용 패턴은 유지됩니다. 초기화 후 참여자를 추가하고 다시 분석할 수 있습니다.</p><label>계속하려면 ‘초기화’를 입력하세요.<input id="resetText" autocomplete="off"></label>'+btn('resetAnalysis','통합 분석 초기화','ghost')+'</details>'
 }
 $('root').innerHTML=sheet(summary,body,help,b?'':bar)
 bind('refresh',()=>go(page))
 bind('add',()=>{
   dialog('<label>이름<input id="newname" maxlength="32"></label><label>사내 메일<input id="newmail" type="email"></label>'+btn('create','등록 코드 발급'))
   bind('create',()=>manage({op:'add',name:$('newname').value,email:$('newmail').value}))
 })
 document.querySelector('.paper').onclick=async event=>{
   const el=event.target.closest('[data-id]')
   if(!el)return
   const id=el.dataset.id,u=rows.find(x=>x.id===id)
   try{
     const d=await request({op:'bookLoad',id})
     if(!state?.admin)return
     if(d.round!==round)return go(page)
     if(b&&!b.published)d.final=null
     if(b?.guides[id]&&!b.published)d.final={direction:b.direction,grade:b.grades[id],guide:b.guides[id]}
     dialog('<h2>'+esc(u.name)+'</h2>'+(d.profile?report(d):'')+d.runs.map((r,i)=>'<details><summary>'+esc(d.missions[i].title)+' · 전체 대화</summary>'+chat(r)+'</details>').join('')+(page===3&&id!==state.id?'<div class="row">'+(!u.disabled?btn('reset','등록 코드 재발급','ghost'):'')+(!b||b.ids.includes(id)?btn('toggle',u.disabled?'활성화':'비활성화','ghost'):'')+'</div>':''))
     bind('reset',()=>confirm('기존 비밀번호와 로그인을 해제하고 코드를 발급할까요?')&&manage({op:'reset',id}))
     bind('toggle',()=>confirm('계정 상태를 변경할까요? 기존 접속은 종료됩니다.')&&manage({op:'toggle',id,disabled:!u.disabled}))
   }catch(e){toast(e.message)}
 }
 const action=async data=>{try{await request({...data,round});await go(4)}catch(e){toast(e.message)}}
 bind('resetAnalysis',async()=>{
   if($('resetText').value.trim()!=='초기화')return toast('초기화를 입력해 주세요.')
   if(!confirm(total+'명의 통합 분석 결과를 삭제할까요? 되돌릴 수 없습니다.'))return
   $('resetAnalysis').disabled=true
   try{
     await request({op:'bookReset',round,published:b.published||0,confirm:'초기화'})
     await go(3)
     toast('통합 분석을 초기화했습니다. 참여자를 추가하세요.')
   }catch(e){if($('resetAnalysis'))$('resetAnalysis').disabled=false;toast(e.message)}
 })
 bind('revise',()=>confirm('이 명단으로 새 분석을 준비할까요? 유료 호출은 통합 분석 시작을 눌러야 진행됩니다.')&&action({op:'bookRevise',published:b.published||0,direction:[1,2,3].map(i=>$('dir'+i).value)}))
 bind('define',()=>confirm('현재 참여자와 세 방향으로 분석을 준비할까요? 분석이 끝날 때까지 변경할 수 없습니다.')&&action({op:'bookDefine',direction:[1,2,3].map(i=>$('dir'+i).value)}))
 bind('publish',()=>confirm((b.warnings?'표시된 지침을 검토하셨나요? ':'')+'모든 참여자가 각자 본인의 거리 등급과 지침을 확인할 수 있게 할까요?')&&action({op:'bookPublish',reviewed:!!b.warnings}))
 if(page!==4||!b)return
 const g=generation
 function redraw(){
   const y=document.querySelector('.editor').scrollTop
   const opened=Array.from(document.querySelectorAll('[data-band][open]'),el=>el.dataset.band)
   admin()
   for(const el of document.querySelectorAll('[data-band]'))el.open=opened.includes(el.dataset.band)
   document.querySelector('.editor').scrollTop=y
 }
 if(b.busy)setTimeout(async()=>{
   if(g!==generation)return
   try{
     const fresh=await request({op:'bookAdmin'})
     if(g===generation){team=fresh;redraw()}
   }catch(e){if(g===generation)toast(e.message)}
 },12000)
 bind('analyze',async()=>{
   if(!confirm('남은 Claude API 요청은 '+((b.phases||2)*total-b.step)+'건입니다. 유료 분석을 진행할까요?'))return
   $('analyze').parentElement.remove()
   try{
     while(!b.done&&g===generation){
       $('progress').innerHTML=analysisProgress(b,rows,true)
       const result=await request({op:'bookAnalyze',round,step:b.step})
       if(g!==generation)return
       if(result.step!==b.step+1||result.id!==b.ids[b.step%total])throw Error('분석 진행 상태를 다시 확인합니다.')
       const graded=b.step<total
       b.step=result.step
       b.done=result.done
       b.warnings=result.warnings
       delete b.failure
       if(result.guide)b.guides[result.id]=result.guide
       else if(graded){
         b.grades[result.id]=result.grade
         const band=result.grade.band
         const group=list.filter(x=>b.grades[x.id]?.band===band)
         const el=document.querySelector('[data-band="'+band+'"]')
         el.innerHTML='<summary>'+band+'　'+bands[band]+'　'+group.length+'명</summary>'+group.map(person).join('')
       }
     }
     if(g===generation)redraw()
   }catch(e){
     if(g!==generation)return
     redraw()
     toast(e.message)
     try{
       const fresh=await request({op:'bookAdmin'})
       if(g===generation){team=fresh;redraw()}
     }catch{if(g===generation)await go(4)}
   }
 })
}
go(0)
