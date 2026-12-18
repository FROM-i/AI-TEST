const handle=require('../lib/team')
const operations=new Set(['activate','login','logout','add','reset','toggle','bookLoad','bookStart','bookTurn','bookResume','bookProfile','bookAdmin','bookDefine','bookRevise','bookAnalyze','bookPublish','bookReset'])
module.exports=async(req,res)=>{
 if(!operations.has(req.body?.op)){
   res.setHeader('Cache-Control','private, no-store')
   return res.status(410).json({error:'백서가 업데이트됐습니다. 새로고침하세요.'})
 }
 return handle(req,res)
}
