const assert=require('node:assert/strict'),c=require('node:crypto')
process.env.DATA_KEY=c.randomBytes(32).toString('hex');process.env.SUPERVISOR_NAME='테스트';process.env.SUPERVISOR_EMAIL='admin@from.co.kr'
const {fresh,boss,auth}=require('./lib/auth'),{run,seal,open}=require('./lib/core')
const db=fresh(),owner=db.supervisor
const exec=(u,op,p={})=>run(db,{op,...p},u).out
exec(owner,'add',{name:'A',email:'a@from.co.kr'})
exec(owner,'add',{name:'B',email:'b@from.co.kr'})
const [a,b]=db.users
assert.throws(()=>exec(owner,'add',boss))
assert.throws(()=>exec(owner,'add',{name:'C',email:'c@notfrom.co.kr'}))
const self=exec(a,'load').rows[0],cases=a.sample.map(slot=>({task:'task '+slot,slot,complete:true,intent:0,outcome:0,follow:'',story:{start:'시작',offer:'제안',decision:'결정',result:'결과',limit:'한계'},evidence:{Y1:'A evidence '+slot}}))
assert.throws(()=>exec({},'load'));assert.throws(()=>exec(a,'add',{name:'C'}))
assert.throws(()=>exec(a,'submit',{cases:cases.slice(1)}))
cases[0].coach={risk:'한 곳에서만 확인한 내용',ask:'실제 결과를 비교해 줘',check:'다른 장소에서 다시 확인'}
cases[1].coach={ask:'incomplete'}
assert.throws(()=>exec(a,'submit',{cases}))
a.raw=cases
db.releasedAt=1
assert.throws(()=>exec(a,'submit',{cases}))
assert.equal(exec(b,'load').rows.length,1);assert(!JSON.stringify(exec(b,'load')).includes('A evidence'))
assert.throws(()=>exec(a,'analysis',{analysis:{},rev:0}))
const review={cases,id:self.id,note:'검토 완료',rev:0}
assert.throws(()=>exec(b,'review',review));assert.throws(()=>exec(a,'card',{body:'sample long text'}))
assert.equal(exec(owner,'review',review).rows[0].status,'확정')
assert.throws(()=>exec(owner,'review',review))
assert(!exec(a,'load').rows[0].analysis)
assert.throws(()=>exec(a,'analysis',{analysis:{},rev:0}))
const key=c.randomBytes(32),buf=seal(db,key);assert(!buf.includes('A evidence'));assert.deepEqual(open(buf,key),db)
buf[35]^=1;assert.throws(()=>open(buf,key))
console.log('PASS access, sample, scoring, review and encryption')
const {resultFor,version}=require('./lib/claude')
assert.deepEqual(resultFor({version:'old',answer:{}}),{})
for(const verdict of ['D','C','B','A','S','보류']){
 const record={version,evaluation:{verdict,axisGrades:{frame:{grade:'S'},steer:{grade:'B'},learn:{grade:'보류'}},styles:{}}}
 assert.deepEqual(resultFor(record),{g:verdict,a:['S','B','보류']})
}
console.log('PASS grade comes from verdict only, no grade before analysis')
const vm=require('node:vm'),fs=require('node:fs')
const bundled=['rules','space','prompt','app'].map(f=>fs.readFileSync('public/'+f+'.js','utf8')).join('\n').split("if(demo)mock('start')")[0]
vm.runInNewContext(bundled+`
const sample=fake('332233221210',0)
const obs={frame:'조건',steer:'전환',learn:'판단'}
const evaluation={verdict:'B',styles:{frame:'제약부터 설정',steer:'판단 검토',learn:'기준 수정'},axisGrades:Object.fromEntries(axisKeys.map(k=>[k,{grade:'B',why:'확인'}]))}
sample.claude={sessions:sample.cases.map(c=>({...obs,move:c.task})),answer:{pattern:'평가 제목'},count:1,at:1,evaluation}
sample.g='B';sample.a=['B','B','B']
state={admin:true,rows:[sample],reference:sample,benchmark:Object.values(evaluation.styles)}
for(const page of [referencePage(),details(sample)]) {
 for(const cls of ['rail','editor','output','actionbar'])assert(page.includes('class="'+cls+'"'))
 assert(page.includes('평가 제목'))
 assert(page.includes('B등급'))
 assert.equal(page.match(/class="observation"/g).length,3)
}
assert(team().includes('내 평가 B등급'))
assert(team().includes('구성원 등록'))
assert(team().includes('data-person="0"'))
screen='group'
assert(team().includes('팀 리포트')&&!team().includes('id="release"'))
screen='work'
state.admin=false
sample.canReplace=true
const page=details(sample)
assert(page.includes('새 안내문으로 다시 제출'))
assert(page.indexOf('class="takeaways"')<page.indexOf('실제 대화에서 찾은 근거'))
assert.equal(page.match(/<li>/g).length,3)
assert(page.includes('<details class="deeper"><summary>실제 대화에서 찾은 근거'))
replacing=sample
assert(work(sample).includes('누적 대화'))
assert(work(sample).includes('<mark>새 대화</mark>'))
historyDraft=readHistory({s:'제한',x:[]})
assert(work(sample).includes('프로젝트에 대화창'))
state.forms={w:'sample',h:'account'}
const x={k:'sample',p:'W',t:'업무',s:'기록',x:[['초반','조건','직전 AI 제안','반응','','L']]}
const src=parse(JSON.stringify(x),1)
assert.equal(src.format,'trace2')
draft=[{sources:[src],history:historyDraft}]
assert(work().includes('data-role="other"'))
assert(check().includes('id="send"'))
draft=[]
assert.throws(()=>parse(JSON.stringify({...x,k:'other'}),1))
assert.throws(()=>readHistory({s:'test',x:[['X','범위','반응','']]}))
const trace={format:'trace2',slot:1,sources:[src]}
assert.throws(()=>readProject({...trace,sources:[src,{...src,role:'branch'}]},1))
assert(traceView(readProject(trace,1)).includes('직전 AI 제안'))
assert(showAnalysis({},false,[{anchors:['1-1'],reading:'자연스러운 해설'}]).includes('자연스러운 해설'))
const crossPage=showAnalysis({mode:'experiment',risk:'발견 내용',ask:'다르게 맡기기',check:'선택의 변화',history:'기억 해석',evidence:'실제 비교',resilience:'남는 판단',transfer:['적용 하나','적용 둘'],coverage:{H1:'누적 내용',W1:'대화 내용'}})
assert(crossPage.includes('누적 기록 1')&&crossPage.includes('업무 대화 1')&&crossPage.includes('적용 하나 적용 둘'))
assert(!crossPage.includes('undefined')&&crossPage.indexOf('다르게 맡기기')<crossPage.indexOf('남는 판단'))
const shortPage=showAnalysis({mode:'limited',risk:'관찰',transfer:[],evidence:'근거',coverage:{W1:'단일'}})
assert(shortPage.includes('보류')&&!shortPage.includes('바꿔볼 방식'))
const sequence=[['U','처음'],['A','대안'],['U','방향 수정'],['G','공백'],['A','추가 제안'],['U','유지']]
const requestV8=turns=>parse(JSON.stringify({...x,v:8,x:[['순서','목적',turns,'','N']]}),1)
assert.deepEqual(requestV8(sequence).samples[0].turns,sequence)
assert.throws(()=>requestV8([['A','제안']]))
assert.throws(()=>requestV8(Array(37).fill(['U','내용'])))
assert.equal(comparableSources([requestV8(sequence),{...requestV8(sequence),role:'branch'}]).length,1)
assert(intakeStatus([requestV8(sequence),{...requestV8(sequence),role:'other'}]).includes('2건'))
const timeline=traceText(requestV8(sequence).samples[0])
assert(timeline.indexOf('처음')<timeline.indexOf('대안')&&timeline.includes('방향 수정'))
const view=showAnalysis({tradeoff:'유지 조건',mode:'experiment',risk:'차이',ask:'바꿔볼 방법',check:'비교',transfer:['방법 A','방법 B'],coverage:{W1:{start:'목적',exchange:'제안과 반응',shift:'변화',limit:'범위'}},history:'기억',resilience:'대조'})
assert(view.includes('제안과 반응')&&!view.includes('[object Object]')&&!view.includes('undefined'))
assert(menu(sample).includes('내 리포트'))
const archives=localThreads([{name:'a',chat_messages:[{uuid:'a',sender:'assistant',text:'직전'},{uuid:'u',sender:'human',text:'개입',parent_message_uuid:'a'},{uuid:'z',sender:'assistant',text:'not included',parent_message_uuid:'u'}]},{title:'b',mapping:{q:{message:{author:{role:'user'},content:{parts:['질문']}}}}}])
const picks=drawSamples(archives)
assert.equal(picks.length,2)
assert.equal(picks[0].직전제안,'직전')
assert(!JSON.stringify(picks).includes('not included'))
assert.equal(picks[1].직전제안,'')

`,{window:{},assert})
console.log('PASS completed Claude reference, staff and team views')
