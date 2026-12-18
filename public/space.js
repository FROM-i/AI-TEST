function map3d(points,goal,choose,hero=false){
 const cv=document.querySelector('canvas')
 if(!cv)return
 const ctx=cv.getContext('2d'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,record=points[0],workMode=!record?.cases,team=!!choose
 let yaw=.38,tilt=.38,drag=null,spots=[],frame,prev=0,running=!reduce,float=0,aim=0,lift=0,offset=0,lean=0
 const names=['최근 대화','이전 대화','그 이전 대화'],color=['#006967','#236ba9','#9d5737']
 const nodes=record?.cases?.[0]?.sources?displayNodes(record).slice(0,record.cases[0].sources.length):null
 const segs=Array.from({length:3},(_,i)=>Array.from({length:60},(_,j)=>[Math.sin(j*71+i),Math.cos(j*2.731),Math.sin(j*5.41+i)]))
 function draw(t){
 if(!cv.isConnected)return
 let dt=Math.min(60,(t-prev)||0);prev=t
 if(running&&!drag){yaw+=dt*.000088;float+=dt*.00094}
 if(!drag){offset+=(aim-offset)*.09;lean+=(lift-lean)*.09}
 const w=cv.clientWidth,h=cv.clientHeight,d=Math.min(2,window.devicePixelRatio||1)
 if(!w||!h)return
 if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h)
 const sm=w<650,S=Math.min(w/(sm?21:28),h/16),ang=yaw+offset,cs=Math.cos(ang),sn=Math.sin(ang),pitch=tilt+lean,ct=Math.cos(pitch),st=Math.sin(pitch),tau=2*Math.PI
 const cx=w/2,cy=h*.54+Math.sin(float)*S*.18
 function project([x,y,z]){
 let depth=x*sn+y*cs,k=44/(44-depth*ct-z*st)
 return [cx+(x*cs-y*sn)*k*S,cy+(depth*st-z*ct)*k*S,k]
 }
 const polar=(r,a,z=0)=>[r*Math.cos(a),r*Math.sin(a),z]
 function line(p,q,c,l=1){ctx.strokeStyle=c;ctx.lineWidth=l;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke()}
 function dot([x,y],r,c,b){
 ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=c;ctx.fill();if(b){ctx.strokeStyle=b;ctx.lineWidth=1;ctx.stroke()}}
 function txt(x,y,s,col,size=11,align='center'){ctx.font='600 '+size+'px Pretendard, sans-serif';ctx.textAlign=align;ctx.fillStyle=col;ctx.fillText(s,x,y)}
 function ring(r,z,c,start=0,end=tau,th=.65,center=[0,0]){
 ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=th
 for(let i=0;i<=112;i++){let p=polar(r,start+(end-start)*i/112,z);p[0]+=center[0];p[1]+=center[1];let [x,y]=project(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)}ctx.stroke()
 }
 const placedGrade=!workMode&&record?.a&&!record.a.includes('보류'),a=placedGrade?record.a:null,pos=v=>v?v.map((g,i)=>('DCBAS'.indexOf(g)-2)*(i===2?1.68:1.86)):[0,0,0],focus=workMode?[0,0,0]:pos(a),base=-2.85,P=project(focus)
 spots=[]
 for(let i=-24;i<=24;i++){
 const alpha=i%4?'#47788517':'#47788531'
 line(project([i,-18,base]),project([i,18,base]),alpha,.65)
 line(project([-18,i,base]),project([18,i,base]),alpha,.65)
 }
 for(let i=0;i<9;i++)ring([.6,1,2.5,4.9,7,7.15,8.8,9.4,11][i],base,'#3e70775c')
 for(let i=0;i<240;i++){
 const angle=tau*i/240
 line(project(polar(8.85,angle,base)),project(polar(i%10?i%5?8.98:9.12:9.36,angle,base)),i%10?'#37636d88':'#123c48',.8)
 }
 for(let i=0;i<3;i++)ring(9.46,base,color[i],i*tau/3,i*tau/3+.41,1.5)
 if(placedGrade){
 const origin=[-3.72,-3.72,-3.36]
 for(let i=0;i<3;i++){let pt=origin.slice();pt[i]*=-1;let q=project(pt);line(project(origin),q,'#30566180');txt(q[0],q[1]-8,'XYZ'[i],'#315263')}
 }
 const foot=project([focus[0],focus[1],base])
 line(P,foot,'#0083769c');ring(.75,base,'#018876',0,tau,1,focus)
 // Each bundle links one conversation to the user's position.
 let tags=[]
 for(let i=0;i<(nodes?.length||3);i++){
 const c=nodes?.[i]||record?.cases?.[i]||draft[i],n=0,angle=tau*i/(nodes?.length||3)-.9
 let end=polar(sm?6.45:8,angle,1.35+Math.sin(float+i)*.32),E=project(end),hue=color[i%3],count=nodes?.length>3?26:48
 const intensity=workMode&&!c&&i!==step?.55:1
 ctx.globalAlpha=intensity
 for(let j=0;j<count;j++){
 let [u,v,b]=segs[i%3][j],tip=project(polar((sm?6.45:8)+u*1.6,angle+v*.34,end[2]+b*2.6)),q=project(polar(5+u*2,angle+.46*v,-3+u)),k=project([focus[0]+v*1.6,focus[1]+b*1.6,focus[2]+u*2.6])
 ctx.beginPath();ctx.moveTo(P[0],P[1]);ctx.bezierCurveTo(k[0],k[1],q[0],q[1],tip[0],tip[1]);ctx.strokeStyle=hue+(j%4?'4a':'8f');ctx.lineWidth=j%4?.7:1;ctx.stroke()
 dot(tip,j%6?.95:1.8,hue+'a0')
 }
 const M=project(polar(5,angle,base))
 ctx.beginPath();ctx.moveTo(P[0],P[1]);ctx.quadraticCurveTo(M[0],M[1],E[0],E[1]);ctx.strokeStyle=hue;ctx.lineWidth=1.4;ctx.stroke()
 ctx.globalAlpha=1
 tags.push({E,hue,i,c,n})
 }
 if(nodes)for(const edge of record.claude?.sessions?.[0]?.connections||[]){
   const a=tags.find(t=>t.c.key===edge.from),b=tags.find(t=>t.c.key===edge.to)
   if(a&&b){ctx.save();ctx.setLineDash([3,5]);line(a.E,b.E,'#0f777b88',1);ctx.restore()}
 }
 if(team){
 const placed=[P,...tags.map(t=>t.E)]
 for(const person of points.slice(1)){
   const exact=project(pos(person.a))
   let Q=exact
   for(let j=0;j<120&&placed.some(p=>Math.hypot(p[0]-Q[0],p[1]-Q[1])<23);j++){
     const radius=27+Math.floor(j/8)*20,angle=j*tau/8-.8
     Q=[Math.max(12,Math.min(w-12,exact[0]+Math.cos(angle)*radius)),Math.max(14,Math.min(h-14,exact[1]+Math.sin(angle)*radius))]
   }
   if(Q!==exact)line(exact,Q,'#7629aa88')
   placed.push(Q)
   ctx.save();ctx.translate(Q[0],Q[1]);ctx.rotate(Math.PI/4)
   ctx.fillStyle='white';ctx.fillRect(-7,-7,14,14)
   ctx.fillStyle='#7923bc';ctx.fillRect(-5.5,-5.5,11,11);ctx.restore()
   spots.push({q:Q,person})
 }
 }
 if(placedGrade||workMode){dot(P,16,'#0a766e1c','#006e71');dot(P,8,'white','#007980');dot(P,5,'#006462')}
 if(!hero&&placedGrade&&w>=440){
  const name=team?record.name:'내 위치',ty=Math.min(h-18,P[1]+34)
  const label=(name.length>9?name.slice(0,8)+'…':name)+'   '+a.join(' / ')
  ctx.font='600 12px Pretendard, sans-serif'
  const width=ctx.measureText(label).width+16
  ctx.fillStyle='#063f43';ctx.fillRect(P[0]-width/2,ty-15,width,23);txt(P[0],ty,label,'#fff',12)
 }
 for(let {E,hue,i,c,n} of tags){
 const half=w<440?26:55
 const [x,y,k]=E,side=x>cx?1:-1,tx=Math.max(half+2,Math.min(w-half-2,x+side*(sm?23:68))),ty=Math.max(22,Math.min(h-25,y+(y<cy?-34:34)))
 dot(E,15*k,hue+'16',hue+'7f');dot(E,8*k,'white',hue);dot(E,4.8*k,hue)
 if(hero)continue
 line(E,[tx,ty],hue+'a5',.9)
 ctx.fillStyle='#f8fbf9f5';ctx.fillRect(tx-half,ty-12,half*2,24)
 txt(tx,ty+4,nodes||w<440?'대화 0'+(i+1):'대화 0'+(i+1)+'  ·  '+(c?'근거 보기':i===step?'진행 중':'대기'),hue,11)
 spots.push({q:E,i},{q:[tx,ty],label:true,i})
 }
 if(running||Math.abs(aim-offset)>.002||Math.abs(lift-lean)>.002)frame=requestAnimationFrame(draw)
 }
 function refresh(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,tilt]}
 cv.onpointermove=e=>{
 if(drag){yaw=drag[2]-(e.clientX-drag[0])*.007;tilt=Math.min(.57,Math.max(.19,drag[3]+(e.clientY-drag[1])*.003));refresh()}
 else if(e.pointerType==='mouse'&&!reduce){const b=cv.getBoundingClientRect();aim=-((e.clientX-b.left)/b.width-.5)*.95;lift=((e.clientY-b.top)/b.height-.5)*.17;refresh()}
 }
 cv.onpointerleave=()=>{if(!drag){aim=lift=0;refresh()}}
 cv.onpointerup=e=>{
 if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<7){
 let r=cv.getBoundingClientRect(),dist=p=>Math.hypot(Math.max(0,Math.abs(p.q[0]-e.clientX+r.left)-(p.label?48:0)),p.q[1]-e.clientY+r.top),hit=spots.slice().sort((a,b)=>dist(a)-dist(b))[0]
 if(hit&&dist(hit)<26){if(hit.person)choose(hit.person);else openNode(hit.i)}
 }drag=null}
 cv.onpointercancel=()=>drag=null
 cv.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();yaw+=e.key==='ArrowLeft'?.18:e.key==='ArrowRight'?-.18:0;tilt=Math.min(.57,Math.max(.19,tilt+(e.key==='ArrowDown'?.07:e.key==='ArrowUp'?-.07:0)));refresh()}}
 bind('resetView',()=>{yaw=.38;tilt=.38;aim=lift=offset=lean=0;refresh()})
 bind('pause',()=>{running=!running;$('pause').textContent=running?'Ⅱ  멈춤':'▷  회전';refresh()})
 $('pause').textContent=running?'Ⅱ  멈춤':'▷  회전'
 window.onresize=refresh;refresh()
}
