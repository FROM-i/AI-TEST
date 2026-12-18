const axes=['방향 설정','AI 활용과 선별','사고의 확장']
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
const flowFields={bounds:'고정된 조건과 바꿀 수 있던 조건',opening:'첫 요청에서 이미 달라진 것',room:'탐색할 여지와 이탈 비용',kept:'유지한 판단과 멈춘 이유',defaultPath:'추정 · 후속 개입이 없었다면',otherPath:'추정 · 당시 가능했던 다른 접근'}
const sourceNames={main:'최근 업무',other:'별개 업무',before:'이전 대화',after:'이어진 대화',branch:'다른 갈래'}
function readSource(x,slot,role){
 const str=(t,max,empty=false)=>{if(typeof t!=='string'||(!empty&&!t.trim())||t.length>max)throw Error('text');return t.trim()}
 if(x?.format!=='trace2'||x.slot!==slot||x.role!==role||!Object.hasOwn(sourceNames,role)||!Array.isArray(x.samples)||!x.samples.length||x.samples.length>6)throw Error('source')
 const samples=x.samples.map(e=>{
   if(!['이어짐','간격 있음','새 요청','불명'].includes(e.link))throw Error('link')
   return {at:str(e.at,60),request:str(e.request,400),phrase:str(e.phrase??'',100,true),context:str(e.context,400,true),cue:str(e.cue,400,true),link:e.link}
 })
 return {format:'trace2',slot,role,task:str(x.task,70),scope:str(x.scope,400),samples}
}
function readProject(x,slot){
 if(x.format!=='trace2'||x.slot!==slot||!Array.isArray(x.sources)||!x.sources.length||x.sources.length>6)throw Error('sources')
 const seen=new Set()
 const sources=x.sources.map((v,i)=>{
   if(i&&v.role==='main')throw Error('duplicate')
   const s=readSource(v,slot,i?v.role:'main')
   const signature=JSON.stringify(s.samples.map(e=>[e.request,e.cue]))
   if(seen.has(signature))throw Error('duplicate')
   seen.add(signature)
   return s
 })
 return {format:'trace2',slot,task:sources[0].task,sources}
}
const priorities=[
 ['문제 정의',25,'AI가 집중할 문제를 잘 골랐나요?'],
 ['AI 활용',25,'어떤 사고를 AI에 맡겼나요?'],
 ['가치 판단',20,'AI가 내놓은 제안에서 무엇을 살리고 버렸나요?'],
 ['사고의 확장',20,'다른 관점이나 가능성을 어떻게 열었나요?'],
 ['주도권과 효율',10,'어디까지 맡기고 언제 직접 마무리했나요?']
]
function readFlow(x){
 if(x.format==null)return {}
 if(x.format!=='flow1'||typeof x.context!=='string'||!x.context.trim()||x.context.length>1100)throw Error('invalid')
 const review={}
 for(const k of Object.keys(flowFields)){
   const t=x.review?.[k]
   if(typeof t!=='string'||!t.trim()||t.length>300)throw Error('invalid')
   review[k]=t.trim()
 }
 return {format:x.format,review}
}
const rubric={
 S:'조건이 달라져도 핵심을 찾아 AI가 생각할 범위와 역할을 새롭게 설계해요.',
 A:'같은 상황에서 쉽게 지나칠 가정이나 선택을 짚어 AI가 더 중요한 문제를 다루도록 이끌어요.',
 B:'목적과 제약에 맞게 AI가 할 일을 정하고 필요한 방향으로 조정해요.',
 C:'중요한 선택이 남아 있는데도 요청 범위를 잘못 좁혀 그 선택을 다룰 여지를 줄였어요.',
 D:'처음 목적과 충돌하는 방향을 직접 고정해 AI가 핵심을 다루기 어렵게 만들었어요.',
 '보류':'현재 기록으로는 요청의 의미나 맥락을 판단하기 어려워요.'
}
const styles=[
 ['목적부터 설정','제약부터 설정','방법부터 설정','대화로 문제 탐색','혼합','미확인'],
 ['실행 위임','대안 탐색','판단 검토','공동 설계','문제 재정의','혼합','미확인'],
 ['기준 유지','기준 수정','다른 업무에 응용','판단 유보','혼합','미확인']
]
const contextLens=`평가 질문은 한 가지입니다. 같은 목적과 정보를 가진 사람이 AI를 무난하게 사용한다면 다음에 무엇을 요청했을까요? 실제 사용자는 그 순간 AI를 어떻게 이끌었고 그 차이에 어떤 가치가 있나요?
AI의 답은 사람이 반응한 당시의 맥락일 뿐입니다. 정답, 오류, 완성품, 업무 성과, 이후 AI 답변은 심사 대상이 아닙니다. 사람이 설명이나 후속 보고를 생략해도 됩니다. 말투, 글자 수, 왕복, 도구 수, 설명량은 평가하지 마세요. 앞서 한 사람의 개입이 뒤 장면에서 AI의 응답으로 드러나더라도 응답의 성공 여부로 소급 채점하지 마세요.
표본을 읽되 공백을 채우지 마세요. 같은 창 안에서도 독립된 일일 수 있습니다. 이어짐이 확인된 장면만 연결하세요. 이전 창과 다음 창은 실제로 이어받은 내용만 사용하고, 분기는 병렬로 읽습니다. 동시에 보이는 분기의 공통 부분은 한 번만 검토하세요. 시점이나 선후가 불분명하면 각각 따로 봅니다. 첫 요청에서 이미 가치 있는 일을 맡겼다면 후속 개입과 동등하게 취급합니다.
'통상'은 실측 평균이 아닙니다. 동일 직무의 AI에 익숙한 동료가 그때까지의 정보로 자연스럽게 할 만한 합리적인 요청 하나를 구성하세요. 일부러 무능하게 만들지 말고, 충분히 유능한 다른 동료를 가정해도 차이가 남는지 확인하세요. 퍼센트, 순위, 과장된 우위는 금지합니다. 흔한 선택이 최선이면 그렇게 쓰세요.
표현의 정확한 의미를 읽으세요. 직전 제안의 어떤 전제를 수식어, 지시어, 동사, 부정, 조건, 반문이 바꾸었나요? 비슷한 표현으로 평범하게 바꿨을 때 잃는 의미가 있는지 대조하세요. 단순 불만과 방법의 성립 조건을 묻는 반문은 다릅니다. 예를 들어 '이 많은 기록에서 그걸 찾을 수 있나'에서 많은 기록은 탐색 환경이고, '그걸'은 앞서 제안된 추출 대상입니다. 요구량을 줄이는 것과 사람이 그 대상을 구분할 수 있는지 따지는 것은 다른 문제입니다. 이런 해석도 뒷받침할 앞 문맥이 필요합니다. 예시 자체를 적용하지 마세요. 전문 용어, 빈도, 장문, 공격성, 정중함에 가점을 주지 마세요. 반문만으로 숨은 통찰이나 성격을 지어내지 마세요. 표현이 없으면 요약의 의미를 읽고 원문으로 인용하지 마세요. 구절 공유 여부는 등급과 무관합니다.
비교할 것은 사람이 AI에게 생각하게 한 대상, 우선순위, 제약, 가정, 역할의 차이입니다. 그 차이가 실제 목적에 어떤 의미가 있는지가 중요합니다. 지침 업무에서는 정확하게 맡기고 적절히 멈추는 것이 가장 큰 가치일 수 있습니다. 단순 수락과 거절은 맥락에 따라 판단하세요. 반박, 난도, 기발함, 주제 전환 자체에는 가점이 없습니다. 사람이 일부러 AI를 틀리게 했다고 추정하거나 사소한 지적에 답하지 않은 것을 문제 삼지 마세요.`
function readContext(x){
 const v=x.context
 return typeof v==='string'&&v.trim()&&v.length<=1100?{context:v.trim()}:{}
}
function readCoach(x){
 const a=x.coach
 if(!a||!['risk','ask','check'].every(k=>typeof a[k]==='string'&&a[k].trim().length>=5&&a[k].length<=240))return {}
 return {coach:{risk:a.risk.trim(),ask:a.ask.trim(),check:a.check.trim()}}
}
if(typeof module!=='undefined')module.exports={readProject,sourceNames,readFlow,flowFields,priorities,rubric,styles,codes,fields,readCoach,readContext,contextLens}
