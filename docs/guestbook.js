(() => {
'use strict';
const get=id=>document.getElementById(id);
const config=window.KAPIOKA_GUESTBOOK_API||(['localhost','127.0.0.1'].includes(location.hostname)?location.origin:'');
const number=n=>Number(n).toLocaleString('ja-JP');
const stamp=n=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'short',day:'numeric'}).format(new Date(n));
async function request(path,body){
  if(!config)throw Error('not_configured');
  const r=await fetch(new URL(path,config),{cache:'no-store',signal:AbortSignal.timeout(9000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  let data;try{data=await r.json()}catch{throw Error('unavailable')}
  if(!r.ok)throw Error(data.error||'unavailable');return data;
}
function row(o){
  const li=document.createElement('li'),tag=document.createElement('b'),time=document.createElement('time');
  tag.textContent='#'+number(o.n);time.textContent=stamp(o.created);
  li.append(tag,document.createTextNode('　'+o.message+'　'),time);return li;
}
function getReceipt(){
  const key='kapioka-top-visit-v1',now=Date.now();
  try{const old=JSON.parse(localStorage.getItem(key)||'null');if(old&&typeof old.at==='number'&&now>=old.at&&now-old.at<30*60_000&&/^[a-f0-9]{32}$/.test(old.id))return old.id;}catch{}
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  try{localStorage.setItem(key,JSON.stringify({id,at:now}))}catch{}return id;
}
if(get('retro')){
 const status=get('visit-status'), entries=get('guest-entries'), book=get('book-status'), form=get('guest-form'), input=get('guest-text');
 let id;
 request('/api/entries?limit=3').then(v=>{entries.replaceChildren(...v.entries.map(row));book.textContent=v.entries.length?'公開済みの直近'+v.entries.length+'件':'公開済みの投稿はまだありません。';}).catch(()=>{book.textContent='今は投稿を取得できません。';});
 (async()=>{
   id=getReceipt();const v=await request('/api/visit',{id});
   get('visit-digits').replaceChildren(...String(v.number).padStart(5,'0').split('').map(d=>{const e=document.createElement('span');e.textContent=d;return e}));
   get('next-number').textContent=number(v.next);status.textContent='あなたは'+number(v.number)+'番目のお客さまです。';
   if(v.canPost){status.textContent+=' キリ番おめでとう！';status.classList.add('hit');form.hidden=false;}
 })().catch(()=>{status.textContent='今は訪問番号を取得できません。';});
 form.addEventListener('submit',async e=>{
   e.preventDefault();const b=form.querySelector('button');if(b.disabled||!id||!input.value.trim())return;
   b.disabled=true;
   try{await request('/api/post',{id,message:input.value});form.hidden=true;input.value='';status.textContent='ひとことを受け付けました。確認後に掲載します。';}
   catch(err){if(err.message==='not_available'){form.hidden=true;status.textContent='このキリ番は投稿済みか、投稿できる時間を過ぎています。';}
   else{b.disabled=false;status.textContent=err.message==='message'?'リンクや改行は入れず、60文字以内で入力してね。':'今は受付結果を確認できません。';}}
 });
}
if(get('guest-archive')){
 const list=get('archive-entries'),status=get('archive-status'),more=get('archive-more');let cursor=null,busy=false;
 async function load(){
   if(busy)return;busy=true;more.disabled=true;
   try {const v=await request('/api/entries?limit=20'+(cursor!==null?'&before='+encodeURIComponent(cursor):''));
     list.append(...v.entries.map(row));cursor=v.next;more.hidden=cursor===null;
     status.textContent=list.children.length?'公開済み '+list.children.length+'件を表示中':'公開済みの投稿はまだありません。';
   }catch{status.textContent='今は投稿を取得できません。';more.hidden=false;more.textContent='再取得';}
   finally{busy=false;more.disabled=false;}
 }
 more.addEventListener('click',()=>{more.textContent='さらに表示';void load();});void load();
}
})();