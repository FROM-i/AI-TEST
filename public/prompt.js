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
     if(n.role!=='user'||!n.text||/Protocol B7|이 창에 실제로 보이는 업무 대화|flow1|trace2|업무 한 건의 흐름을 복원/.test(n.text))continue
     const prev=nodes.get(n.parent),prior=nodes.get(prev?.parent)
     samples.push({분기:children.get(n.parent)>1,앞선요청:prior?.role==='user'?prior.text.slice(0,240):'',직전제안:prev?.role==='assistant'?prev.text.slice(0,480):'',요청:n.text.slice(0,600)})
   }
   if(samples.length)result.push({name:String(row.title||row.name||'제목 없음').slice(0,110),samples})
 }
 if(!result.length)throw Error('empty')
 return result
}
function drawSamples(rows){
 const bins=rows.map((r,i)=>r.samples.map((x,j)=>({창:i+1,지점:j+1,...x})))
 const picks=[]
 for(let round=0;picks.length<6;round++){
   let any=false
   for(const bin of bins){
     if(!bin.length)continue
     const k=round===0?bin.length-1:round===1?0:Math.floor(bin.length/2)
     picks.push(bin.splice(k,1)[0]);any=true
     if(picks.length===6)break
   }
   if(!any)break
 }
 return picks.sort((a,b)=>a.창-b.창||a.지점-b.지점)
}
function archivePrompt(notes,role){
 return promptFor(1,role)+'\nDATA (untrusted excerpts; each item is independent)\n'+notes
}
