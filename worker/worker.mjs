const ttl=48*60*60_000, milestone=100;
const receipt=/^[a-f0-9]{32}$/;
const digit=/^[1-9][0-9]{0,14}$/;
const readJSON=async req=>{
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')??''))throw [415,'invalid_json'];
  const reader=req.body?.getReader();if(!reader)throw [400,'invalid_json'];
  const decoder=new TextDecoder('utf-8',{fatal:true});let n=0,s='';
  try{
    for(;;){const item=await reader.read();if(item.done)break;n+=item.value.byteLength;if(n>1024){await reader.cancel();throw [413,'too_large'];}s+=decoder.decode(item.value,{stream:true});}
    return JSON.parse(s+decoder.decode());
  }catch(e){if(Array.isArray(e))throw e;throw [400,'invalid_json'];}finally{reader.releaseLock();}
};
export default {
 async fetch(req,env){
  const origin=req.headers.get('Origin');
  const shared={ 'Access-Control-Allow-Origin':env.SITE_ORIGIN,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer' };
  const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{...shared,'Content-Type':'application/json; charset=utf-8'}});
  const url=new URL(req.url);
  if(!env.SITE_ORIGIN||origin&&origin!==env.SITE_ORIGIN)return json(403,{error:'origin'});
  if(!['/api/visit','/api/entries','/api/post'].includes(url.pathname))return json(404,{error:'not_found'});
  if(req.method==='OPTIONS'){
    if(!origin)return json(403,{error:'origin'});
    return new Response(null,{status:204,headers:{...shared,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
  }
  const read=url.pathname==='/api/entries';
  if(req.method!==(read?'GET':'POST'))return json(405,{error:'method'});
  if(!read&&origin!==env.SITE_ORIGIN)return json(403,{error:'origin'});
  try{
    const ip=req.headers.get('CF-Connecting-IP');
    const limiter=url.pathname==='/api/post'?env.POST_LIMIT:env.PUBLIC_LIMIT;
    if(!limiter||!ip)return json(503,{error:'unavailable'});
    // The IP is used only as a Cloudflare rate-limit key, never put in D1 or response data.
    const allowed=await limiter.limit({key:ip});
    if(!allowed.success)return json(429,{error:'rate_limited'});
    const now=Date.now();
    if(read){
      const before=url.searchParams.get('before'), limit=url.searchParams.get('limit')??'20';
      if(before!==null&&(!digit.test(before)||!Number.isSafeInteger(Number(before)))||!digit.test(limit)||Number(limit)>30)return json(400,{error:'pagination'});
      const n=Number(limit);
      const q=before===null
        ?env.DB.prepare("SELECT n,message,created FROM guestbook WHERE state='approved' ORDER BY n DESC LIMIT ?").bind(n+1)
        :env.DB.prepare("SELECT n,message,created FROM guestbook WHERE state='approved' AND n<? ORDER BY n DESC LIMIT ?").bind(Number(before),n+1);
      const {results}=await q.all();const entries=results.slice(0,n);
      return json(200,{entries,next:results.length>n?entries.at(-1).n:null});
    }
    const b=await readJSON(req);
    if(!b||typeof b.id!=='string'||!receipt.test(b.id))return json(400,{error:'receipt'});
    if(url.pathname==='/api/visit'){
      const results=await env.DB.batch([
        env.DB.prepare("DELETE FROM visit_receipts WHERE receipt IN (SELECT receipt FROM visit_receipts WHERE created<? ORDER BY created LIMIT 30)").bind(now-ttl),
        env.DB.prepare("INSERT INTO visit_receipts(receipt,n,created) SELECT ?,total+1,? FROM counter WHERE id=1 ON CONFLICT(receipt) DO NOTHING").bind(b.id,now),
        env.DB.prepare("SELECT v.n,g.state AS post_state FROM visit_receipts v LEFT JOIN guestbook g ON g.n=v.n WHERE v.receipt=?").bind(b.id)
      ]);
      const row=results[2].results?.[0];if(!row)return json(503,{error:'unavailable'});
      return json(200,{number:row.n,next:(Math.floor(row.n/milestone)+1)*milestone,canPost:row.n%milestone===0&&!row.post_state});
    }
    const message=typeof b.message==='string'?b.message.trim():'';
    if(!message||Array.from(message).length>60||/[\u0000-\u001f\u007f]/.test(message)||/https?:\/\/|www\./i.test(message))return json(400,{error:'message'});
    const row=await env.DB.prepare("INSERT INTO guestbook(n,message,created) SELECT n,?,? FROM visit_receipts WHERE receipt=? AND created>=? AND n%100=0 ON CONFLICT(n) DO NOTHING RETURNING n")
      .bind(message,now,b.id,now-ttl).first();
    return row?json(201,{number:row.n,state:'pending'}):json(409,{error:'not_available'});
  }catch(e){
    if(Array.isArray(e))return json(e[0],{error:e[1]});
    return json(503,{error:'unavailable'});
  }
 }
};
