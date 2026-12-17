const assert=require('node:assert/strict'),c=require('node:crypto')
process.env.SUPERVISOR_NAME='테스트';process.env.SUPERVISOR_EMAIL='admin@from.co.kr'
const {fresh,boss,auth}=require('./lib/auth'),{run,seal,open}=require('./lib/core')
const db=fresh(),owner=db.supervisor
const exec=(u,op,p={})=>run(db,{op,...p},u).out
exec(owner,'add',{name:'A',email:'a@from.co.kr'})
exec(owner,'add',{name:'B',email:'b@from.co.kr'})
const [a,b]=db.users
assert.throws(()=>exec(owner,'add',boss))
assert.throws(()=>exec(owner,'add',{name:'C',email:'c@notfrom.co.kr'}))
const self=exec(a,'load').rows[0],cases=self.sample.map(slot=>({task:'task '+slot,slot,complete:true,intent:0,outcome:0,follow:'',story:{start:'시작',offer:'제안',decision:'결정',result:'결과',limit:'한계'},evidence:{Y1:'A evidence '+slot}}))
assert.throws(()=>exec({},'load'));assert.throws(()=>exec(a,'add',{name:'C'}))
assert.throws(()=>exec(a,'submit',{cases:cases.slice(1)}))
cases[0].coach={risk:'한 곳에서만 확인한 내용',ask:'실제 결과를 비교해 줘',check:'다른 장소에서 다시 확인'}
cases[1].coach={ask:'incomplete'}
assert.equal(exec(a,'submit',{cases,total:24,g:'S'}).rows[0].g,undefined)
assert.deepEqual(exec(a,'load').rows[0].cases[0].coach,cases[0].coach)
assert(!exec(a,'load').rows[0].cases[1].coach)
assert.throws(()=>exec(a,'submit',{cases}))
assert.equal(exec(b,'load').rows.length,1);assert(!JSON.stringify(exec(b,'load')).includes('A evidence'))
const analysis={pattern:'sample pattern',evidence:'example',risk:'risk',ask:'ask',check:'check'}
assert.throws(()=>exec(b,'analysis',{analysis,rev:0,id:self.id}))
assert.throws(()=>exec(owner,'analysis',{analysis,rev:0}))
assert.deepEqual(exec(a,'analysis',{analysis,rev:0}).rows[0].analysis,analysis)
assert(!JSON.stringify(exec(b,'load')).includes(analysis.pattern))
assert(JSON.stringify(exec(owner,'load')).includes(analysis.pattern))
const review={cases,id:self.id,note:'검토 완료',rev:0}
assert.throws(()=>exec(b,'review',review));assert.throws(()=>exec(a,'card',{body:'sample long text'}))
assert.equal(exec(owner,'review',review).rows[0].status,'확정')
assert.throws(()=>exec(owner,'review',review))
assert(!exec(a,'load').rows[0].analysis)
assert.throws(()=>exec(a,'analysis',{analysis,rev:0}))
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
