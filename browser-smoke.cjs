const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),{DatabaseSync}=require('node:sqlite'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const {default:app}=await import('./worker/worker.mjs');const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('worker/migrations/0001_counter.sql','utf8'));db.exec('UPDATE counter SET total=2499');
 const insert=db.prepare('INSERT INTO guestbook VALUES(?,?,?,?)');
 for(let i=1;i<=24;i++)insert.run(i*100,'検証用の架空投稿 '+i,Date.now(),i===24?'pending':'approved');
 function prepare(sql){const stmt=db.prepare(sql),q=(a)=>({bind(...b){return q(b)},async all(){return {results:stmt.all(...a)}},async first(){return stmt.get(...a)??null},local(){return {results:/^SELECT/i.test(sql)?stmt.all(...a):(stmt.run(...a),[])}}});return q([]);}
 const allow={limit:async()=>({success:true})};
 const env={PUBLIC_LIMIT:allow,POST_LIMIT:allow,DB:{prepare,batch:async qs=>{db.exec('BEGIN IMMEDIATE');try{let x=qs.map(q=>q.local());db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}}};
 const server=createServer(async(req,res)=>{
   try{
   if(req.url.startsWith('/api/')){const b=[];for await(const c of req)b.push(c);
     const h=new Headers(req.headers);h.set('CF-Connecting-IP','192.0.2.1');if(req.method==='POST')h.set('Origin',env.SITE_ORIGIN);
     const r=await app.fetch(new Request(env.SITE_ORIGIN+req.url,{method:req.method,headers:h,...(b.length?{body:Buffer.concat(b)}:{})}),env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
   }
   const file={'/':'index.html','/guestbook.html':'guestbook.html','/guestbook.js':'guestbook.js','/site-config.js':'site-config.js'}[req.url];
   if(!file){res.writeHead(404).end();return;}
   res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8'});res.end(readFileSync('docs/'+file));
   }catch(e){res.writeHead(500).end(String(e));}
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));env.SITE_ORIGIN='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 browser=await chromium.launch({executablePath:await (await import('@sparticuz/chromium')).default.executablePath(),args:['--no-sandbox']});
 const p=await browser.newPage({viewport:{width:390,height:844}});await p.goto(env.SITE_ORIGIN);
 await p.getByText('あなたは2,500番目のお客さまです。').waitFor();await p.getByText('公開済みの直近3件').waitFor();
 assert.equal(await p.locator('#guest-entries li').count(),3);
 await p.locator('#guest-text').fill('ローカル試験2500番');await p.getByRole('button',{name:'確認に出す'}).click();
 await p.getByText('ひとことを受け付けました。確認後に掲載します。').waitFor();
 assert.equal(db.prepare('SELECT state FROM guestbook WHERE n=2500').get().state,'pending');
 await p.reload();await p.getByText('あなたは2,500番目のお客さまです。').waitFor();
 assert.equal(await p.getByRole('button',{name:'確認に出す'}).isVisible(),false);
 assert.equal(db.prepare('SELECT total FROM counter').get().total,2500);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.getByRole('link',{name:'ひとこと帳の全件を見る →'}).click();
 await p.getByText('公開済み 20件を表示中').waitFor();assert.equal(await p.locator('#archive-entries li').count(),20);
 await p.getByRole('button',{name:'さらに表示'}).click();await p.getByText('公開済み 23件を表示中').waitFor();assert.equal(await p.locator('#archive-entries li').count(),23);
 assert.equal(await p.getByText('ローカル試験2500番').count(),0);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('Chromium 390px: live SQLite counter, no duplicate on reload, home 3, pending hidden, archive 20+3, no overflow');
 }finally{if(browser)await browser.close();server.close();db.close();}
})().catch(e=>{console.error(e);process.exit(1)});
