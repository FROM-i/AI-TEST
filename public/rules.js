const axes=['방향 설정','AI 지휘','판단의 발전']
const rules=[
['목적','누구의 어떤 행동을 바꿀지 정했다.','완성한 뒤 누가 무엇을 다르게 해야 하는지 먼저 말해보세요.'],
['결정권','직접 결정할 일과 AI에 맡길 일을 나눴다.','결과의 조건은 정하고, 풀어가는 방법은 AI에게 맡겨보세요.'],
['선택 기준','둘 다 얻기 어려운 가치 중 무엇을 우선할지 정했다.','속도와 정확도가 부딪히면 무엇을 지킬지 알려주세요.'],
['탐색의 자유','고정된 조건을 지키면서 AI가 기존 계획까지 대체할 여지를 줬다.','꼭 지킬 조건 하나만 남기고 기존 계획을 버릴 수 있게 해보세요.'],
['새 관점','AI가 사용자의 첫 구상 밖에 있는 접근을 내도록 이끌었다.','내가 생각한 해법을 빼고도 목표를 달성할 길을 찾아달라고 해보세요.'],
['제안의 가치','AI가 꺼낸 낯선 발상에서 쓸 만한 이유나 한계를 짚었다.','뜻밖의 제안에서 가장 가치 있는 가정 하나를 골라보세요.'],
['판단','AI의 제안을 수용·변형·기각한 이유를 실제 목표와 연결했다.','AI의 제안을 버려도 좋습니다. 어떤 조건 때문에 버렸는지 남겨보세요.'],
['실행','그 판단이 최종안이나 실제 실행에 반영된 흔적이 있다.','결정이 실제로 적용된 부분을 한 곳만 확인해 보세요.'],
['내 가정','자신의 첫 판단에 깔린 가정을 드러냈다.','내 계획이 맞으려면 무엇이 사실이어야 할까요?'],
['반대 근거','자신의 판단이 틀릴 수 있는 조건을 정하고 살폈다.','어떤 결과를 보면 생각을 바꿀지 정한 뒤 그 근거를 찾아보세요.'],
['생각의 변화','비교 결과를 바탕으로 기존 판단을 수정하거나 유지할 범위를 좁혔다.','이번 경험으로 내 판단이 언제까지 맞는지 한 줄로 남겨보세요.'],
['다음 적용','새로 배운 기준을 다른 상황에 실제로 적용하거나 시험했다.','이번에 배운 기준을 다음 업무에 써보고 어디서 통하는지 확인하세요.']]
const codes=rules.map((_,i)=>'XYZ'[i>>2]+(i%4+1))
const fields={start:'처음 생각',offer:'AI의 제안',decision:'내 선택과 이유',result:'실제로 달라진 점',limit:'판단하기 어려운 점'}
function grade(a,repeat){
 const s=a.reduce((x,y)=>x+y,0),m=Math.min(...a)
 return s>=31&&m>=9&&repeat?'S':s>=25&&m>=6?'A':s>=18&&m>=4?'B':s>=10?'C':'D'
}
function score(cases){
 const hits=codes.map(k=>cases.filter(c=>c.evidence[k]).length)
 const a=axes.map((_,j)=>hits.slice(j*4,j*4+4).reduce((x,y)=>x+y,0))
 const strong=cases.filter(c=>['Y1','Y3','Y4','Z3'].every(k=>c.evidence[k])).length
 return {hits,a,strong,total:a.reduce((x,y)=>x+y),g:grade(a,strong>=2)}
}
function org(rows){
 let done=rows.filter(r=>r.status==='확정'),n=done.length
 if(!n)return null
 const a=axes.map((_,i)=>done.map(r=>r.a[i]).sort((x,y)=>x-y)[Math.floor((n-1)/2)])
 return {a,g:n===rows.length?grade(a,done.filter(r=>r.strong>=2).length>n/2):'보류',n}
}
const contextLens=`분석 대상은 사람이 AI의 사고를 어떻게 이끌었느냐입니다. 업무 주제는 행동을 찾는 단서로만 쓰세요. 제품, 전략, 수익성, 정책의 옳고 그름을 평가하거나 사업 개선안, 실험 설계, 성공 지표를 제안하지 마세요.
세 대화를 각각 처음부터 끝까지 읽으세요. 업무마다 사람의 첫 지시 → AI가 새로 보탠 생각 → 사람이 그 답을 받은 뒤 한 선택과 후속 지시 → AI의 다음 답에서 실제 달라진 점을 구분하세요. 기록이 끝난 부분은 모른다고 쓰세요. 한 업무의 빈칸을 다른 업무로 채우지 마세요.
대화마다 다음 세 행동을 독립적으로 판정하세요. 기준은 과업의 난도나 완성도가 아니라 사람의 개입입니다.
frame 방향 설정 — 사용자가 목적이나 포기할 수 없는 판단 기준을 세우고, AI가 방법 자체를 다시 생각할 여지를 남겼나요?
steer AI 지휘 — 답을 읽은 사용자가 제안을 가려 쓰거나 새 조건을 주어 AI가 다음에 할 생각이나 일을 바꿨나요?
learn 판단의 발전 — 사용자가 자기 판단의 전제를 AI와 다시 살펴 실제로 기준을 바꾸거나, 비교한 근거를 바탕으로 그 기준을 유지했나요?
AI가 스스로 잘한 일, 산출물 분량, 도구 수, 말투, 후속 작업 요청만으로 행동을 인정하지 마세요. 짧은 지시로 충분할 수 있어요. 요약에 없는 행동은 미확인입니다. 성격, 지능, 직무 역량을 평가하지 마세요.
그다음 세 대화를 가로질러 보세요. 사용자가 AI의 역할을 어디까지 열었다가 어떤 순간에 좁혔나요? 같은 행동이 두 건 이상에서 보이는지, 나머지 한 건에서는 어떻게 달랐는지 짚으세요. 공통점이 약하면 차이를 쓰세요. 업무들이 같은 목적을 가진다고 가정하지 마세요.
읽는 사람이 자기 습관을 새로 알아차리게 하는 차이 하나를 고르세요. 그 행동이 유리할 때와 AI가 더 기여할 기회를 닫을 때를 구분하세요. 더 많은 대화나 반론이 늘 좋다고 전제하지 마세요. 다음 업무에서 사람이 언제 무엇을 다르게 지시할지, 후속 답변에서 어떤 변화가 보이면 그 방식이 유효한지 설명하세요.`
function readContext(x){
 const v=x.context
 return typeof v==='string'&&v.trim()&&v.length<=500?{context:v.trim()}:{}
}
function readCoach(x){
 const a=x.coach
 if(!a||!['risk','ask','check'].every(k=>typeof a[k]==='string'&&a[k].trim().length>=5&&a[k].length<=240))return {}
 return {coach:{risk:a.risk.trim(),ask:a.ask.trim(),check:a.check.trim()}}
}
if(typeof module!=='undefined')module.exports={score,org,codes,grade,fields,readCoach,readContext,contextLens}
