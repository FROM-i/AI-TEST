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
const contextLens=`먼저 각 업무의 전체 흐름을 읽으세요. 자료의 순서는 업무가 진행된 시간순이라고 가정하지 마세요.
1. 무엇이 문제였나요? 누가 어떤 상황에서 무엇을 할 수 있어야 했나요? 궁극적인 목적과 이번 단계에서 알아내거나 결정할 일을 나누세요. 처음 요청한 산출물을 곧바로 목적으로 간주하지 마세요.
2. 문제를 어떻게 풀기로 했나요? 그 방법이 어떤 과정을 거쳐 목적에 도움이 된다고 봤나요? AI가 문제 자체를 다시 보게 했는지, 사람이 처음 정한 해법 안에서만 선택지를 늘렸는지 실제 결정 전후를 비교하세요. 제한된 범위가 합리적인 상황도 살피세요.
3. 도중에 성공의 기준이 달라졌나요? 새 근거가 생겨 합리적으로 바꾼 경우와, 만들기 쉽고 측정하기 쉬운 것으로 바뀐 경우를 구별하세요. 계획대로 완벽히 성공해도 원래 문제가 남는 상황을 구체적으로 상상해 보세요. 반대로 지금 방법이 충분할 가장 설득력 있는 이유도 검토하세요.
4. 업무들이 같은 목적을 공유한다는 근거가 있으면 그 연결을 따라가세요. 없으면 별개의 일로 두고 문제를 정의하고 해결하는 방식만 비교하세요. 행동 코드, 단어 빈도, 말투, 대화 길이로 성향을 추측하지 마세요.
5. 독자가 모르던 사실을 지어내지 말고, 이미 아는 두 사실을 연결해 지금까지 당연하게 여긴 결론이 달라지는 이유를 찾으세요. 이 통찰로 다음에 무엇을 먼저 결정할지가 바뀌어야 합니다. 부분 최적화나 누락 지적에 그치면 한 단계 위의 목적부터 다시 보세요. 앞뒤가 일관되면 무엇 덕분에 일관됐고 어느 조건에서 달라지는지 설명하세요. 근거가 부족하면 결론이 갈리는 핵심 질문 하나만 남기세요.`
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
