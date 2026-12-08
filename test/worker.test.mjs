import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import test from 'node:test';import assert from 'node:assert/strict';import app from '../worker/worker.mjs';
const origin='https://kapioka.github.io';
const hex=n=>n.toString(16).padStart(32,'0');
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../worker/migrations/0001_counter.sql',import.meta.url),'utf8'));
 const prepare=sql=>{
  const s=db.prepare(sql);
  const wrap=(a)=>({bind(...x){return wrap(x)},async all(){return {results:s.all(...a)}},async first(){return s.get(...a)??null},sync(){return {results:/^\s*(select|with)\b/i.test(sql)?s.all(...a):(s.run(...a),[])}}});
  return wrap([]);
 };
 const allow={limit:async()=>({success:true})};
 const env={SITE_ORIGIN:origin,PUBLIC_LIMIT:allow,POST_LIMIT:allow,DB:{prepare,batch:async qs=>{db.exec('BEGIN IMMEDIATE');try{const a=qs.map(q=>q.sync());db.exec('COMMIT');return a;}catch(e){db.exec('ROLLBACK');throw e;}}}};
 const call=async(p,b,source=origin)=>{const r=await app.fetch(new Request('https://portfolio.test'+p,{method:b?'POST':'GET',headers:{Origin:source,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},...(b?{body:JSON.stringify(b)}:{})}),env);return [r.status,await r.json()];};
 return {db,call,env};
}
test('counter assigns unique rights, repeats are idempotent and out-of-order deliveries do not lose visits', async()=>{
 const {call,db}=setup();
 const r=await Promise.all(Array.from({length:80},(_,i)=>call('/api/visit',{id:hex(i+1)})));
 assert.deepEqual(r.map(x=>x[1].number).sort((a,b)=>a-b),Array.from({length:80},(_,i)=>i+1));
 assert.equal((await call('/api/visit',{id:hex(1)}))[1].number,1);
 assert.equal(db.prepare('SELECT total FROM counter').get().total,80);
});
test('milestone receipt allows one moderated post; pending, rejected and non-milestone posts do not publish',async()=>{
 const {db,call}=setup();db.exec('UPDATE counter SET total=98');
 assert.equal((await call('/api/visit',{id:hex(1)}))[1].canPost,false);
 assert.equal((await call('/api/post',{id:hex(1),message:'対象外'}))[0],409);
 assert.equal((await call('/api/visit',{id:hex(2)}))[1].canPost,true);
 assert.equal((await call('/api/post',{id:hex(2),message:'https://example.invalid'}))[0],400);
 assert.equal((await call('/api/post',{id:hex(2),message:'100番！'}))[0],201);
 assert.equal((await call('/api/post',{id:hex(2),message:'二度目'}))[0],409);
 assert.deepEqual((await call('/api/entries?limit=3'))[1],{entries:[],next:null});
 db.exec("UPDATE guestbook SET state='approved' WHERE n=100");
 assert.equal((await call('/api/entries?limit=3'))[1].entries[0].message,'100番！');
 db.exec("UPDATE guestbook SET state='rejected' WHERE n=100");
 assert.equal((await call('/api/entries?limit=3'))[1].entries.length,0);
});
test('homepage limit and full pagination return approved entries only, without gaps or duplicates',async()=>{
 const {db,call}=setup();
 const ins=db.prepare("INSERT INTO guestbook VALUES(?,? ,0,?)");
 for(let n=100;n<=2400;n+=100)ins.run(n,'#'+n,n===2300?'pending':'approved');
 const [st,home]=await call('/api/entries?limit=3');assert.equal(st,200);assert.deepEqual(home.entries.map(x=>x.n),[2400,2200,2100]);
 const first=(await call('/api/entries?limit=20'))[1];const next=(await call('/api/entries?limit=20&before='+first.next))[1];
 assert.equal(first.entries.length+next.entries.length,23);assert.equal(next.next,null);
 assert.equal(new Set([...first.entries,...next.entries].map(x=>x.n)).size,23);
});
test('old receipts cannot post, cleanup preserves count, abuse gates fail closed',async()=>{
 const {db,call,env}=setup();db.exec('UPDATE counter SET total=99');
 await call('/api/visit',{id:hex(1)});db.exec('UPDATE visit_receipts SET created=0');
 assert.equal((await call('/api/post',{id:hex(1),message:'時間切れ'}))[0],409);
 assert.equal((await call('/api/visit',{id:hex(2)}))[1].number,101);
 assert.equal(db.prepare('SELECT count(*) n FROM visit_receipts').get().n,1);
 assert.equal((await call('/api/visit',{id:hex(3)},'https://other.test'))[0],403);
 env.PUBLIC_LIMIT={limit:async()=>({success:false})};
 assert.equal((await call('/api/visit',{id:hex(3)}))[0],429);
 delete env.PUBLIC_LIMIT;assert.equal((await call('/api/entries'))[0],503);
});
