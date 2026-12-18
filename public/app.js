const demo=false,$=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let replacing=null
let blind=false,state,step=0,draft=[],active=0,screen='work',timer
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',4200)}
function bind(id,fn){if($(id))$(id).onclick=fn}
function jump(v){screen=v;render();scrollTo(0,0)}
function box(title,txt,link=false){
 $('modal').innerHTML='<h2>'+title+'</h2><p>아래 내용을 복사해 주세요.</p><textarea readonly id="manual">'+esc(txt)+'</textarea><div class="row"><button id="close">닫기</button><button class="cta" id="copyManual">복사하기</button></div>'
 $('modal').showModal();$('manual').select();bind('close',()=>$('modal').close());bind('copyManual',async()=>{try{await navigator.clipboard.writeText(txt);$('modal').close();toast('복사했습니다.')}catch{$('manual').select();document.execCommand('copy')}})
}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('복사했습니다. AI에 붙여넣고 실행해 주세요.')}catch{box('안내문',t)}}
const example=['제안 발표','제품 소개','예약 화면']
const intents=['기억나지 않음','정해진 일 맡기기','새로운 길 찾기','선택지 비교하기','내 생각에 반론 듣기']
const outcomes=['아직 모름','실제로 사용','효과를 확인함','사용 안 함']
const stories=[
 ['제안서에 성공 사례를 더 넣으려 했다.','심사위원이 포기할 이유부터 찾아보자고 했다.','예산이 불안하다는 지적에 사례를 덜고 첫 달의 비용부터 보여줬다.','첫 장이 회사 연혁에서 한 달짜리 실험 계획으로 바뀌었다.','심사 결과에 어떤 영향을 줬는지는 모른다.'],
 ['제품의 빠른 속도를 강조하려 했다.','속도보다 기다리는 동안 할 일을 보여주자고 했다.','구매자가 바로 비교할 수 있도록 시간 수치는 남기고 일상 장면을 더했다.','첫 화면에 수치와 생활 예시를 함께 담았다.','구매로 이어졌는지는 확인하지 못했다.'],
 ['예약 화면의 입력 단계를 줄이려 했다.','예약을 취소하는 이유를 먼저 살펴보자고 했다.','테스트에서 날짜를 착각한 사람이 있어 확인 단계는 남겼다.','단계 수는 같지만 날짜와 요일을 크게 표시했다.','테스트 참여자가 적어 다른 사용자에게도 통할지는 모른다.']]
function fake(v,i){
 let cases=[1,2,3].map((slot,j)=>({slot,task:example[j],complete:true,intent:[1,2,3][j],outcome:[1,0,2][j],follow:j===2?'다음 시연에선 세 명 모두 날짜를 정확히 읽었다.':'',story:Object.fromEntries(Object.keys(fields).map((k,n)=>[k,stories[j][n]])),evidence:Object.fromEntries(codes.flatMap((k,t)=>+v[t]>(j+t)%3?[[k,'가상 사례 '+(j+1)+' · '+rules[t][1]]]:[]))}))
 return {name:['이서윤','김태윤','오지우','한수현','정유진','박지민','윤시원','이하늘'][i],id:i,sample:[1,2,3],status:'확정',cases,consent:true,rev:0}
}
function mock(view){
 let rows=['332233221210','333333333322','112111111000','322332322221','212121121010','111111111111','122122222110','221112120110'].map(fake)
 if(view==='start')rows=[{name:'이서윤',sample:[1,2,3],status:'미제출'}]
 if(view==='report')rows=rows.slice(0,1)
 if(view==='team')rows[7].status='검토 중'
 state={rows,admin:view==='team',cards:['제안서에 한 장을 더 넣기 전에 AI에게 물어보세요. “이 제안을 버릴 이유가 단 하나라면?” 그 답을 첫 장에서 풀 수 있는지 봅니다.']}
 active=0;step=0;draft=[];jump(view==='team'?'team':view==='report'?'result':'work')
}
function landing(v){
 if(v.admin)return v.reference?.pendingCases?'reference':'team'
 return v.rows[0].cases||v.rows[0].submitted?'result':'work'
}
function signInAgain(message){
 const modal=$('modal')
 if(modal.open)modal.close()
 modal.innerHTML=''
 login(false)
 $('issue').textContent=message||'로그인이 풀렸습니다. 기존 계정으로 다시 로그인해 주세요.'
 scrollTo(0,0)
}
async function call(op,data={}){
 if(demo){
 if(op==='analysis')state.rows[0].analysis=data.analysis
 if(op==='submit'){Object.assign(state.rows[0],data,{status:'검토 중'})}
 if(op==='review')Object.assign(state.rows[active],data,{status:'확정'})
 if(op==='card')state.cards.unshift(data.body)
 if(op==='add'||op==='reset'||op==='toggle'){toast('데모에서는 계정이 변경되지 않습니다.');return}
 }else{
 try{
 let r=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data})}),v=await r.json()
 if(!r.ok){if(r.status===401)return signInAgain();toast(v.error);return}
 state=v
 }catch{toast('저장 여부를 확인하려면 새로고침하세요.');return}
 }
 if(['replace','reference','submit'].includes(op)){historyDraft=null;draft=[]}
 if(op==='card'){jump('guide');return}
 if(op==='replace'){replacing=null;draft=[];step=0;jump(state.admin?'reference':'result');return}
 if(op==='reference'){draft=[];step=0;jump('reference');return}
 jump(op==='load'&&screen==='login'?landing(state):state.admin?'team':landing(state))
 if(state.activation){box('일회용 등록 코드 · 24시간 유효',state.activation);delete state.activation}
}
function scene(){return '<div class="space"><canvas tabindex="0" aria-label="평가 근거와 내 위치. 드래그 또는 방향키로 회전"></canvas><div class="vizbar"><button id="pause">회전</button><button id="resetView">↺ 처음 시점</button></div></div>'}
function openNode(i){
 if(screen==='login')return
 if(screen==='work'){
 if(i>draft.length)return toast('앞 대화의 답변부터 가져와 주세요.')
 if(i!==step&&$('answer')?.value&&!draft[step]&&!confirm('입력 중인 답변을 닫고 이동할까요?'))return
 if(i!==step){step=i;render()}$('instruction').scrollIntoView({behavior:'smooth',block:'center'});return
 }
 const cases=(screen==='reference'?state.reference:state.rows[active]).cases
 if(cases[0]?.sources){
   const r=screen==='reference'?state.reference:state.rows[active]
   return openTrace(displayNodes(r)[i]?.key)
 }
 const c=cases[i]
 $('modal').innerHTML='<div class="row"><b>대화 0'+(i+1)+'</b><button id="dismiss">닫기 ×</button></div>'+evidence(c).replace('<details>','<details open>')
 $('modal').showModal();bind('dismiss',()=>$('modal').close())
}
function narrative(c){return (c.review?Object.entries(flowFields).map(([k,title])=>'<div class="story"><small>'+title+'</small><div>'+esc(c.review[k])+'</div></div>').join(''):'')+(c.context?'<div class="story"><small>지시와 답변의 흐름</small><div>'+esc(c.context)+'</div></div>':'')+(c.intent!=null?'<div class="story"><small>처음 기대한 일</small><div>'+intents[c.intent]+'</div></div>':'')+Object.entries(fields).map(([k,title])=>'<div class="story"><small>'+title+'</small><div>'+esc(c.story[k])+'</div></div>').join('')+(c.outcome!=null?'<div class="story"><small>본인 응답</small><div>'+outcomes[c.outcome]+' '+esc(c.follow)+'</div></div>':'')}
function evidence(c){if(c.sources)return traceView(c);return '<details><summary>'+esc(c.task)+'</summary>'+narrative(c)+(Object.keys(c.evidence).length?'<details><summary>이전 기록의 행동 근거</summary>'+Object.entries(c.evidence).map(([k,v])=>'<p><b>'+rules[codes.indexOf(k)][0]+'</b>　'+esc(v)+'</p>').join('')+'</details>':'')+'</details>'}
let historyDraft=null
function parseForm(t,kind){
 const x=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1))
 if(x.p!==kind||x.k!==state.forms[kind.toLowerCase()])throw Error('ticket')
 return x
}
function parse(t,slot,role='main'){
 const x=parseForm(t,'W')
 return readSource({format:'trace2',role,slot,task:x.t,scope:x.s,samples:x.x.map(r=>{
  if(x.v===8){
   if(!Array.isArray(r)||r.length!==5||!Array.isArray(r[2]))throw Error('tuple')
   const [at,context,turns,phrase,k]=r
   return {at,context,turns,phrase,link:{N:'새 요청',L:'이어짐',G:'간격 있음',U:'불명'}[k]}
  }
  if(!Array.isArray(r)||r.length!==6)throw Error('tuple')
  const [at,context,cue,request,phrase,k]=r
  return {at,context,cue,request,phrase,link:{N:'새 요청',L:'이어짐',G:'간격 있음',U:'불명'}[k]}
 })},slot,role)
}
function overview(h){
 if(!h)return ''
 return '<details><summary>누적 관찰 기록 · '+h.x.length+'개</summary><p>'+esc(h.s)+'</p>'+h.x.map(([source,where,action,except])=>'<div class="fragment"><small>'+(source==='D'?'대화에서 확인':'기억 요약')+' · '+esc(where)+'</small><p>'+esc(action)+'</p>'+(except?'<p>'+esc(except)+'</p>':'')+'</div>').join('')+'</details>'
}
function sheet(left,center,right,actions=''){
 return '<div class="workspace"><aside class="rail">'+left+'</aside><section class="editor"><div class="paper">'+center+'</div>'+(actions?'<div class="actionbar">'+actions+'</div>':'')+'</section><aside class="output">'+right+'</aside></div>'
}
const caption=(title,sub='')=>'<div class="row caption"><h2>'+title+'</h2><small>'+sub+'</small></div>'
const lineItem=(num,label,content)=>'<div class="lineItem"><b><i>'+num+'</i> '+label+'</b><div>'+content+'</div></div>'
const meter=(n,total)=>'<span class="meter"><span style="width:'+(total?Math.min(100,100*n/total):0)+'%"></span></span>'
const actionInfo=(n,unit,copy)=>'<div class="amount"><strong>'+n+'</strong>'+unit+'</div><small>'+copy+'</small>'
function intakeSteps(index){
 return caption('참여 순서',index+' / 3')+['누적 대화 가져오기','업무 대화 추가','제출 내용 확인'].map((s,i)=>'<div class="step '+(index===i+1?'here':'')+'"><i>0'+(i+1)+'</i><span>'+s+'</span></div>').join('')+'<p>ChatGPT · Gemini · Claude</p><p>평소 업무에 가장 많이 쓰는 AI 한 곳에서 진행하세요.</p><div class="note">제출 전에는 이 창에만 저장됩니다. 새로고침하면 입력한 내용이 사라집니다.</div>'
}
function historyPage(){
 return sheet(intakeSteps(1),caption('누적 대화 가져오기','01 / 03')+
 lineItem(1,'새 대화','주로 쓰는 AI에서 <mark>새 대화</mark>를 여세요.')+
 lineItem(2,'안내문','<button class="ghost" id="copyH">안내문 복사　⧉</button><p>새 대화에 붙여넣고 실행하세요.</p>')+
 lineItem(3,'AI 답변','<textarea id="hist" aria-label="누적 기록" placeholder="AI가 만든 코드 전체를 여기에 붙여넣으세요."></textarea><p id="histHint" role="status"></p>'),
 caption('가져온 기록')+'<div id="historyPreview" class="note">답변을 붙여넣으면 AI가 확인한 업무 기록이 여기에 표시됩니다.</div><p>AI가 이전 대화를 기억하지 못해도 받은 코드를 넣으면 다음 단계로 갈 수 있어요.</p>',
 actionInfo('<span id="historyCount">0</span>','건','다음 단계에서 서로 다른 업무 대화 두 건을 추가하세요.')+'<button id="toWork" class="cta" disabled>업무 대화 추가 →</button>')
}
function wireHistory(){
 bind('copyH',()=>copy(state.forms.history))
 let value
 $('hist').oninput=()=>{
  try{
   value=readHistory(parseForm($('hist').value,'H'))
   $('histHint').textContent=value.x.length?'누적 기록을 확인했습니다.':'접근할 수 있는 과거 기록이 없습니다. 다음 단계로 진행하세요.'
   $('historyCount').textContent=value.x.length;$('historyPreview').innerHTML=overview(value);$('toWork').disabled=false
  }catch{value=null;$('historyPreview').textContent='답변을 확인해 주세요.';$('historyCount').textContent='0';$('toWork').disabled=true;$('histHint').textContent='본인 계정의 첫 번째 안내문을 사용하고 답변 전체를 붙여넣어 주세요.'}
 }
 bind('toWork',()=>{if(value){historyDraft=value;jump('work')}})
}
function traceText(e){
 if(e.turns)return '<div class="fragment"><small>'+esc(e.at)+' · '+esc(e.link)+'</small><p>'+esc(e.context)+'</p>'+e.turns.map(([who,t])=>'<div class="turn"><b>'+({U:'사용자',A:'AI',G:'공백'})[who]+'</b><span>'+esc(t)+'</span></div>').join('')+(e.phrase?'<blockquote>'+esc(e.phrase)+'</blockquote>':'')+'</div>'
 return '<div class="fragment"><small>'+esc(e.at)+'</small><p>'+[e.context,e.cue].filter(Boolean).map(esc).join(' ')+'</p><p><b>'+esc(e.request)+'</b></p>'+(e.phrase?'<blockquote>'+esc(e.phrase)+'</blockquote>':'')+'</div>'
}
function comparableSources(sources){
 return sources.filter(s=>['main','other'].includes(s.role)&&s.samples.some(e=>e.turns?/UA|AU/.test(e.turns.map(t=>t[0]).join('')):e.cue||s.samples.length>1))
}
function intakeStatus(sources){
 const n=comparableSources(sources).length
 if(!n)return 'AI의 답변과 내 요청이 함께 보이는 대화를 추가해 주세요.'
 if(n===1)return '업무 한 건을 담았습니다. 다른 일을 맡긴 창에서 안내문을 실행한 뒤 별개 업무로 추가하세요.'
 return '비교할 업무 '+n+'건을 담았습니다. 제출 전에 내용을 확인하세요.'
}
function sourceView(s,i){
 return '<details><summary>'+String(i+1).padStart(2,'0')+'　'+sourceNames[s.role]+' · '+esc(s.task)+'</summary><p>'+esc(s.scope)+'</p>'+s.samples.map(traceText).join('')+'</details>'
}
function traceView(c){return overview(c.history)+c.sources.map(sourceView).join('')}
function displayNodes(r){
 const all=r.cases[0].sources.flatMap((s,i)=>s.samples.map((e,j)=>({key:(i+1)+'-'+(j+1),task:e.turns?s.task:e.request,topic:s.task,e})))
 const info=r.claude?.sessions?.[0]
 const keys=[...new Set([...r.cases[0].sources.map((s,i)=>(i+1)+'-1'),r.claude?.evaluation?.basis?.anchor,...(info?.anchors||[]),...(info?.connections||[]).flatMap(c=>[c.from,c.to]),...all.map(n=>n.key)])]
 return keys.map(k=>all.find(n=>n.key===k)).filter(Boolean)
}
function openTrace(key){
 const r=screen==='reference'?state.reference:state.rows[active]
 if(!r?.cases[0]?.sources)return
 const all=displayNodes(r),point=all.find(n=>n.key===key)
 if(!point)return
 const edges=r.claude?.sessions?.[0]?.connections||[]
 const links=edges.filter(c=>c.from===key||c.to===key).map(c=>all.find(n=>n.key===(c.from===key?c.to:c.from))).filter(Boolean)
 $('modal').innerHTML='<div class="row"><b>'+esc(point.topic)+'</b><button id="dismiss">닫기 ×</button></div>'+r.cases[0].sources[Number(key.split('-')[0])-1].samples.map(traceText).join('')+(links.length?'<small>함께 읽은 대화</small>'+links.map(traceButton).join(''):'')
 $('modal').querySelectorAll('[data-source]').forEach(el=>el.onclick=()=>openTrace(el.dataset.source))
 if(!$('modal').open)$('modal').showModal()
 bind('dismiss',()=>$('modal').close())
}
function traceButton(n){return '<button class="link traceLink" data-source="'+esc(n.key)+'">'+esc(n.task.slice(0,45))+(n.task.length>45?'…':'')+' ↗</button>'}
function archiveUI(){
 return '<details class="archive"><summary>대화가 여러 창에 흩어져 있나요?　파일에서 고르기</summary><p>대화 내보내기에서 받은 conversations.json을 열면 이 기기에서만 목록을 읽습니다. 한 번에 업무 대화 하나를 선택하세요. 파일은 전송하지 않습니다.</p><input aria-label="내보낸 대화 파일" type="file" id="archive" accept=".json"><div id="files"></div></details>'
}
function wireArchive(role){
 const picker=$('archive'),area=$('files')
 picker.onchange=async()=>{
 const f=picker.files[0];area.textContent=''
 if(!f)return
 if(f.size>80*1024*1024){area.textContent='80MB 이하의 JSON 파일만 지원합니다. 위 안내문으로 참여할 수 있습니다.';return}
 let threads
 try{threads=localThreads(JSON.parse(await f.text()))}catch{area.textContent='읽을 수 있는 대화를 찾지 못했어요. 압축을 풀고 conversations.json을 선택하거나 위 안내문을 이용하세요.';return}
 if(!picker.isConnected||picker.files[0]!==f)return
 const selected=new Set()
 area.innerHTML='<input type="search" id="filter" placeholder="업무 제목 검색" aria-label="업무 제목 검색"><div id="choices"></div><p id="total"></p><button class="ghost" id="extract">발췌문 미리 보기</button><div id="local"></div>'
 const list=()=>{
   const q=$('filter').value.toLowerCase()
   $('choices').innerHTML=threads.map((t,i)=>t.name.toLowerCase().includes(q)?'<label><input type="checkbox" data-thread="'+i+'" '+(selected.has(i)?'checked':'')+'>'+esc(t.name)+'</label>':'').filter(Boolean).slice(0,100).join('')
   $('total').textContent=selected.size+'개 선택 · 검색 결과는 최대 100개씩 보입니다.'
 }
 $('filter').oninput=list;list()
 $('choices').onchange=e=>{
   const i=+e.target.dataset.thread
   if(e.target.checked&&selected.size>=1){e.target.checked=false;return toast('다른 창은 현재 선택을 해제한 뒤 고르세요.')}
   if(e.target.checked)selected.add(i);else selected.delete(i)
   $('local').innerHTML='';list()
 }
 bind('extract',()=>{
   if(!selected.size)return toast('업무 대화를 선택하세요.')
   const picks=drawSamples([...selected].map(i=>threads[i]))
   $('local').innerHTML='<p>파일에서 마지막으로 찾은 업무 요청과 그 앞의 대화를 최대 18회까지 연결했습니다. 다른 갈래와 긴 문장의 일부는 빠질 수 있습니다.</p><p><b>아래에는 원문 일부가 있습니다.</b> 이름과 기밀을 직접 지워 주세요. 복사 후 업무용 AI에 붙여넣으면 그 서비스에 전달됩니다.</p><textarea aria-label="전송 전 지울 원문" id="excerpts"></textarea><label><input type="checkbox" id="scrub"> 개인 대화와 기밀을 뺐습니다.</label><button class="ghost" id="exportCopy">발췌문과 안내문 복사</button><p>업무용 AI의 새 창에서 실행하고 익명 요약만 이 페이지에 붙여넣으세요.</p>'
   $('excerpts').value=JSON.stringify(picks,null,2)
   $('excerpts').oninput=()=>{$('scrub').checked=false}
   bind('exportCopy',async()=>{
     if(!$('scrub').checked||!$('excerpts').value.trim())return toast('먼저 발췌문을 확인하세요.')
     try{await navigator.clipboard.writeText(archivePrompt($('excerpts').value,role()));toast('업무용 AI의 새 창에서 실행해 주세요.')}
     catch{toast('브라우저의 클립보드 권한을 확인해 주세요.')}
   })
 })
 }
}
function work(){
 if(!historyDraft)return historyPage()
 const sources=draft[0]?.sources||[],count=comparableSources(sources).length
 const options=Object.entries(sourceNames).slice(1)
 const role=sources.length?'<div class="segments">'+options.map(([k,v],i)=>'<button type="button" data-role="'+k+'" aria-pressed="'+(!i)+'">'+v+'</button>').join('')+'</div><select hidden id="role">'+options.map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><p id="roleHelp">앞서 담은 일과 다른 업무를 고르세요.</p>':'가장 최근에 일한 <mark>업무 대화</mark>를 여세요.'
 const instructions=caption('업무 대화 추가','02 / 03')+'<section id="instruction">'+lineItem(1,'대화 선택',role)+lineItem(2,'안내문','<button class="ghost" id="copy">안내문 복사　⧉</button><p>대화 맨 아래에 붙여넣고 실행하세요.</p>')+lineItem(3,'AI 답변','<textarea id="answer" aria-label="AI 요약" placeholder="AI가 만든 코드 전체를 붙여넣으면 자동으로 추가됩니다."></textarea><p class="error" id="hint" role="status"></p><small>원문과 개인정보는 넣지 마세요.</small>')+'</section>'+archiveUI()+(sources.length>=6?'<p>대화 여섯 개를 담았습니다. 제출할 내용을 확인하세요.</p>':'')
 return sheet(intakeSteps(2)+'<details><summary>프로젝트에 대화창이 많다면?</summary><p>처음 요청과 AI의 제안, 이후 내가 한 말이 함께 보이는 창을 고르세요. 같은 일의 이전 대화나 다른 갈래는 한 업무로 봅니다.</p></details>',instructions,
 caption('담은 대화',sources.length+' / 6')+'<div class="note">'+(sources.length?intakeStatus(sources):'등급을 확인하려면 <mark>서로 다른 업무 두 건</mark>이 필요합니다.')+'</div><div id="picked">'+sources.map((s,i)=>'<div class="sourceRow">'+sourceView(s,i)+'<button class="link" data-drop="'+i+'">빼기</button></div>').join('')+'</div>'+overview(historyDraft),
 actionInfo(count,'건','비교할 업무 '+meter(count,2))+'<button class="cta" id="next" '+(sources.length?'':'disabled')+'>제출 전 확인 →</button>')
}
function wireWork(){
 if(!historyDraft)return wireHistory()
 const sources=draft[0]?.sources||[]
 const role=()=>$('role')?.value||'main'
 document.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{
   if(b.getAttribute('aria-pressed')==='true')return
   if($('answer').value.trim()&&!confirm('대화 종류를 바꾸면 붙여넣은 답변이 지워집니다. 계속할까요?'))return
   $('role').value=b.dataset.role
   $('role').onchange()
   document.querySelectorAll('[data-role]').forEach(e=>e.setAttribute('aria-pressed',String(e===b)))
   $('roleHelp').textContent={other:'앞서 담은 일과 다른 업무를 고르세요.',before:'첫 번째 업무를 시작하기 전의 논의를 담으세요.',after:'첫 번째 업무를 이어서 진행한 창을 고르세요.',branch:'같은 업무에서 다른 방향을 시도한 창을 고르세요.'}[role()]
 })
 wireArchive(role)
 const field=$('answer')
 if(sources.length>=6){$('instruction').hidden=true;document.querySelector('.archive').hidden=true}
 bind('copy',()=>copy(promptFor(1,role())))
 field.oninput=()=>{
   const v=field.value.trim()
   if(!v){$('hint').textContent='';return}
   try{
     const s=parse(v,1,role())
     draft=[readProject({format:'trace2',slot:1,history:historyDraft,sources:[...sources,s]},1)]
     render()

     $('picked').lastElementChild.scrollIntoView({block:'nearest'})
     toast('요약을 담았습니다.')
   }catch(e){$('hint').textContent=e.message==='turns'?'대화가 너무 깁니다. 같은 AI에서 전체 발화를 36개 이내로 묶어 다시 요청해 주세요.':e.message==='duplicate'?'이미 담은 요약입니다.':v.includes('NO_DATA')?'업무 요청이 보이는 다른 창에서 실행해 주세요.': '선택한 대화에 맞는 안내문을 다시 복사해 실행한 뒤, 답변의 처음 { 부터 마지막 } 까지 붙여넣어 주세요.'}
 }
 if($('role'))$('role').onchange=()=>{field.value='';$('hint').textContent=''}
 document.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
   const left=sources.filter((s,i)=>i!==+b.dataset.drop)
   if(!+b.dataset.drop&&left.length&&!confirm('첫 대화를 빼면 연결한 요약도 모두 빠집니다. 계속할까요?'))return
   draft=left.length&&+b.dataset.drop?[readProject({...draft[0],sources:left},1)]:[]
   render()
 })
 bind('next',()=>{if(field.value.trim())return toast('붙여넣은 답변을 확인하거나 지워 주세요.');if(comparableSources(sources).length<2&&!confirm('AI와 주고받은 서로 다른 업무가 두 건 미만이면 등급이 보류됩니다. 이대로 제출 내용을 확인할까요?'))return;jump('check')})
}
function sharing(items,allow){
 if(allow)return items
 return items.map(c=>({...c,sources:c.sources.map(s=>({...s,samples:s.samples.map(e=>({...e,phrase:''}))}))}))
}
function check(){
 const phrases=draft.flatMap(c=>c.sources.flatMap(s=>s.samples.map(e=>e.phrase).filter(Boolean)))
 const opt=phrases.length?'<div class="quotes"><h3>표현까지 살펴볼까요?</h3><p>AI가 뽑은 구절입니다. 실제로 한 말과 일치하는지 확인하세요. 선택하지 않으면 아래 구절은 빠지고 요약만 전송됩니다.</p>'+phrases.map(t=>'<blockquote>'+esc(t)+'</blockquote>').join('')+'<label><input type="checkbox" id="phrases"> 이 구절도 함께 제출합니다. 본인과 슈퍼바이저가 볼 수 있고 Claude 분석에 사용됩니다. (선택)</label></div>':''
 return sheet(intakeSteps(3)+'<button id="back" class="wide">← 대화 수정</button><button id="restart" class="wide">처음부터 다시</button>',
 caption('제출 내용 확인','03 / 03')+'<p>기록을 열어 <mark>이름과 기밀 정보</mark>가 없는지 확인하세요.</p>'+sharing(draft,false).map(evidence).join('')+opt+'<label><input type="checkbox" id="safe">내용을 확인했고 제출과 분석에 동의합니다.</label>'+(!state.admin&&!replacing?'<label><input type="checkbox" id="consent">내 업무 방법을 팀에 소개해도 됩니다. (선택)</label>':''),
 caption('제출 안내')+'<p>본인과 슈퍼바이저만 볼 수 있습니다. 분석할 때 이 내용을 Anthropic API로 보냅니다.</p><div class="note">제출한 내용은 수정할 수 없습니다.</div>'+(!state.instant?'<p>전체 참여가 마감되면 내 결과를 볼 수 있습니다.</p>':'')+(replacing?'<p>새 분석이 끝나면 이전 결과가 교체됩니다.</p>':''),
 actionInfo(draft[0].sources.length,'건','업무 대화')+'<button class="cta" id="send">'+(replacing?'다시 제출하기':'제출하기')+'</button>')
}
const axisKeys=['frame','steer','learn']
const gradeName=g=>!g?'평가 전':g==='보류'?'판단 보류':g+'등급'
function evaluationView(e){
 if(!e)return ''
 return '<div class="judgement"><p>'+esc(e.reason)+'</p>'+(e.basis?.effect?'<p>'+esc(e.basis.effect)+'</p>':'')+(e.counter?'<h3>다른 해석</h3><p>'+esc(e.counter)+'</p>':'')+'<h3>판단 범위</h3><p>'+esc(e.boundary)+'</p>'+(e.criteria?'<h3>업무 조건을 고려한 판단</h3><p>'+esc(e.fairness)+'</p><details><summary>다섯 가지 판단 근거</summary>'+Object.values(e.criteria).map((v,i)=>'<p><b>'+(e.basis?(state.guide?.priorities?.[i]?.[0]||'판단 근거 '+(i+1)):['문제 정의','AI 활용','사고의 전환과 확장','판단과 통제','사고의 발전'][i])+'</b><br>'+esc(v)+'</p>').join('')+'</details>':'')+'<details><summary>세 축의 등급과 이유</summary>'+axisKeys.map((k,i)=>'<p><b>'+axes[i]+' · '+gradeName(e.axisGrades[k].grade)+'</b><br>'+esc(e.axisGrades[k].why)+'</p>').join('')+'</details></div>'
}
function colleagues(r){return state.rows.filter(u=>u!==r&&!u.disabled&&u.cases&&u.a&&!u.a.includes('보류'))}
function panel(r,team=false){
 const placed=r.a&&!r.a.includes('보류')
 const others=team?colleagues(r):[]
 const hint=others.length?'점은 업무 대화, 보라색 마름모는 다른 구성원입니다.':'점을 누르면 해당 대화가 열립니다.'
 const legend=others.length?'<span><b class="peer">◆</b> 다른 구성원 '+others.length+'명</span>':''
 const labels=r.a?'<div class="stat">'+axes.map((n,i)=>'<span><small><i>'+'XYZ'[i]+'</i>　'+n+'</small><b>'+gradeName(r.a[i])+'</b></span>').join('')+'</div>':''
 return '<div class="panel">'+caption(team?esc(r.name)+'님의 AI 활용':'분석 결과',gradeName(r.g))+'<p class="hint">'+hint+'</p>'+scene()+'<div class="chapters">'+(r.cases[0]?.sources?displayNodes(r).slice(0,r.cases[0].sources.length).map(n=>({task:n.topic.slice(0,24)+(n.topic.length>24?'…':'')})):r.cases).map((c,i)=>'<button data-node="'+i+'"><i>0'+(i+1)+'</i> '+esc(c.task)+' ↗</button>').join('')+'</div><div class="legend"><span>'+(placed?'◉ '+esc(r.name)+'　'+r.a.join(' / '):'세 축을 모두 평가하면 위치가 표시됩니다.')+'</span>'+legend+'</div>'+labels+'</div>'
}
function comparison(record,id){
 if(!record?.sessions)return ''
 const ref=id==='reference'?null:state.benchmark
 const relative=record.relative
 const current=ref&&relative&&ref.every((n,i)=>n===relative.baseline[i])
 return '<div class="compare">'+
 (current?'<p>'+esc(relative.insight)+'</p>':'')+
 axes.map((n,i)=>'<div class="row"><b>'+n+'</b><span>본인 · '+esc(record.evaluation.styles[axisKeys[i]])+'</span>'+(ref?'<span>대표 · '+esc(ref[i])+'</span>':'')+'</div>').join('')+
 (ref?'<small>업무 방식의 차이만 비교합니다. 대표와 닮았다고 등급이 오르지 않습니다.</small>':id==='reference'?'<small>직원에게는 세 가지 방식만 공개됩니다. 등급과 대화 내용은 공개되지 않습니다.</small>':'<small>대표 사례 평가 후 비교할 수 있습니다.</small>')+'</div>'
}
function replacementView(row){
 if(!row?.canReplace)return ''
 const pending=row.pendingCases
 const personal=!state.admin||screen==='reference'
 return '<section class="resubmit"><h2>'+(pending?'새 대화를 저장했습니다.':'대화의 흐름을 담아 다시 분석할 수 있어요.')+'</h2><p>'+(pending?(row.awaitingReference?'대표 기준을 새로 평가한 뒤 분석할 수 있습니다. 새로고침하면 진행 상태가 바뀝니다.':'분석이 끝나면 아래 결과가 새 리포트로 바뀝니다.'):(personal?'새 안내문으로 서로 다른 업무 대화 두 건을 담아 주세요. 새 분석이 끝날 때까지 기존 결과는 유지됩니다.':'본인 계정에서 다시 제출할 수 있습니다.'))+'</p>'+
 (pending?'<details><summary>새 제출 내용 확인</summary>'+pending.map(evidence).join('')+'</details>':'')+
 (personal&&!pending?'<button class="link" id="replace">'+'새 안내문으로 다시 제출'+' ↗</button>':'')+
 (pending&&!row.awaitingReference?'<button class="cta" id="previewClaude">분석 단계 확인 →</button>':'')+'</section>'
}
function report(id,raw){
 const team=id==='team',base=id==='reference'
 if(demo||(!state.admin&&team))return ''
 const row=base?state.reference:state.rows[active],used=!state.admin&&row?.selfUsed
 const record=raw?.previous?null:raw
 const title=record?esc(record.answer.pattern):team?'팀은 AI를 어떻게 이끌었을까?':base?'내 AI 활용 방식 확인하기':'나는 AI를 어떻게 이끌었을까?'
 const intro=raw?.previous?'평가 기준이 바뀌었습니다. 기존 기록으로 Claude 평가를 실행하면 새 등급이 나옵니다.':team?'팀원들이 AI의 제안을 다룬 방식을 비교합니다.':base?'분석이 끝나면 세 가지 협업 방식만 직원에게 보입니다.':'같은 상황에서 흔히 할 법한 요청과 내가 한 요청을 비교합니다.'
 const body=record?'<small>'+new Date(record.at).toLocaleDateString('ko-KR')+' · '+record.count+'명</small>'+showAnalysis(record.answer,team,record.sessions,row)+ '<details class="deeper"><summary>'+gradeName(record.evaluation.verdict)+' · 등급을 정한 이유</summary>'+evaluationView(record.evaluation)+'</details>'+(record.sessions?'<details class="deeper"><summary>'+(base?'내가 AI와 일하는 방식':'대표 사례와 비교')+'</summary>'+comparison(record,id)+'</details>':''):'<p>'+intro+'</p>'
 const action=!team&&row?.canReplace&&row.pendingCases?'':used?'<p>'+(row.awaitingReference?'대표 사례 분석이 끝나면 한 번 더 분석할 수 있습니다.':'이번 분석 기회를 사용했습니다.')+'</p>':'<button class="link" id="previewClaude">'+(raw?'기존 자료 재분석':base?'내 기록 분석':'분석 전 확인')+'　↗</button>'+(!state.admin?'<small>　1회 가능</small>':'')
 return '<section class="report" id="report"><small>'+(team?'TEAM REPORT':'AI DIRECTING REPORT')+(!team&&row?.legacy?'　·　이전 평가':'')+'</small><h2>'+title+'</h2>'+body+action+'</section>'
}
function showAnalysis(a,team,sessions,row){
 if(a.tradeoff){
   const coverage=Object.entries(a.coverage||{})
   const journeys=coverage.filter(([k,t])=>k.startsWith('W')&&typeof t==='object').map(([k,t])=>{
     const i=Number(k.slice(1))-1,task=row?.cases?.[0]?.sources?.[i]?.task||row?.cases?.[i]?.task
     const path=[['처음 맡긴 일',t.start],['대화가 이어진 과정',t.exchange],['판단의 변화',t.shift],['확인 범위',t.limit]]
     return '<details class="path"><summary><i>0'+(i+1)+'</i>'+esc(task||'업무 대화')+'</summary>'+path.map(([l,t])=>'<div class="turn"><b>'+l+'</b><span>'+esc(t)+'</span></div>').join('')+'</details>'
   }).join('')
   const title=team?'팀에서 확인한 차이':'업무를 나눈 방식'
   const block=(label,t)=>'<div class="finding"><h3>'+label+'</h3><p>'+esc(t)+'</p></div>'
   return block(title,a.evidence)+block('발견한 차이',a.risk)+(a.mode==='experiment'?'<section class="experiment"><h3>다음 업무에서 바꿔볼 한 가지</h3><p>'+esc(a.ask)+'</p>'+block('효과를 판단하는 방법',a.check)+'<details><summary>두 업무에 적용해 보면</summary>'+a.transfer.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details></section>':'')+block(a.mode==='limited'?'판단을 보류한 이유':'지금 방식이 더 나은 경우',a.tradeoff)+
    '<details class="deeper"><summary>'+(team?'팀에서 공통으로 확인한 점':'업무별 대화 흐름')+'</summary>'+journeys+block('누적 기록과 비교하면',a.history)+block('주요 사례를 빼고 보면',a.resilience)+'</details>'
 }
 const points=a.mode?[['발견',a.risk],...(a.mode==='experiment'?[['다음에 해볼 일',a.ask],['효과 확인',a.check]]:[])] : [['발견',a.risk],['다음 시도',a.ask],['알 수 있는 것',a.check]]
 const nodes=row?.cases?.[0]?.sources?displayNodes(row):[]
 const scenes=sessions?sessions.map((s,i)=>s.reading?'<div class="reading"><p>'+esc(s.reading)+'</p>'+nodes.filter(n=>s.anchors.includes(n.key)).map(traceButton).join('')+'</div>':'<div class="observation"><b>0'+(i+1)+'</b><div>'+esc(s.move)+'<details><summary>자세히 보기</summary>'+(s.problem?[['처음 문제',s.problem],['업무의 제약과 재량',s.opportunity],['처음 상황',s.usual],['확인 범위',s.possible]].map(([k,v])=>'<p><b>'+k+'</b>　'+esc(v)+'</p>').join(''):'')+axisKeys.map((k,j)=>'<p><b>'+axes[j]+'</b>　'+esc(s[k]||'기록만으로 판단하기 어려워요.')+'</p>').join('')+'</details></div></div>').join(''):''
 const cross=a.mode?'<div class="lesson">'+[['함께 보니 달라진 점',a.evidence],['누적 기록과 대조한 결과',a.history],['가장 눈에 띈 사례를 빼면',a.resilience],['다른 업무에 적용하면',a.transfer?.join(' ')]].filter(x=>x[1]).map(([title,t])=>'<p><b>'+title+'</b><br>'+esc(t)+'</p>').join('')+'</div>':''
 const sources=a.coverage?'<details class="deeper"><summary>자료별 검토 내용</summary>'+Object.entries(a.coverage).map(([k,t])=>'<p><b>'+esc(({W:'업무 대화 ',H:'누적 기록 ',T:'참여자 '})[k[0]]+k.slice(1))+'</b>　'+esc(t)+'</p>').join('')+scenes+'</details>':''
 return (a.mode==='limited'?'<p>서로 다른 업무나 참여자를 비교할 근거가 부족해 등급을 보류했어요.</p>':'')+'<ul class="takeaways">'+points.map(([label,value])=>'<li><b>'+label+'</b><span>'+esc(value)+'</span></li>').join('')+'</ul>'+(cross?'<details class="deeper"><summary>어떻게 판단했나요?</summary>'+cross+'</details>':'')+sources+(a.mode?'':'<details class="deeper"><summary>'+(team?'팀의 공통점과 차이':'실제 대화에서 찾은 근거')+'</summary><div class="lesson">'+scenes+'<p>'+esc(a.evidence)+'</p></div></details>')
}
function spread(row,content,review=''){
 const left=caption(row.pendingCases?'이전 제출 기록':'제출한 기록',esc(row.name))+'<p>대화 제목을 눌러 내용을 확인하세요.</p>'+row.cases.map(evidence).join('')+(state.admin?'<button class="wide" id="home">← 구성원 목록</button>':'')
 const right=panel(row)+'<div class="sideBlock">'+(row.note?'<p>검토 메모　'+esc(row.note)+'</p>':'')+review+'</div>'
 return sheet(left,caption(esc(row.name)+'님의 리포트',row.pendingCases?'새 자료 제출':row.legacy?'이전 평가':'')+replacementView(row)+content,right,actionInfo(esc(row.g||'–'),'',row.pendingCases?'이전 등급':'종합 등급'))
}
function referencePage(){
 const ref=state.reference
 return spread(ref,report('reference',ref.claude))
}
function wireClaude(id){
 bind('replace',()=>{
   replacing=state.admin?state.reference:state.rows[0]
   historyDraft=null;draft=[];step=0;jump('work')
 })

 function expired(e){
   if(e.status!==401)return false
   signInAgain('다시 로그인해 주세요. 저장된 자료는 그대로입니다. 로그인 후 분석 상태를 확인해 주세요.')
   return true
 }
 bind('previewClaude',async()=>{
 const current=state,button=$('previewClaude')
 button.disabled=true
 try{
 const v=await request({op:'claudePreview',id})
 if(current!==state||!button.isConnected)return
 const modal=$('modal')
 modal.innerHTML='<h2>Claude Fable 5.2</h2><p>'+(v.step?v.step+'단계까지 저장했습니다. '+(v.step+1)+'단계부터 이어갑니다. ':v.count+'명의 자료를 세 단계로 분석합니다. ')+'Anthropic API 유료 호출이 '+(3-v.step)+'회 남았습니다. '+(v.limited?'비교할 자료가 부족해 등급은 보류합니다. ':'')+'분석이 끝날 때까지 이 페이지를 열어 두세요.</p>'+(v.input?'<textarea readonly aria-label="전송할 기록">'+esc(JSON.stringify(JSON.parse(v.input),null,2))+'</textarea>':'<p>제출한 자료로 분석합니다. 결과는 전체 마감 후 공개됩니다.</p>')+'<p id="progress">'+(v.ready?(v.previous?'새 해석이 기존 해석을 대체합니다. ':'')+(state.admin?'실행하면 API 사용료가 발생합니다.':'새 해석을 저장하면 1회를 사용합니다. Claude가 등급을 결정합니다. 회사 API 사용료가 발생합니다.'):(state.admin?'Vercel에 ANTHROPIC_API_KEY를 등록하고 재배포하세요.':'현재 분석을 사용할 수 없습니다.'))+'</p><div class="row"><button id="dismiss">닫기</button>'+(v.ready?'<button class="cta" id="runClaude">'+(v.step?'이어서 분석':'전송하고 분석')+'</button>':'')+'</div>'
 modal.showModal()
 bind('dismiss',()=>modal.close())
 bind('runClaude',async()=>{
 const run=$('runClaude'),progress=$('progress')
 run.disabled=true;button.disabled=true
 let step=v.step,data
 try{
 do{
   progress.textContent=['1 / 3　누적 기록과 업무 대화를 함께 읽고 있어요.','2 / 3　특정 사례에 따라 해석이 달라지는지 살펴보고 있어요.','3 / 3　두 분석을 대조해 등급과 해설을 정리하고 있어요.'][step]
   data=await request({op:'claudeRun',id,hash:v.hash,previous:v.previous,step})
   if(data.nextStage!==step+1)break
   step=data.nextStage
 }while(state===current&&step<3)
 if(state!==current)return
 if(run.isConnected)modal.close()
 state=data;render()
 document.querySelector('.report')?.scrollIntoView({block:'start'})
 }catch(e){if(state===current&&!expired(e)){
   progress.textContent=e.message
   if([502,503,504].includes(e.status)){
     run.disabled=false
     run.textContent='저장 상태 확인'
     run.onclick=()=>{modal.close();button.click()}
   }
   if(!modal.open)toast(e.message)
 }}
 finally{button.disabled=false}
 })
 }catch(e){if(state===current&&!expired(e))toast(e.message)}
 finally{button.disabled=false}
 })
}
function details(r){
 return spread(r,report(r.id,r.claude),(state.admin&&!r.pendingCases?'<div class="tools"><h2>검토하기</h2><p>검토 메모는 본인에게도 보입니다.</p>'+r.cases.map((c,j)=>c.sources?'': '<details><summary>'+esc(c.task)+' 수정</summary><label>지시와 답변의 흐름<textarea maxlength="1100" class="smallinput" id="context'+j+'">'+esc(c.context)+'</textarea></label>'+Object.keys(fields).map(k=>'<label>'+fields[k]+'<textarea maxlength="160" class="smallinput" id="story'+j+k+'">'+esc(c.story[k])+'</textarea></label>').join('')+(c.review?Object.entries(flowFields).map(([k,title])=>'<label>'+title+'<textarea maxlength="300" class="smallinput" id="flow'+j+k+'">'+esc(c.review[k])+'</textarea></label>').join(''):codes.map((k,i)=>'<label>'+rules[i][0]+'<textarea class="smallinput" id="ev'+j+k+'">'+esc(c.evidence[k])+'</textarea></label>').join(''))+'</details>').join('')+'<textarea placeholder="확인한 내용이나 수정 이유" id="note">'+esc(r.note)+'</textarea><button id="review" class="cta">검토 완료</button></div>':''))
}
function team(){
 if(!state.rows[active]?.cases&&state.rows.some(u=>u.cases))active=state.rows.findIndex(u=>u.cases)
 const rows=state.rows,done=rows.filter(r=>!r.disabled&&r.status==='확정'),r=rows[active]
 const total=rows.filter(u=>!u.disabled).length,submitted=rows.filter(u=>!u.disabled&&u.cases).length
 const progress=caption('참여 현황',state.released?'마감':'접수 중')+
 [['대상',total],['제출',submitted],['검토 완료',done.length]].map(([key,n])=>'<div class="metric">'+key+meter(n,total)+'<b>'+n+'명</b></div>').join('')
 const summary=caption('등급 분포','검토 완료 기준')+Object.keys(state.guide?.rubric||{}).map(g=>{
   const n=done.filter(u=>u.g===g).length
   return '<div class="metric">'+gradeName(g)+meter(n,done.length)+'<b>'+n+'명</b></div>'
 }).join('')
 if(screen==='group')return sheet(progress+'<p>검토를 마친 구성원의 기록만 팀 분석에 포함합니다.</p><button data-page="team" class="wide">구성원 검토 →</button>',caption('팀 리포트')+(done.length?report('team',state.teamReport):'<p>팀의 공통점과 차이를 확인하려면 먼저 <mark>구성원 두 명 이상</mark>의 기록을 검토하세요.</p>'),summary,actionInfo(done.length,'명','팀 분석 대상'))
 const list=caption('구성원',rows.length+'명')+'<div class="row utility"><button id="blind">'+(blind?'이름 표시':'이름 가리기')+'</button><button id="reload">↻ 새로고침</button></div>'+
 rows.map((u,i)=>'<div class="member '+(active===i&&u.cases?'chosen':'')+'"><button data-person="'+i+'" '+(!u.cases?'disabled':'')+'><b>'+esc(u.name)+'</b><small>'+(u.disabled?'접속 중지':u.pendingCases?'새 자료 제출':esc(u.status))+'</small></button><button data-reset="'+i+'" aria-label="'+esc(u.name)+' 계정 관리">관리</button></div>').join('')+
 '<button class="wide" id="add">＋ 구성원 등록</button><p>관리에서 등록 코드를 다시 발급하거나 접속을 중지할 수 있습니다.</p>'
 const center=r?.cases?panel(r,true):caption('개인별 분석')+'<p>제출한 구성원을 선택하면 여기에 AI 활용 방식과 등급이 표시됩니다.</p>'
 const result=r?.cases?caption('개인 결과',esc(r.name))+'<div class="note">'+(r.pendingCases?'<mark>새 자료 제출</mark> · 분석을 마치면 이전 결과가 바뀝니다.':esc(r.claude?.answer?.pattern||'아직 분석하지 않았습니다.'))+'</div><button class="wide" data-inspect="'+active+'">개인 리포트 보기 ↗</button>':''
 const controls=progress+'<p>'+(state.released?'각자 자신의 결과를 볼 수 있습니다.':'마감하면 제출이 끝나고 각자 자신의 결과를 볼 수 있습니다.')+'</p>'+(!state.released?'<button class="wide" id="release">참여 마감 및 결과 공개</button>':'')+'<div class="sideBlock">'+caption('대표 비교 기준',state.benchmark?'적용 중':'미적용')+'<p>'+(state.reference?'내 평가 '+gradeName(state.reference.g):'내 기록을 등록하세요.')+'</p><button class="wide" id="reference">내 리포트 열기 ↗</button></div>'
 return sheet(list,center,result+'<div class="sideBlock">'+controls+'</div>',r?.cases?actionInfo(esc(r.g||'–'),'','선택한 구성원 · '+esc(r.name))+'<button class="cta" id="detail">리포트 검토 →</button>':actionInfo(submitted,'명','제출 완료'))
}
function guidePage(){
 const {priorities,rubric}=state.guide
 const left=caption('분석 기준')+'<p>AI가 맞혔는지보다 <mark>내가 대화를 어떻게 이끌었는지</mark> 살펴봅니다. 비율은 검토 우선순위입니다. 점수로 합산하지 않습니다.</p>'+priorities.map(([n,w,q])=>'<div class="guideRow"><b>'+n+'　'+w+'%</b><p>'+esc(q)+'</p></div>').join('')
 const center=caption('팀에서 공유한 업무 방법')+(state.cards.length?state.cards.map(t=>'<p class="pre rule">'+esc(t)+'</p>').join(''):'<p>아직 공유한 방법이 없습니다.</p>')+(state.admin?'<label>업무 방법 공유<textarea id="card" placeholder="이름과 기밀을 빼고, 동료가 따라 할 수 있게 적어 주세요."></textarea></label>':'')
 const right=caption('등급별 의미')+Object.entries(rubric).map(([k,v])=>'<div class="guideRow"><b>'+gradeName(k)+'</b><p>'+esc(v)+'</p></div>').join('')+'<div class="note">제출한 대화에 한정된 결과입니다. 인사평가에 쓰지 않습니다.</div>'
 return sheet(left,center,right,state.admin?actionInfo(state.cards.length,'건','공유한 방법')+'<button class="cta" id="publish">전체 공유</button>':'')
}
function menu(r){
 const items=state.admin?[['team','구성원 관리'],['group','팀 리포트'],['reference','내 리포트'],['guide','활용 가이드']]:[['result',r?.cases?'내 리포트':'참여하기'],...(state.guide?[['guide','활용 가이드']]:[])]
 const selected=screen==='result'&&state.admin?'team':screen
 return '<div class="flow">'+items.map(([key,t],i)=>'<button data-page="'+key+'" '+(selected===key?'aria-current="page"':'')+'><i>0'+(i+1)+'</i>'+t+'</button>').join('')+'</div><div class="account">'+(state.admin?'<small>제출　<b>'+state.rows.filter(u=>u.cases&&!u.disabled).length+' / '+state.rows.filter(u=>!u.disabled).length+'</b></small>'+meter(state.rows.filter(u=>u.cases&&!u.disabled).length,state.rows.filter(u=>!u.disabled).length):'')+'<button id="logout">로그아웃</button><b class="avatar">'+esc((state.admin?state.reference?.name:r?.name)?.slice(0,1)||'F')+'</b></div>'
}
function render(){
 if(state.admin)state.rows.forEach((u,i)=>{u.displayName??=u.name;u.name=blind?'사례 '+(i+1):u.displayName})
 let r=state.admin&&screen==='work'?{name:'슈퍼바이저',sample:[1,2,3]}:state.rows[active]
 $('nav').innerHTML=demo?'<select aria-label="체험 화면" id="switch"><option value="start">데모 · 직원 참여</option><option value="report">데모 · 내 결과</option><option value="team">데모 · 대표 화면</option></select>' : ['work','check'].includes(screen)?'<small>대화 제출　/　'+(screen==='check'?'최종 확인':historyDraft?'업무 대화':'누적 기록')+'</small><button id="logout">로그아웃</button>':menu(r)
 function wirePages(){document.querySelectorAll('[data-page]').forEach(el=>el.onclick=()=>{
   const key=el.dataset.page
   if(key==='reference'&&!state.reference){
     if(state.released)return toast('참여가 마감되었습니다.')
     historyDraft=null;draft=[];step=0;jump('work');return
   }
   jump(key)
 })}
 wirePages()
 if(demo){$('switch').value=state.admin?'team':screen==='result'?'report':'start';$('switch').onchange=e=>mock(e.target.value)}
 bind('logout',logout)
 if(screen!=='guide'&&!state.admin&&!r.cases&&(r.submitted||state.released)){
   $('root').innerHTML='<section class="intake"><h2>'+(r.submitted?'제출을 마쳤습니다.':'참여가 마감됐습니다.')+'</h2>'+(r.submitted?'<p>'+(r.done?'분석이 끝났습니다.':'제출한 내용은 수정할 수 없습니다.')+' 전체 참여가 마감되면 여기에서 내 결과를 확인할 수 있습니다.</p>'+(!r.done&&!r.selfUsed?'<button id="previewClaude" class="cta">내 기록 분석하기</button>':''):'')+' <button class="link" id="reload">상태 새로고침</button></section>'
   const status=$('root').innerHTML
   $('root').innerHTML=sheet(caption('참여 상태')+'<p>'+(r.submitted?'제출 완료':'마감')+'</p>',status,caption('결과 확인')+'<p>참여가 마감되면 이곳에서 본인 결과를 확인할 수 있습니다.</p>')
   wireClaude(r.id);bind('reload',()=>call('load'));return
 }
 $('root').innerHTML=(screen==='reference'?referencePage():screen==='work'?work(r):screen==='check'?check():screen==='guide'?guidePage():['team','group'].includes(screen)?team():details(r))+'<footer>THE FROM　 /　 AI와 일하는 방식　　'+(demo?'시연용 가상 데이터 · 저장되지 않습니다':'사내 교육용 · 개인 결과 공유 금지')+'</footer>'
 wirePages()
 const bar=document.querySelector('.actionbar')
 const analyze=$('replace')||$('previewClaude')
 if(bar&&analyze)bar.append(analyze)
 document.querySelectorAll('#root [data-source]').forEach(el=>el.onclick=()=>openTrace(el.dataset.source))
 document.querySelectorAll('[data-node]').forEach(el=>el.onclick=()=>openNode(+el.dataset.node))
 if(screen==='reference'){map3d([state.reference]);wireClaude('reference');bind('home',()=>jump('team'))}
 if(screen==='work'){
 if(state.admin||replacing){document.querySelector('.rail').insertAdjacentHTML('beforeend','<button class="wide" id="exitRef">← 돌아가기</button>');bind('exitRef',()=>{historyDraft=null;const page=replacing?(state.admin?'reference':'result'):'team';replacing=null;draft=[];step=0;jump(page)})}
 wireWork(r)
 }
 if(screen==='check'){
 bind('restart',()=>{if(confirm('작성 중인 두 단계의 내용이 지워집니다. 처음부터 시작할까요?')){historyDraft=null;draft=[];jump('work')}})
 bind('back',()=>jump('work'));bind('send',()=>{if(!$('safe').checked)return toast('요약 내용을 확인한 뒤 체크해 주세요.');const allowPhrases=!!$('phrases')?.checked,cases=sharing(draft,allowPhrases),packet={cases,allowPhrases,h:state.forms.h,w:state.forms.w};replacing?call('replace',{...packet,rev:replacing.rev}):state.admin?call('reference',packet):call('submit',{...packet,consent:$('consent').checked})})
 }
 if(screen==='group')wireClaude('team')
 if(screen==='team'){
 bind('release',()=>{if(confirm('전체 참여를 마감할까요? 이후 새 제출을 받지 않으며, 직원에게 본인 결과와 평가 기준이 공개됩니다. 되돌릴 수 없습니다.'))call('release')})
 bind('reference',()=>{if(state.released&&!state.reference)return toast('참여가 마감되었습니다.');historyDraft=null;step=0;draft=[];jump(state.reference?'reference':'work')})
 const select=i=>{active=i;render();document.querySelector('.panel')?.scrollIntoView({block:'center'})}
 if(state.rows[active]?.cases)map3d([state.rows[active],...colleagues(state.rows[active])],null,u=>select(state.rows.indexOf(u)))
 document.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>select(+b.dataset.person))
 document.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>{active=+b.dataset.inspect;jump('result')})
 document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>manage(state.rows[+b.dataset.reset]))
 bind('blind',()=>{blind=!blind;render()});bind('add',()=>manage())
 bind('detail',()=>jump('result'));bind('reload',()=>demo?render():call('load'))
 }
 if(screen==='result'){
 map3d([r])
 wireClaude(r.id)
 bind('home',()=>jump('team'))
 bind('review',()=>{
 let cases=r.cases.map((c,j)=>c.sources?c:({...c,context:$('context'+j).value.trim(),story:Object.fromEntries(Object.keys(fields).map(k=>[k,$('story'+j+k).value.trim()])),review:c.review?Object.fromEntries(Object.keys(flowFields).map(k=>[k,$('flow'+j+k).value.trim()])):undefined,evidence:c.review?{}:Object.fromEntries(codes.map(k=>[k,$('ev'+j+k).value.trim()]).filter(x=>x[1]))}))
 if($('note').value.trim().length<3)return toast('검토 메모를 세 글자 이상 작성해 주세요.')
 call('review',{cases,id:r.id,rev:r.rev,note:$('note').value})
 })
 }
 bind('publish',()=>{if($('card').value.trim().length<12)return toast('12자 이상 입력하세요.');if(confirm('개인 정보와 고객 정보를 제거했나요? 전 직원에게 공개합니다.'))call('card',{body:$('card').value})})
}
function manage(u){
 const m=$('modal')
 m.innerHTML='<div class="row"><h2>'+(u?'계정 관리':'직원 등록')+'</h2><button id="close">닫기 ×</button></div>'+(u?'<p>'+esc(u.name)+'　'+esc(u.email||'시연 계정')+'</p><div class="row"><button id="rekey" '+(u.disabled?'disabled':'')+'>등록 코드 재발급</button><button class="ghost" id="toggle">'+(u.disabled?'접속 허용':'접속 중지')+'</button></div>':'<label>이름<input id="newName" maxlength="32"></label><label>사내 메일<input id="newMail" type="email" placeholder="name@from.co.kr"></label><p>발급된 일회용 코드를 본인에게만 전달해 주세요.</p><button class="cta" id="create">등록 코드 발급</button>')
 m.showModal();bind('close',()=>m.close())
 bind('create',()=>{const name=$('newName').value.trim(),email=$('newMail').value.trim();if(!name||!email)return;m.close();call('add',{name,email})})
 bind('toggle',()=>{if(confirm(u.disabled?'접속을 허용할까요?':'기존 로그인도 종료됩니다. 접속을 중지할까요?')){m.close();call('toggle',{id:u.id,disabled:!u.disabled})}})
 bind('rekey',()=>{if(confirm('기존 로그인과 비밀번호가 만료됩니다. 새 코드를 발급할까요?')){m.close();call('reset',{id:u.id})}})
}
async function request(data){
 let r=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const v=await r.json().catch(()=>{throw Object.assign(Error('응답을 확인하지 못했습니다. 다시 실행하기 전에 새로고침해서 분석 상태를 확인해 주세요.'),{status:r.status})})
 if(!r.ok)throw Object.assign(Error(v.error||'잠시 후 다시 시도해 주세요.'),{status:r.status})
 return v
}
async function logout(){try{await request({op:'logout'});location.replace('/')}catch{toast('로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.')}}
function login(first=false){
 screen='login';historyDraft=null;replacing=null;state=null;draft=[];step=active=0;$('nav').innerHTML=''
 $('root').innerHTML='<div class="entry"><div class="skyLogin"><small>THE FROM　/　AI DIRECTING</small><h1>AI와 일하는 방식</h1>'+scene()+'</div><form id="entry"><h2>'+(first?'처음 접속하시나요?':'로그인')+'</h2><label>이름<input id="person" autocomplete="name" maxlength="32" required></label><label>사내 메일<input id="mail" type="email" placeholder="name@from.co.kr" autocomplete="username" required></label>'+(first?'<label>일회용 등록 코드<input id="activation" autocomplete="off" required></label>':'')+'<label>'+(first?'새 비밀번호 · 12자 이상':'비밀번호')+'<input id="pw" type="password" autocomplete="'+(first?'new-password':'current-password')+'" minlength="12" maxlength="128" required></label>'+(first?'<label>비밀번호 확인<input id="again" type="password" autocomplete="new-password" required></label>':'')+'<button class="cta" id="enter">'+(first?'비밀번호 설정하고 시작하기':'로그인')+'</button><button type="button" class="link" id="mode">'+(first?'로그인으로 돌아가기':'등록 코드로 처음 시작하기')+'</button><div id="issue" role="alert"></div></form></div>'
 map3d([{a:[6,6,6]}],null,null,true)
 bind('mode',()=>login(!first))
 $('entry').onsubmit=async e=>{
 e.preventDefault()
 if(first&&$('again').value!==$('pw').value){$('issue').textContent='비밀번호가 서로 다릅니다.';return}
 $('issue').textContent='';$('enter').disabled=true
 try{await request({op:first?'activate':'login',email:$('mail').value,name:$('person').value,password:$('pw').value,code:$('activation')?.value});await call('load')}
 catch(e){$('issue').textContent=e.message}
 finally{if($('enter'))$('enter').disabled=false}
 }
}
if(demo)mock('start')
else request({op:'load'}).then(v=>{state=v;jump(landing(v))}).catch(e=>{login();if(e.message!=='로그인이 필요합니다.')$('issue').textContent=e.message})
