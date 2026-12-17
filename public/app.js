const demo=false,$=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let blind=false,state,step=0,draft=[],active=0,screen='work',timer
function toast(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',4200)}
function bind(id,fn){if($(id))$(id).onclick=fn}
function jump(v){screen=v;render();scrollTo(0,0)}
function box(title,txt,link=false){
 $('modal').innerHTML='<h2>'+title+'</h2><p>아래 내용을 복사해 주세요.</p><textarea readonly id="manual">'+esc(txt)+'</textarea><div class="row"><button id="close">닫기</button><button class="cta" id="copyManual">복사하기</button></div>'
 $('modal').showModal();$('manual').select();bind('close',()=>$('modal').close());bind('copyManual',async()=>{try{await navigator.clipboard.writeText(txt);$('modal').close();toast('복사했습니다.')}catch{$('manual').select();document.execCommand('copy')}})
}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('복사했습니다. 대화 마지막에 붙여넣고 실행해 주세요.')}catch{box('안내문',t)}}
const example=['제안 발표','제품 소개','예약 화면']
const intents=['기억나지 않음','정해진 일 맡기기','새로운 길 찾기','선택지 비교하기','내 생각에 반론 듣기']
const outcomes=['아직 모름','실제로 사용','효과를 확인함','사용 안 함']
const stories=[
 ['제안서에 성공 사례를 더 넣으려 했다.','심사위원이 포기할 이유부터 찾아보자고 했다.','예산이 불안하다는 지적에 사례를 덜고 첫 달의 비용부터 보여줬다.','첫 장이 회사 연혁에서 한 달짜리 실험 계획으로 바뀌었다.','심사 결과에 어떤 영향을 줬는지는 모른다.'],
 ['제품의 빠른 속도를 강조하려 했다.','속도보다 기다리는 동안 할 일을 보여주자고 했다.','구매자가 바로 비교할 수 있도록 시간 수치는 남기고 일상 장면을 더했다.','첫 화면에 수치와 생활 예시를 함께 담았다.','구매로 이어졌는지는 확인하지 못했다.'],
 ['예약 화면의 입력 단계를 줄이려 했다.','예약을 취소하는 이유를 먼저 살펴보자고 했다.','테스트에서 날짜를 착각한 사람이 있어 확인 단계는 남겼다.','단계 수는 같지만 날짜와 요일을 크게 표시했다.','테스트 참여자가 적어 다른 사용자에게도 통할지는 모른다.']]
function fake(v,i){
 let cases=[1,2,3].map((slot,j)=>({slot,task:example[j],complete:true,intent:[1,2,3][j],outcome:[1,0,2][j],follow:j===2?'다음 시연에선 세 명 모두 날짜를 정확히 읽었다.':'',story:Object.fromEntries(Object.keys(fields).map((k,n)=>[k,stories[j][n]])),evidence:Object.fromEntries(codes.flatMap((k,t)=>+v[t]>(j+t)%3?[[k,'가상 사례 '+(j+1)+' · '+rules[t][1]]]:[]))}))
 return {name:['이서윤','김태윤','오지우','한수현','정유진','박지민','윤시원','이하늘'][i],id:i,sample:[1,2,3],status:'확정',cases,consent:true,rev:0,...score(cases)}
}
function mock(view){
 let rows=['332233221210','333333333322','112111111000','322332322221','212121121010','111111111111','122122222110','221112120110'].map(fake)
 if(view==='start')rows=[{name:'이서윤',sample:[1,2,3],status:'미제출'}]
 if(view==='report')rows=rows.slice(0,1)
 if(view==='team')rows[7].status='검토 중'
 state={rows,admin:view==='team',cards:['제안서에 한 장을 더 넣기 전에 AI에게 물어보세요. “이 제안을 버릴 이유가 단 하나라면?” 그 답을 첫 장에서 풀 수 있는지 봅니다.']}
 active=0;step=0;draft=[];jump(view==='team'?'team':view==='report'?'result':'work')
}
async function call(op,data={}){
 if(demo){
 if(op==='analysis')state.rows[0].analysis=data.analysis
 if(op==='submit'){Object.assign(state.rows[0],data,score(data.cases),{status:'검토 중'})}
 if(op==='review')Object.assign(state.rows[active],data,score(data.cases),{status:'확정'})
 if(op==='card')state.cards.unshift(data.body)
 if(op==='add'||op==='reset'||op==='toggle'){toast('데모에서는 계정이 변경되지 않습니다.');return}
 }else{
 try{
 let r=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data})}),v=await r.json()
 if(!r.ok){if(r.status===401)login(false);toast(v.error);return}
 state=v
 }catch{toast('저장 여부를 확인하려면 새로고침하세요.');return}
 }
 if(op==='reference'){draft=[];step=0;jump('reference');return}
 jump(state.admin?'team':state.rows[0].cases?'result':'work')
 if(state.activation){box('일회용 등록 코드 · 24시간 유효',state.activation);delete state.activation}
}
function scene(){return '<div class="space"><canvas tabindex="0" aria-label="업무 대화 세 건과 내 위치. 드래그 또는 방향키로 회전"></canvas><div class="vizbar"><button id="pause">회전</button><button id="resetView">↺ 처음 시점</button></div></div>'}
function openNode(i){
 if(screen==='login')return
 if(screen==='work'){
 if(i>draft.length)return toast('앞 대화의 답변부터 가져와 주세요.')
 if(i!==step&&$('answer')?.value&&!draft[step]&&!confirm('입력 중인 답변을 닫고 이동할까요?'))return
 if(i!==step){step=i;render()}$('instruction').scrollIntoView({behavior:'smooth',block:'center'});return
 }
 const c=(screen==='reference'?state.reference:state.rows[active]).cases[i]
 $('modal').innerHTML='<div class="row"><b>대화 0'+(i+1)+'</b><button id="dismiss">닫기 ×</button></div>'+evidence(c).replace('<details>','<details open>')
 $('modal').showModal();bind('dismiss',()=>$('modal').close())
}
function parse(t,slot){
 let x=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1))
 if(x.slot!==slot||x.complete!==true||typeof x.task!=='string'||x.task.trim().length<2||x.task.length>60||!x.evidence||Object.getPrototypeOf(x.evidence)!==Object.prototype)throw Error()
 for(let [k,v] of Object.entries(x.evidence))if(!codes.includes(k)||typeof v!=='string'||v.trim().length<8||v.length>200)throw Error()
 let story=Object.fromEntries(Object.keys(fields).map(k=>{let v=x.story?.[k];if(typeof v!=='string'||v.trim().length<2||v.length>160)throw Error();return [k,v.trim()]}))
 return {...readCoach(x),...readContext(x),slot,task:x.task.trim(),complete:true,story,evidence:x.evidence}
}
function narrative(c){return (c.context?'<div class="story"><small>지시와 답변의 흐름</small><div>'+esc(c.context)+'</div></div>':'')+(c.intent!=null?'<div class="story"><small>처음 기대한 일</small><div>'+intents[c.intent]+'</div></div>':'')+Object.entries(fields).map(([k,title])=>'<div class="story"><small>'+title+'</small><div>'+esc(c.story[k])+'</div></div>').join('')+(c.outcome!=null?'<div class="story"><small>본인 응답</small><div>'+outcomes[c.outcome]+' '+esc(c.follow)+'</div></div>':'')}
function evidence(c){return '<details><summary>'+esc(c.task)+'</summary>'+narrative(c)+'<details><summary>행동 근거 보기</summary>'+Object.entries(c.evidence).map(([k,v])=>'<p><b>'+rules[codes.indexOf(k)][0]+'</b>　'+esc(v)+'</p>').join('')+'</details></details>'}
function work(r){
 let title=['가장 최근 업무부터 시작하세요.','이전 업무로 넘어갈게요.','마지막 한 건입니다.'][step]
 let guide=['주로 사용하는 AI에서 가장 최근에 진행한 주요 업무 대화를 열어주세요.','같은 AI에서 방금 선택한 업무보다 앞서 진행한 주요 업무 대화를 열어주세요.','앞에서 고른 두 업무보다 먼저 진행한 주요 업무 대화를 열어주세요.'][step]
 return '<div class="worktop"><div><small>'+esc(r.name)+'님의 AI 디렉팅</small><h1>최근 업무 대화 세 건</h1></div><div class="counter">0'+draft.length+' <small>/ 03</small></div></div><div class="worksky">'+scene()+'</div><div class="chapters">'+['가장 최근','그 이전','그보다 앞선 대화'].map((n,i)=>'<button data-step="'+i+'" class="'+(i===step?'here':'')+'" '+(i>draft.length?'disabled':'')+'><i>0'+(i+1)+'</i> '+esc(draft[i]?.task||n)+(draft[i]?' ✓':'')+'</button>').join('')+'</div><section class="desk" id="instruction"><div><h2>'+title+'</h2><p>'+guide+'<br>안내문을 복사해 대화 마지막에 붙여넣고 실행해 주세요.</p><button id="copy" class="cta">안내문 복사하기　⧉</button></div><div class="response"><textarea aria-label="AI 답변" id="answer" placeholder="AI가 방금 작성한 답변을 여기에 붙여넣어 주세요."></textarea><div id="preview"></div><div class="row">'+(demo?'<button id="fill" class="link">데모 답변 사용</button>':'<small>개인 대화는 제외해 주세요.</small>')+'<button class="cta" id="next" disabled>'+(step===2?'제출 전 확인':'다음 대화')+'　→</button></div></div></section><small>대화 원문은 제출하지 않습니다. 본인과 슈퍼바이저만 요약과 결과를 봅니다. 새로고침하면 입력이 사라집니다.</small>'
}
function wireWork(r){
 map3d([{a:[6,6,6]}],null,null,true)
 document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>openNode(+b.dataset.step))
 bind('copy',()=>copy(promptFor(r.sample[step])))
 let field=$('answer'),pending
 field.oninput=()=>{
 try{pending=parse(field.value,r.sample[step]);field.hidden=true;$('instruction').classList.add('filled');$('preview').innerHTML='<button class="link" id="redo">다시 붙여넣기</button>'+evidence(pending).replace('<details>','<details open>')+'<label>처음에 AI에게 뭘 기대했나요?<br><select id="intent">'+intents.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('')+'</select></label><label>그 뒤에 어떻게 됐나요?<br><select id="outcome">'+outcomes.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('')+'</select></label><input id="follow" maxlength="140" placeholder="확인한 변화가 있다면 한 줄로 적어주세요"><small>점수에 반영하지 않아요. 이름과 기밀은 빼주세요.</small>';$('next').disabled=false;bind('redo',()=>{$('instruction').classList.remove('filled');field.hidden=false;field.value='';$('preview').innerHTML='';$('next').disabled=true;field.focus()})}
 catch{$('preview').innerHTML='<p class="error">이 업무의 답변을 읽지 못했습니다. 배정된 대화에서 안내문을 다시 실행하고 전체 답변을 붙여넣으세요.</p>';$('next').disabled=true}
 }
 function set(x){field.value=JSON.stringify(x);field.oninput()}
 if(draft[step]){set(draft[step]);$('intent').value=draft[step].intent;$('outcome').value=draft[step].outcome;$('follow').value=draft[step].follow}
 bind('fill',()=>set(fake('332233221210',0).cases[step]))
 bind('next',()=>{if(draft.some((c,i)=>i!==step&&c.task===pending.task))return toast('같은 업무명이 있습니다. AI에 업무명을 더 구체적으로 요청하세요.');pending.intent=+$('intent').value;pending.outcome=+$('outcome').value;pending.follow=$('follow').value.trim();if(pending.outcome===2&&pending.follow.length<3)return toast('확인한 변화를 한 줄로 적어주세요.');draft[step]=pending;if(step===2)jump('check');else{step++;jump('work')}})
}
function check(){
 if(state.admin)return '<button id="back">← 답변 수정</button><h1>내 기준 사례 등록</h1><p>세 대화는 슈퍼바이저만 열람합니다. 분석 후 세 항목의 횟수만 직원에게 보입니다.</p>'+draft.map(evidence).join('')+'<label><input id="safe" type="checkbox"> 이름과 기밀을 뺐습니다.</label><button class="cta" id="send">기준 사례 등록</button>'

 return '<div class="split"><div><div class="cap">FINAL CHECK</div><h1>제출할 내용을<br><em>확인하세요.</em></h1><p>요약과 결과는 본인과 슈퍼바이저에게만 보입니다. 잘못된 기록은 검토 단계에서 수정할 수 있습니다.</p></div><div class="paper">'+draft.map(evidence).join('')+'<label><input type="checkbox" id="safe"> 내용을 확인했고, 이름과 기밀을 뺐어요.</label><label><input type="checkbox" id="consent"> 팀에 제 방법을 소개할 의향이 있어요. (선택)</label><button class="cta" id="send">요약 세 건 보내기　↗</button><button id="back">← 답변 수정</button></div></div>'
}
function target(r){
 if(r.g==='S')return null
 const next='SABCD'['SABCD'.indexOf(r.g)-1],need=next==='S'&&r.strong<2
 let best,cost=Infinity
 for(let x=r.a[0];x<=12;x++)for(let y=r.a[1];y<=12;y++)for(let z=r.a[2];z<=12;z++){
 let a=[x,y,z],v=a.reduce((t,n,i)=>t+(n-r.a[i])**2,0)
 if(grade(a,true)===next&&v<cost){best=a;cost=v}
 }
 return best&&{a:best,next,need}
}
function stats(a){return '<div class="stat">'+axes.map((n,i)=>'<span><small><i>'+'XYZ'[i]+'</i>　'+n+'</small><b>'+a[i]+' <small>/ 12</small></b><div class="track"><div style="width:'+a[i]*100/12+'%"></div></div></span>').join('')+'</div>'}
function colleagues(r){return state.rows.filter(u=>u!==r&&!u.disabled&&u.cases)}
function panel(r,team=false){
 const others=team?colleagues(r):[]
 const hint=others.length?'보라색 마름모를 누르면 해당 구성원의 결과가 열립니다.':'대화 번호를 누르면 확인된 행동을 볼 수 있습니다.'
 const who=team?esc(r.name):'내 위치'
 const legend=others.length?'<span><b class="peer">◆</b> 다른 구성원 '+others.length+'명</span>':!team&&target(r)?'<span><b class="amber">●</b> 다음 위치 예시</span>':''
 return '<div class="panel"><div class="row topaxis"><h2>'+esc(r.name)+'님의 AI 디렉팅</h2><small>'+hint+'</small></div>'+scene()+'<div class="chapters">'+r.cases.map((c,i)=>'<button data-node="'+i+'"><i>0'+(i+1)+'</i> '+esc(c.task)+' ↗</button>').join('')+'</div><div class="legend"><span><i>◉</i> '+who+'　'+r.a.join(' / ')+'</span>'+legend+'<span>01–03　업무 대화별 행동 수</span></div>'+stats(r.a)+'</div>'
}
const behaviorKeys=['frame','steer','learn']
function comparison(record,id){
 if(!record?.sessions)return ''
 const mine=behaviorKeys.map(k=>record.sessions.filter(s=>s[k]).length)
 const ref=id==='reference'?null:state.benchmark
 const relative=record.relative
 const axis=behaviorKeys.indexOf(relative?.axis)
 const current=ref&&axis>=0&&ref.every((n,i)=>n===relative.baseline[i])
 const insight=current?'<div class="contrast"><b>'+axes[axis]+'　본인 '+mine[axis]+'건 · 대표 '+ref[axis]+'건</b><p>'+esc(relative.insight)+'</p></div>':ref?'<small>현재 기준으로 집계한 횟수입니다. 이 해석에는 대표와의 비교가 포함되지 않았습니다.</small>':''
 return '<div class="compare"><h3>'+(id==='reference'?'내 비교 기준':'대표 사례와 비교')+'</h3>'+insight+'<p>세 대화에서 각 행동을 확인한 횟수입니다. 기록이 부족한 경우도 있어요.</p>'+
 axes.map((n,i)=>'<div class="row"><b>'+n+'</b><span>본인 '+mine[i]+' / 3</span>'+(ref?'<span>대표 '+ref[i]+' / 3</span>':'')+'</div>').join('')+
 (ref?'<small>상대 비교는 등급에 반영하지 않습니다.</small>':id==='reference'?'<small>직원에게는 위 세 숫자만 공개됩니다.</small>':'<small>대표 사례를 분석하면 여기에 비교 결과가 표시됩니다.</small>')+'</div>'
}
function report(id,raw){
 const team=id==='team',base=id==='reference'
 if(demo||(!state.admin&&team))return ''
 const row=state.rows[active],used=!state.admin&&row?.selfUsed
 const record=raw?.previous?null:raw
 const title=record?esc(record.answer.pattern):team?'팀은 AI를 어떻게 이끌었을까?':base?'내 대화 세 건을 비교 기준으로 설정하기':'나는 AI를 어떻게 이끌었을까?'
 const intro=team?'팀원들이 AI의 제안을 다룬 방식을 비교합니다.':base?'분석이 끝나면 세 가지 행동을 확인한 횟수만 직원에게 보입니다.':'세 대화에서 AI의 답을 받고 어떻게 다음 지시를 내렸는지 비교합니다.'
 const body=record?'<small>'+new Date(record.at).toLocaleDateString('ko-KR')+' · '+record.count+'명 · '+record.count*3+'건</small>'+showAnalysis(record.answer,team,record.sessions)+comparison(record,id):'<p>'+intro+'</p>'
 const action=used?'<p>'+(row.awaitingReference?'대표 사례 분석이 끝나면 한 번 더 분석할 수 있습니다.':'이번 분석 기회를 사용했습니다.')+'</p>':'<button class="link" id="previewClaude">'+(raw||!state.admin?'다시 분석하기':base?'기준 분석 시작':'전송할 내용 확인')+'　↗</button>'+(!state.admin?'<small>　1회 가능</small>':'')
 return '<section class="report"><small>CLAUDE　 /　 FABLE 5.2</small><h2>'+title+'</h2>'+body+action+'</section>'
}
function showAnalysis(a,team,sessions){
 const labels={evidence:team?'우리 팀의 공통점과 차이':'세 대화를 함께 보면',risk:'이 방식이 아쉬워지는 순간',ask:'다음 대화에서 바꿀 한 가지',check:'무엇이 달라지면 성공일까요?'}
 const scenes=sessions?sessions.map((s,i)=>'<div class="observation"><b>0'+(i+1)+'</b><div>'+esc(s.move)+'<details><summary>행동별 근거</summary>'+behaviorKeys.map((k,j)=>'<p><b>'+axes[j]+'</b>　'+esc(s[k]||'기록만으로 판단하기 어려워요.')+'</p>').join('')+'</details></div></div>').join(''):''
 return '<div class="lesson">'+scenes+Object.entries(labels).map(([k,title])=>'<h3>'+title+'</h3><p>'+esc(a[k])+'</p>').join('')+'</div>'
}
function referencePage(){
 const ref=state.reference
 const rubric=rules.map(([name,desc],i)=>'<details><summary>'+codes[i]+'　'+name+'　'+ref.hits[i]+' / 3</summary><p>'+desc+'</p>'+ref.cases.map((c,j)=>'<p>0'+(j+1)+'　'+esc(c.evidence[codes[i]]||'기록 없음')+'</p>').join('')+'</details>').join('')
 return '<button class="back" id="home">← 팀으로</button><section class="mygrade"><div><small>내 AI 디렉팅 등급</small><h1>'+ref.g+'등급　<small>'+ref.total+' / 36점</small></h1></div><p>직원과 같은 기준으로 계산했습니다.<br>내 등급과 업무 내용은 나만 볼 수 있습니다.</p></section>'+panel(ref)+'<details class="marks"><summary>12개 항목별 점수와 근거</summary>'+rubric+'</details>'+report('reference',ref.claude)+'<h2>제출한 세 대화</h2>'+ref.cases.map(evidence).join('')
}
function wireClaude(id){
 bind('previewClaude',async()=>{
 const current=state,button=$('previewClaude')
 button.disabled=true
 try{
 const v=await request({op:'claudePreview',id})
 if(current!==state||!button.isConnected)return
 const modal=$('modal')
 modal.innerHTML='<h2>Claude Fable 5.2</h2><p>'+v.count+'명 · 업무 '+v.count*3+'건을 Anthropic API로 보냅니다. 이름이나 기밀이 있으면 전송하지 마세요.</p><textarea readonly aria-label="전송할 기록">'+esc(JSON.stringify(JSON.parse(v.input),null,2))+'</textarea><p id="progress">'+(v.ready?(v.previous?'새 해석이 기존 해석을 대체합니다. ':'')+(state.admin?'실행하면 API 사용료가 발생합니다.':'새 해석을 저장하면 1회를 사용합니다. 등급은 그대로입니다. 회사 API 사용료가 발생합니다.'):(state.admin?'Vercel에 ANTHROPIC_API_KEY를 등록하고 재배포하세요.':'현재 분석을 사용할 수 없습니다.'))+'</p><div class="row"><button id="dismiss">닫기</button>'+(v.ready?'<button class="cta" id="runClaude">전송하고 분석</button>':'')+'</div>'
 modal.showModal()
 bind('dismiss',()=>modal.close())
 bind('runClaude',async()=>{
 const run=$('runClaude'),progress=$('progress')
 run.disabled=true;button.disabled=true
 progress.textContent='세부 기록을 비교하고 있습니다. 창을 닫아도 요청은 계속됩니다.'
 try{
 const data=await request({op:'claudeRun',id,hash:v.hash,previous:v.previous})
 if(state!==current)return
 if(run.isConnected)modal.close()
 state=data;render()
 document.querySelector('.report')?.scrollIntoView({block:'start'})
 }catch(e){if(state===current){progress.textContent=e.message;toast(e.message)}}
 finally{button.disabled=false}
 })
 }catch(e){toast(e.message)}
 finally{button.disabled=false}
 })
}
function details(r){
 const t=target(r)
 return (state.admin?'<button class="back" id="home">← 팀으로</button>':'')+panel(r)+report(r.id,r.claude)+'<small>'+esc(r.name)+' · '+esc(r.status)+'</small><h2>분석에 사용한 세 대화</h2>'+r.cases.map(evidence).join('')+
'<details class="marks"><summary>별도 집계 · 제출한 행동 기록과 등급</summary><h2>'+r.g+'　'+r.total+' / 36</h2><p>제출·검토한 12개 항목으로 계산합니다. Claude의 대화 분석과 대표 비교는 점수에 들어가지 않습니다.</p><p>'+esc(r.note)+'</p>'+(t?'<p>'+t.next+'등급 좌표 예시　'+t.a.join(' · ')+(t.need?'　두 업무에서 새 제안부터 적용과 배움까지 확인해야 해요.':'')+'</p>':'')+rules.map(([name,desc],i)=>'<details><summary><i>'+codes[i]+'</i>　'+name+'　'+r.hits[i]+' / 3</summary><p>'+desc+'</p>'+r.cases.map(c=>'<p>'+esc(c.task)+'　'+esc(c.evidence[codes[i]]||'기록 없음')+'</p>').join('')+'</details>').join('')+'</details>'+(state.admin?'<div class="tools"><h2>검토하기</h2><p>근거가 없거나 중복된 칸은 비워주세요. 수정 내용과 메모는 본인에게 보입니다.</p>'+r.cases.map((c,j)=>'<details><summary>'+esc(c.task)+' 수정</summary><label>지시와 답변의 흐름<textarea maxlength="500" class="smallinput" id="context'+j+'">'+esc(c.context)+'</textarea></label>'+Object.keys(fields).map(k=>'<label>'+fields[k]+'<textarea maxlength="160" class="smallinput" id="story'+j+k+'">'+esc(c.story[k])+'</textarea></label>').join('')+codes.map((k,i)=>'<label>'+rules[i][0]+'<textarea class="smallinput" id="ev'+j+k+'">'+esc(c.evidence[k])+'</textarea></label>').join('')+'</details>').join('')+'<textarea placeholder="확인한 내용이나 수정 이유" id="note">'+esc(r.note)+'</textarea><button id="review" class="cta">검토 완료</button></div>':'')
}
function team(){
 if(!state.rows[active]?.cases&&state.rows.some(u=>u.cases))active=state.rows.findIndex(u=>u.cases)
 let rows=state.rows,o=org(rows.filter(r=>!r.disabled)),done=rows.filter(r=>!r.disabled&&r.status==='확정'),r=rows[active]
 const samples=done.flatMap(u=>u.cases.map(c=>({...c,user:u}))),picked=samples.filter(c=>c.user.consent&&c.evidence.Y3&&c.evidence.Y1).sort((a,b)=>+(b.outcome===2)-+(a.outcome===2))[0]
 let s='<div class="row"><div class="cap">THE FROM　 /　 TEAM VIEW</div><div><button id="blind">'+(blind?'이름 표시':'이름 가리기')+'　</button><button class="ghost" id="add">＋ 직원 등록</button></div></div>'
 if(!demo)s+='<div class="row refbar"><span>'+(state.reference?'내 등급 '+state.reference.g+' · '+state.reference.total+'/36　':'')+'대표 기준　'+(state.benchmark?'적용 중 · '+state.benchmark.join(' / '):state.reference?'세 건 제출 완료 · 분석 전':'등록 전')+'</span><button id="reference" class="link">'+(state.reference?'내 기준 사례 보기':'내 대화 세 건 등록')+' ↗</button></div>'
 if(r?.cases){
 s+=panel(r,true)+(done.length?report('team',state.teamReport):'<p>검토가 끝난 업무가 생기면 Claude 팀 분석을 실행할 수 있습니다.</p>')+'<div class="board"><div class="copy"><h1>우리 팀이<br>배울 만한 한 수.</h1>'+(picked?'<small>'+esc(picked.user.name)+'　 /　 '+esc(picked.task)+'</small><div class="take"><p>'+esc(picked.story.decision)+'</p><button class="link" data-inspect="'+rows.indexOf(picked.user)+'">이 동료의 세 장면　↗</button></div>':'<p>공유에 동의한 사례를 검토하면 여기에 나타나요.</p>')+'<p>검토한 '+samples.length+'건 중 '+samples.filter(c=>c.evidence.Y1&&c.evidence.Y3).length+'건에서 AI가 다른 방법을 제안했고, 사람이 선택한 이유를 남겼어요.</p><small>효과를 확인했다고 응답한 업무　'+samples.filter(c=>c.outcome===2).length+'건</small></div></div><div><h2>다음에 함께 연습할 일</h2><p>기록에 적게 나온 순서예요. 펼치면 공유에 동의한 동료를 볼 수 있어요.</p>'
 if(o)s+='<details><summary>처음 기대한 일에 따라 결과가 달랐나요?</summary><p>새 제안을 이유 있게 다룬 건수와 전체 건수입니다. 본인이 기억한 의도별로 나눴어요.</p>'+intents.map((n,i)=>{const a=samples.filter(c=>c.intent===i);return a.length?'<div class="row"><span>'+n+'</span><b>'+a.filter(c=>c.evidence.Y1&&c.evidence.Y3).length+' / '+a.length+'건</b></div>':''}).join('')+'</details>'
 if(o)s+=codes.map((k,i)=>[done.filter(u=>u.hits[i]).length,i]).sort((a,b)=>a[0]-b[0]).slice(0,3).map(([n,i])=>'<details><summary>'+rules[i][0]+'　<i>'+n+' / '+done.length+'명</i></summary><p>함께 배울 동료　'+(done.filter(u=>u.consent&&u.hits[i]>=2).map(u=>esc(u.name)).join(', ')||'미정')+'</p><p>'+rules[i][2]+'</p></details>').join('')
 s+='<button id="detail" class="link">'+esc(r.name)+'님 근거 검토　→</button></div>'}
 return s+'<div class="rule"><b>검토 완료 '+done.length+' / '+rows.filter(u=>!u.disabled).length+'명</b>　<small>검토 중 '+rows.filter(u=>!u.disabled&&u.status==='검토 중').length+'　미제출 '+rows.filter(u=>!u.disabled&&!u.cases).length+'</small></div><details><summary>팀 등급과 분포</summary><p>'+(o?'팀 '+o.g+'　·　축별 중앙값 '+o.a.join(' / ')+'<br>'+Array.from('SABCD').map(g=>g+' '+done.filter(x=>x.g===g).length+'명').join('　'):'아직 검토한 기록이 없어요.')+'</p></details><div class="row tools"><h2>구성원별 위치</h2><button id="reload">↻ 새로고침</button></div><small>이름을 누르면 입체 좌표가 바뀝니다. 같은 좌표의 구성원은 목록에서 선택하세요.</small><table class="listing"><thead><tr><th>구성원</th><th>상태</th><th>X</th><th>Y</th><th>Z</th><th>등급</th><th>관리</th></tr></thead><tbody>'+rows.map((u,i)=>'<tr class="'+(i===active?'focus':'')+'"><td><button data-person="'+i+'" '+(!u.cases?'disabled':'')+'>'+esc(u.name)+'</button></td><td>'+(u.disabled?'중지':u.status)+'</td>'+[...(u.a||['–','–','–']),u.g||'–'].map(x=>'<td>'+x+'</td>').join('')+'<td>'+(u.cases?'<button class="link" data-inspect="'+i+'">검토</button> ':'')+'<button data-reset="'+i+'" aria-label="계정 관리">관리</button></td></tr>').join('')+'</tbody></table><small>관리에서 등록 코드를 재발급하거나 접속을 중지할 수 있습니다.</small>'
}
function shared(){return '<div class="rule"><details><summary>등급은 어떻게 정하나요?</summary><p>세 업무에서 12가지 행동을 봅니다. 한 업무에서 한 항목은 한 번만 셉니다. 축마다 12점, 총 36점입니다.</p><p>총점과 각 축의 최저점을 함께 봅니다. S는 31점과 각 9점, A는 25점과 각 6점, B는 18점과 각 4점, C는 총 10점 이상, 그 외는 D입니다.</p><p>S는 두 건 이상에서 새로운 제안, 선택 이유, 실제 반영, 판단의 변화가 함께 보여야 합니다. 팀은 모두 검토한 뒤 축별 중앙값을 씁니다. 짝수면 가운데 두 값 중 낮은 값입니다. 팀 S는 과반이 이 추가 조건을 충족해야 합니다.</p></details><h2 class="tools">함께 쓰는 업무 방법</h2>'+state.cards.map(t=>'<p class="pre rule">'+esc(t)+'</p>').join('')+(state.admin?'<textarea id="card" placeholder="전 직원에게 공개할 방법과 확인 기준을 익명으로 작성하세요."></textarea><button class="ghost" id="publish">전사에 공유</button>':'')+'</div>'}
function render(){
 if(state.admin)state.rows.forEach((u,i)=>{u.displayName??=u.name;u.name=blind?'사례 '+(i+1):u.displayName})
 let r=state.admin&&screen==='work'?{name:'슈퍼바이저',sample:[1,2,3]}:state.rows[active]
 $('nav').innerHTML=demo?'<select aria-label="체험 화면" id="switch"><option value="start">데모 · 직원 참여</option><option value="report">데모 · 내 결과</option><option value="team">데모 · 대표 화면</option></select>':'<small>'+(state.admin?'슈퍼바이저':'내 업무')+'</small><button id="logout">나가기</button>'
 if(demo){$('switch').value=state.admin?'team':screen==='result'?'report':'start';$('switch').onchange=e=>mock(e.target.value)}
 bind('logout',logout)
 $('root').innerHTML=(screen==='reference'?referencePage():screen==='work'?work(r):screen==='check'?check():screen==='team'?team():details(r))+(['result','team','reference'].includes(screen)?shared():'')+'<footer>THE FROM　 /　 AI와 일하는 방식　　'+(demo?'시연용 가상 데이터 · 저장되지 않습니다':'사내 교육용 · 개인 결과 공유 금지')+'</footer>'
 document.querySelectorAll('[data-node]').forEach(el=>el.onclick=()=>openNode(+el.dataset.node))
 if(screen==='reference'){map3d([state.reference],target(state.reference)?.a);wireClaude('reference');bind('home',()=>jump('team'))}
 if(screen==='work'){
 if(state.admin){$('root').insertAdjacentHTML('afterbegin','<button class="back" id="exitRef">← 팀으로</button>');bind('exitRef',()=>jump('team'))}
 wireWork(r)
 }
 if(screen==='check'){
 bind('back',()=>jump('work'));bind('send',()=>{if(!$('safe').checked)return toast('요약 내용을 확인한 뒤 체크해 주세요.');state.admin?call('reference',{cases:draft}):call('submit',{cases:draft,consent:$('consent').checked})})
 }
 if(screen==='team'){
 bind('reference',()=>{step=0;draft=[];jump(state.reference?'reference':'work')})
 wireClaude('team')
 const select=i=>{active=i;render();document.querySelector('.panel')?.scrollIntoView({block:'center'})}
 if(r?.cases)map3d([r,...colleagues(r)],null,u=>select(state.rows.indexOf(u)))
 document.querySelectorAll('[data-person]').forEach(b=>b.onclick=()=>select(+b.dataset.person))
 document.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>{active=+b.dataset.inspect;jump('result')})
 document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>manage(state.rows[+b.dataset.reset]))
 bind('blind',()=>{blind=!blind;render()});bind('add',()=>manage())
 bind('detail',()=>jump('result'));bind('reload',()=>demo?render():call('load'))
 }
 if(screen==='result'){
 map3d([r],target(r)?.a)
 wireClaude(r.id)
 bind('home',()=>jump('team'))
 bind('review',()=>{
 let cases=r.cases.map((c,j)=>({...c,context:$('context'+j).value.trim(),story:Object.fromEntries(Object.keys(fields).map(k=>[k,$('story'+j+k).value.trim()])),evidence:Object.fromEntries(codes.map(k=>[k,$('ev'+j+k).value.trim()]).filter(x=>x[1]))}))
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
 let v=await r.json()
 if(!r.ok)throw Error(v.error||'잠시 후 다시 시도해 주세요.')
 return v
}
async function logout(){try{await request({op:'logout'});location.replace('/')}catch{toast('로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.')}}
function login(first=false){
 screen='login';state=null;draft=[];step=active=0;$('nav').innerHTML='<small>AI DIRECTING</small>'
 $('root').innerHTML='<div class="entry"><div class="skyLogin"><h1>AI와 일하는 방식</h1>'+scene()+'</div><form id="entry"><h2>'+(first?'처음 접속하시나요?':'로그인')+'</h2><label>이름<input id="person" autocomplete="name" maxlength="32" required></label><label>사내 메일<input id="mail" type="email" placeholder="name@from.co.kr" autocomplete="username" required></label>'+(first?'<label>일회용 등록 코드<input id="activation" autocomplete="off" required></label>':'')+'<label>'+(first?'새 비밀번호 · 12자 이상':'비밀번호')+'<input id="pw" type="password" autocomplete="'+(first?'new-password':'current-password')+'" minlength="12" maxlength="128" required></label>'+(first?'<label>비밀번호 확인<input id="again" type="password" autocomplete="new-password" required></label>':'')+'<button class="cta" id="enter">'+(first?'비밀번호 설정하고 시작하기':'로그인')+'</button><button type="button" class="link" id="mode">'+(first?'로그인으로 돌아가기':'등록 코드로 처음 시작하기')+'</button><div id="issue" role="alert"></div></form></div>'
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
else request({op:'load'}).then(v=>{state=v;jump(v.admin?'team':v.rows[0].cases?'result':'work')}).catch(e=>{login();if(e.message!=='로그인이 필요합니다.')$('issue').textContent=e.message})
