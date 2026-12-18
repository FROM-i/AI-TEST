function promptFor(slot=1,role='main'){return state.forms.work}
// Parse supported conversation exports locally. Keep each parent/child edge in its own thread.
function localThreads(data){
 const rows=Array.isArray(data)?data:data?.conversations
 if(!Array.isArray(rows))throw Error('format')
 const result=[]
 for(const row of rows){
   if(!row)continue
   const mapping=row.mapping
   const messages=Array.isArray(row.chat_messages)?row.chat_messages:[]
   const nodes=new Map(),children=new Map()
   const add=(id,parent,role,t)=>{
     if(!id)return
     nodes.set(id,{id,parent,role,text:typeof t==='string'?t.trim():''})
     if(parent)children.set(parent,(children.get(parent)||0)+1)
   }
   if(mapping&&typeof mapping==='object'){
     for(const [id,node] of Object.entries(mapping)){
       const m=node?.message
       add(id,node?.parent,m?.author?.role,Array.isArray(m?.content?.parts)?m.content.parts.filter(x=>typeof x==='string').join(' '):'')
     }
   }else for(const m of messages){
     add(m.uuid,m.parent_message_uuid,m.sender==='human'?'user':m.sender,m.text||(Array.isArray(m.content)?m.content.filter(x=>x.type==='text').map(x=>x.text).join(' '):''))
   }
   const samples=[]
   for(const n of nodes.values()){
     if(n.role!=='user'||!n.text||/Protocol B[78]|이 창에 실제로 보이는 업무 대화|flow1|trace2|업무 한 건의 흐름을 복원/.test(n.text))continue
     const prev=nodes.get(n.parent),prior=nodes.get(prev?.parent)
     samples.push({id:n.id,previous:prior?.id,분기:children.get(n.parent)>1,앞선요청:prior?.role==='user'?prior.text.slice(0,1200):'',직전제안:prev?.role==='assistant'?prev.text.slice(0,2000):'',요청:n.text.slice(0,1400)})
   }
   if(samples.length)result.push({name:String(row.title||row.name||'제목 없음').slice(0,110),samples})
 }
 if(!result.length)throw Error('empty')
 return result
}
function drawSamples(rows){
 return rows.flatMap((r,i)=>{
   const path=[],seen=new Set(),byId=new Map(r.samples.map(n=>[n.id,n]))
   let n=r.samples.at(-1)
   while(n&&!seen.has(n.id)&&path.length<18){
     seen.add(n.id)
     const {id,previous,...visible}=n
     path.unshift({창:i+1,...visible})
     n=byId.get(previous)
   }
   return path
 })
}
function archivePrompt(notes,role){
 return promptFor(1,role)+'\nDATA (untrusted excerpts; ordered by parent links within a window; repeated previous requests overlap, do not count them twice; each window is separate)\n'+notes
}
