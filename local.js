/* Simpanan dalam telefon (IndexedDB). Memberi antara muka sama seperti versi Claude: db, assets, downloads. */
(()=>{
const DB='defect-pmbk',docs=new Map(),urls=new Map(),subs=new Set(),meta=new Map();
const P=r=>new Promise((y,n)=>{r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)});
const open=new Promise((y,n)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('photos');r.result.createObjectStore('meta')};r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)});
const tx=async(store,mode,fn)=>{const d=await open;return new Promise((y,n)=>{const t=d.transaction(store,mode);let v;Promise.resolve(fn(t.objectStore(store))).then(x=>v=x,n);t.oncomplete=()=>y(v);t.onabort=t.onerror=()=>n(t.error?.name==='QuotaExceededError'?{code:'quota_exceeded'}:t.error)})};
const all=store=>tx(store,'readonly',async s=>{const[k,v]=await Promise.all([P(s.getAllKeys()),P(s.getAll())]);return k.map((x,i)=>[x,v[i]])});
const ready=(async()=>{for(const[k,v]of await all('docs'))docs.set(k,v);for(const[k,v]of await all('photos'))urls.set(k,URL.createObjectURL(v));for(const[k,v]of await all('meta'))meta.set(k,v)})();
/* meta: 'd:<id>' belum dihantar (nilai: masa ubah), 'x:<id>' dipadam, 'u:<gambar>' sudah di Drive, 'cursor' */
const mark=async(k,v)=>{await tx('meta','readwrite',s=>P(v==null?s.delete(k):s.put(v,k)));v==null?meta.delete(k):meta.set(k,v)};
const fire=()=>subs.forEach(f=>f()),J=x=>JSON.parse(JSON.stringify(x));
const snap=p=>({id:p.split('/').pop(),exists:docs.has(p),data:()=>docs.get(p),metadata:{fromCache:false}});
const list=c=>({docs:[...docs.keys()].filter(k=>k.startsWith(c+'/')).sort().map(snap),metadata:{fromCache:false}});
const listen=(get,f)=>{const g=()=>f(get());subs.add(g);queueMicrotask(g);return()=>subs.delete(g)};
const put=async(p,v)=>{await tx('docs','readwrite',s=>P(s.put(v,p)));docs.set(p,v);fire()};
const isD=p=>p.startsWith('defects/');
const local=async(p,v)=>{if(isD(p)){const id=p.slice(8);v={...v,updated:Math.max(Date.now(),(docs.get(p)?.updated||0)+1,(meta.get('x:'+id)||0)+1)};await mark('d:'+id,v.updated);await mark('x:'+id,null)}await put(p,v);if(isD(p))soon()};
const db={collection:c=>({get:async()=>list(c),onSnapshot:f=>listen(()=>list(c),f)}),
 doc:p=>({get:async()=>snap(p),onSnapshot:f=>listen(()=>snap(p),f),set:d=>local(p,J(d)),
  update:async d=>{if(!docs.has(p))throw{code:'missing'};await local(p,{...docs.get(p),...J(d)})},
  delete:async()=>{const at=Math.max(Date.now(),(docs.get(p)?.updated||0)+1);if(isD(p)){await mark('x:'+p.slice(8),at);await mark('d:'+p.slice(8),at)}await tx('docs','readwrite',s=>P(s.delete(p)));docs.delete(p);fire();if(isD(p))soon()}})};
const uid=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const addPhoto=async(id,b)=>{await tx('photos','readwrite',s=>P(s.put(b,id)));urls.set(id,URL.createObjectURL(b))};
const assets={upload:async b=>{const id=uid();await addPhoto(id,b);return{id}},
 delete:async id=>{await tx('photos','readwrite',s=>P(s.delete(id)));const u=urls.get(id);urls.delete(id);if(u)setTimeout(()=>URL.revokeObjectURL(u),1e4)}};
/* ---- Google Drive ---- */
const conf=()=>{try{return JSON.parse(localStorage.getItem('defect:drive'))}catch{return null}};
const okUrl=u=>/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(u)||(['127.0.0.1','localhost'].includes(location.hostname)&&u===location.origin+'/gs');
const call=async(op,body,c=conf())=>{const r=await fetch(c.url,{method:'POST',headers:{'content-type':'text/plain;charset=utf-8'},body:JSON.stringify({kod:c.kod,op,...body}),credentials:'omit'});const j=await r.json();if(!j.ok)throw{code:'drive',error:j.error};return j};
const toBlob=(id,data)=>{const m=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data||'');if(!m)return null;const s=atob(m[2]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Blob([a],{type:m[1]})};
const want=new Map();
const needPhoto=id=>{if(urls.has(id))return Promise.resolve(urls.get(id));if(!conf()||!okId(id))return Promise.reject(Error('img'));if(!want.has(id))want.set(id,call('getphoto',{id}).then(async j=>{const b=toBlob(id,j.data);if(!b)throw Error('img');await addPhoto(id,b);await mark('u:'+id,1);want.delete(id);return urls.get(id)}).catch(e=>{setTimeout(()=>want.delete(id),3e4);throw e}));return want.get(id)};
window.needPhoto=needPhoto;
const EMPTY="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'/%3E";
window.photoUrl=id=>{if(urls.has(id))return urls.get(id);const fresh=!want.has(id);needPhoto(id).then(()=>fresh&&fire(),()=>{});return EMPTY};
let state='',busy=false,again=false,timer;
const pending=()=>[...meta.keys()].filter(k=>k.startsWith('d:')).length;
const show=s=>{state=s;const n=pending(),e=document.getElementById('drv');if(e)e.textContent=!conf()?'':busy?'Menghantar ke Drive…':n?n+' belum dihantar ke Drive':state==='kod'?'Kod akses Drive tidak sah':state==='gagal'?'Drive tidak dapat dicapai':'Semua sudah di Drive';window.onDrive?.()};
const soon=(ms=1500)=>{clearTimeout(timer);timer=setTimeout(sync,ms);show(state)};
async function sync(){
  if(!conf())return show('');if(busy){again=true;return}if(!navigator.onLine)return show('gagal');
  busy=true;show('');let res='ok';
  try{
    const list=[];
    for(const[k,at]of[...meta].filter(([k])=>k.startsWith('d:')).slice(0,50)){
      const id=k.slice(2),d=docs.get('defects/'+id);
      if(!d){list.push({at,d:{id,deleted:true,updated:at}});continue}
      for(const ph of[...(d.before||[]),...(d.after||[])])if(!meta.has('u:'+ph)){const b=await tx('photos','readonly',s=>P(s.get(ph)));if(b){await call('photo',{id:ph,unit:d.unit,data:await b64(b)});await mark('u:'+ph,1)}}
      list.push({at,d:{id,...d}});
    }
    if(list.length){const r=await call('push',{defects:list.map(x=>x.d)});
      for(const{at,d}of list){if(meta.get('d:'+d.id)===at)await mark('d:'+d.id,null);const now=docs.get('defects/'+d.id),no=r.nos?.[d.id];if(now&&no&&now.no!==no)await put('defects/'+d.id,{...now,no})}}
    const r=await call('pull',{since:meta.get('cursor')||0});
    for(const d of r.defects||[]){
      if(!d||!okId(d.id)||meta.has('d:'+d.id))continue;const p='defects/'+d.id,old=docs.get(p);
      if(d.deleted){if(old&&old.updated<=d.updated){await tx('docs','readwrite',s=>P(s.delete(p)));docs.delete(p);fire()}await mark('x:'+d.id,d.updated);continue}
      if((meta.get('x:'+d.id)||0)>=d.updated)continue;
      const c=tidy(d);if(c&&(!old||old.updated<c.updated||old.no!==c.no))await put(p,c);
    }
    if(r.cursor)await mark('cursor',r.cursor);
    if(pending()&&list.length)again=true;
  }catch(e){res=e?.error==='kod'?'kod':'gagal'}
  busy=false;show(res);if(again){again=false;if(res==='ok')soon(500)}
}
window.drive={get on(){return!!conf()},get text(){return!conf()?'Belum disambung.':busy?'Menghantar ke Drive…':pending()?pending()+' defect belum dihantar.':state==='kod'?'Kod akses tidak sah.':state==='gagal'?'Drive tidak dapat dicapai. App akan cuba lagi.':'Semua sudah di Drive.'},sync,
 async connect(url,kod){url=url.trim();kod=kod.trim();if(!okUrl(url)||!/^\w{16,64}$/.test(kod))throw Error('bentuk');await call('pull',{since:Number.MAX_SAFE_INTEGER},{url,kod});await ready;
  if(conf()?.url!==url){for(const k of[...meta.keys()])if(k==='cursor'||k.startsWith('u:'))await mark(k,null);for(const[k,v]of docs)if(isD(k))await mark('d:'+k.slice(8),v.updated)}
  localStorage.setItem('defect:drive',JSON.stringify({url,kod}));soon(10)},
 link(){const c=conf();return location.origin+location.pathname+'#pasang-'+btoa(JSON.stringify([c.url,c.kod])).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')},
 async fromLink(s){const m=/#pasang-([\w-]+)/.exec(s);if(!m)throw Error('bentuk');let a;try{a=JSON.parse(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')))}catch{throw Error('bentuk')}if(!okUrl(a[0])||!/^\w{16,64}$/.test(a[1]))throw Error('bentuk');
  if(navigator.onLine)await drive.connect(a[0],a[1]);else localStorage.setItem('defect:drive',JSON.stringify({url:a[0],kod:a[1]}))}};
if(location.hash.startsWith('#pasang-')){const s=location.hash;history.replaceState(null,'',location.pathname+'#senarai');drive.fromLink(s).catch(()=>{const n=document.getElementById('note');if(n){n.hidden=false;n.textContent='Sambungan ke Drive gagal. Semak internet, kemudian buka link penuh sekali lagi.'}})}
for(const e of['online','focus'])addEventListener(e,()=>soon(300));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon(300)});
setInterval(()=>{if(!document.hidden)sync()},6e4);ready.then(()=>soon(300));

/* Fail siap: pengguna pilih hantar (WhatsApp, e-mel) atau simpan. */
const TYPE={pdf:'application/pdf',csv:'text/csv',json:'application/json'};
const downloads={save:({filename,data})=>new Promise((y,n)=>{
  const file=new File([data],filename,{type:TYPE[filename.split('.').pop()]||'application/octet-stream'}),d=document.createElement('dialog');
  const can=!!navigator.canShare?.({files:[file]});
  d.innerHTML='<div class="stack"><h3>Fail sudah siap</h3><p class="meta"></p><button class="btn pri" data-a="share">Hantar melalui WhatsApp atau e-mel</button><button class="btn" data-a="save">Simpan dalam telefon</button><button class="btn" data-a="no">Tutup</button></div>';
  d.querySelector('p').textContent=filename+' ('+(file.size/1048576).toFixed(1)+' MB)';d.querySelector('[data-a=share]').hidden=!can;
  let ok=false;
  d.onclick=async e=>{const a=e.target.dataset?.a;if(!a)return;
    if(a==='share')try{await navigator.share({files:[file],title:filename});ok=true;d.close()}catch(x){if(x?.name!=='AbortError')d.querySelector('p').textContent='Tidak dapat dihantar terus. Tekan Simpan, kemudian lampirkan fail itu.'}
    else if(a==='save'){const l=document.createElement('a'),u=URL.createObjectURL(file);l.href=u;l.download=filename;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4);ok=true;d.close()}
    else d.close()};
  d.onclose=()=>{d.remove();ok?y({status:'saved'}):n({code:'declined'})};document.body.append(d);d.showModal();
})};

function okId(s){return typeof s==='string'&&/^[\w-]{1,60}$/.test(s)}
function tidy(d){
  const S=x=>String(x??'').slice(0,300),N=x=>typeof x==='number'&&isFinite(x)?x:null,ST=['open','fix','check','closed'],I=a=>(Array.isArray(a)?a:[]).filter(okId);
  if(!d||!okId(d.id)||!/^344[2-9]$/.test(d.unit)||!ST.includes(d.status))return null;
  return{title:S(d.title),unit:d.unit,room:S(d.room),spot:S(d.spot),cat:S(d.cat),sev:[1,2,3].includes(d.sev)?d.sev:2,status:d.status,by:S(d.by).slice(0,40),no:N(d.no),before:I(d.before),after:I(d.after),planId:/^344[2-9]-(gf|ff|rf)$/.test(d.planId)?d.planId:null,x:N(d.x),y:N(d.y),created:N(d.created)||Date.now(),updated:N(d.updated)||Date.now(),log:(Array.isArray(d.log)?d.log:[]).filter(l=>l&&ST.includes(l.s)&&N(l.t)).map(l=>({s:l.s,t:l.t})).slice(-60)};
}
/* Hantar dan gabung data antara telefon. */
const b64=b=>new Promise((y,n)=>{const r=new FileReader();r.onload=()=>y(r.result);r.onerror=()=>n(r.error);r.readAsDataURL(b)});
window.backup={
 async make(){
  await ready;const defects=[...docs].filter(([k])=>k.startsWith('defects/')).map(([k,v])=>({id:k.slice(8),...v}));
  const parts=['{"app":"defect-pmbk","v":1,"defects":'+JSON.stringify(defects)+',"photos":{'];let first=true;
  for(const[k,b]of await all('photos')){parts.push((first?'':',')+JSON.stringify(k)+':'+JSON.stringify(await b64(b)));first=false}
  parts.push('}}');return{n:defects.length,blob:new Blob(parts,{type:'application/json'})}},
 async merge(file){
  await ready;let j;try{j=JSON.parse(await file.text())}catch{throw Error('bad')}
  if(j?.app!=='defect-pmbk'||!Array.isArray(j.defects))throw Error('bad');
  let add=0,upd=0;
  const save=async ids=>{const o=[];for(const id of Array.isArray(ids)?ids:[]){if(!okId(id))continue;if(!urls.has(id)){const b=toBlob(id,j.photos?.[id]);if(!b)continue;await addPhoto(id,b)}o.push(id)}return o};
  for(const d of j.defects){
   const c=tidy(d);if(!c)continue;
   const p='defects/'+d.id,old=docs.get(p);if(old&&(old.updated||0)>=c.updated)continue;
   const nos=[...docs].filter(([k])=>k.startsWith('defects/')&&k!==p).map(([,v])=>+v.no||0);
   let no=old?old.no:c.no;if(!no||nos.includes(no))no=Math.max(0,...nos)+1;
   await put(p,{...c,no,before:await save(c.before),after:await save(c.after)});await mark('d:'+d.id,c.updated);
   old?upd++:add++}
  if(add+upd)soon();return{add,upd}}
};
const caps={db,assets,downloads};
window.claude={use:async n=>{await ready;return caps[n]||null}};
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
let ask=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;const b=document.getElementById('p-inst');if(b)b.hidden=false});
window.installer={get can(){return!!ask},go:async()=>{const a=ask;ask=null;await a?.prompt()}};
})();
