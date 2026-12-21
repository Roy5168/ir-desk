const DATA=/*DATA*/null,raw=DATA.raw,IND=DATA.ind,META=DATA.meta
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],icons={star:'M6 3H18V21L12 17L6 21Z',search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',download:'M12 3V15M7 10L12 15L17 10M4 16V21H20V16',cal:'M4 5H20V21H4ZM4 10H20M8 3V7M16 3V7',layers:'M12 3L21 8L12 13L3 8ZM3 13L12 18L21 13',chev:'M6 9L12 15L18 9',next:'M9 6L15 12L9 18',video:'M2 6H15V18H2ZM15 10L22 6V18L15 14',pin:'M12 22Q-3 8 7 4Q12 1 17 4Q27 8 12 22ZM15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10',clock:'M12 3A9 9 0 1 1 12 21A9 9 0 1 1 12 3M12 7V12L15 14'};
const icon=k=>`<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]),URLRE=/https?:\/\/[^\s)）]+/g,HOUR=36e5,DAY=864e5;
for(let [id,k] of [['fav','star'],['past','clock'],['grp','layers'],['search','search'],['export','download'],['ics','cal']])$('#'+id).insertAdjacentHTML('afterbegin',icon(k))
// 主辦單位：依已知主辦機構名單找說明文字中最先出現者；找不到再看「參加○○舉辦」；本公司召開／自辦＝公司自辦
const HOSTS=[['證交所',/臺灣證券交易所|台灣證券交易所|證交所/],['櫃買中心',/櫃買中心|櫃檯買賣中心/],['高盛',/高盛|Goldman/i],['摩根士丹利',/摩根士丹利|大摩|Morgan\s*Stanley/i],['摩根大通',/摩根大通|小摩|J\.?\s?P\.?\s?Morgan/i],['美銀',/美銀|美林|BofA|Bank of America|Merrill/i],['花旗',/花旗|\bCiti\b/],['野村',/野村|Nomura/i],['瑞銀',/瑞銀|\bUBS\b/],['麥格理',/麥格理|Macquarie/i],['滙豐',/[匯滙]豐|HSBC/],['大和國泰證券',/大和國泰|大和證券|Daiwa/i],['瑞穗',/瑞穗|Mizuho/i],['里昂',/里昂|CLSA/],['傑富瑞',/傑富瑞|Jefferies/i],['德意志',/德意志|Deutsche/i],['巴克萊',/巴克萊|Barclays/i],['法國巴黎',/法國巴黎|法巴|BNP/]]
.concat([['永豐金','永豐金?'],['群益金鼎','群益(?:金鼎)?'],['中國信託','中國信託|中信'],['元大'],['凱基'],['富邦'],['國泰'],['台新'],['統一'],['元富'],['兆豐'],['第一金'],['華南永昌'],['玉山'],['福邦'],['國票'],['德信'],['宏遠'],['康和'],['日盛'],['新光'],['合庫'],['臺銀','[臺台]銀'],['土銀'],['彰銀'],['大昌'],['犇亞'],['亞東'],['光和'],['致和'],['永興'],['京城']].map(([n,re])=>[n+'證券',new RegExp('(?:'+(re||n)+')(?:綜合)?(?:證券|投顧)')]))
const hostOf=s=>{if(!s)return '';let best=null;for(let [n,re] of HOSTS){let i=s.search(re);if(i>=0&&(!best||i<best[1]))best=[n,i]}if(best)return best[0]
let m=s.match(/參[加與](?:由)?(.{2,20}?)所?(?:舉辦|舉行|辦理|主辦)/);if(m)return m[1].replace(/\s*[（(].*?[)）]\s*/g,'').trim()
return /自辦|本公司.{0,25}(?:召開|舉辦|自行)/.test(s)?'公司自辦':''}
const wdOf=(y,mo,d)=>'週'+'日一二三四五六'[new Date(y,mo-1,d).getDay()]
const rows=raw.map(([name,sym,dt,area,place,note,x={}])=>{
let yahoo=x.src!=='mops',broker=hostOf(note),bY=false
if(!broker&&x.yNote){broker=hostOf(x.yNote)||(/^本公司/.test(x.yNote)?'公司自辦':'');bY=!!broker}
place=place.replace(/([^\s)）])\n(?=[^\s(（])/g,'$1') // 原始資料斷在字中間的換行
let code=sym.split('.')[0],[y,mo,d,h,mi]=dt.match(/\d+/g).map(Number),link=(place.match(URLRE)||[])[0]||'',start=Date.UTC(y,mo-1,d,h-8,mi)
let endMs=start+HOUR;if(x.end){let [ey,em,ed]=x.end.split('/').map(Number);endMs=Math.max(endMs,Date.UTC(ey,em-1,ed,15,59))} // 多日場次：到最後一天 23:59 才算結束
return {name,sym,dt,place,note,link,code,placeText:place.replace(URLRE,'').trim()||place,id:sym+dt,day:dt.slice(5,10),time:dt.slice(-5),
start,endMs,ind:(IND[code]||[])[0]||'未分類',broker:broker||'未註明',bY:bY||yahoo&&!!broker,yahoo,x,market:(IND[code]||[])[1]||(sym.endsWith('.TWO')?'上櫃':'上市'),abroad:area==='國外',wd:wdOf(y,mo,d),
// 形式：地點寫「台北」但說明為線上會議者（如元大金）亦歸線上
mode:/實體.*線上/s.test(place+' '+note)?'混合':/線上|webex/i.test(place)||/線上|webex/i.test(note)&&!/\d+號/.test(place)?'線上':'實體'}}).sort((a,b)=>a.start-b.start||a.code.localeCompare(b.code))
// 筆記鍵：代號｜日期（同一公司同一天有兩場才加時間）；場次時間被公司修改時筆記仍對得上
{let n={};rows.forEach(r=>{let k=r.code+'|'+r.dt.slice(0,10);n[k]=(n[k]||0)+1});rows.forEach(r=>{let k=r.code+'|'+r.dt.slice(0,10);r.nk=n[k]>1?k+' '+r.time:k})}
const byNk=new Map(rows.map(r=>[r.nk,r]))
// 同一天後來加開／取消一場時，鍵會在「代號｜日期」與「代號｜日期 時間」之間變動：兩種都找
const noteKey=r=>{if(NOTES.has(r.nk))return r.nk;let a=r.code+'|'+r.dt.slice(0,10),b=a+' '+r.time;return NOTES.has(b)?b:NOTES.has(a)&&!rows.some(o=>o!==r&&o.nk!==r.nk&&o.code===r.code&&o.dt.slice(0,10)===r.dt.slice(0,10)&&(NOTES.get(a).snap||{}).dt===o.dt)?a:r.nk}
const noteOf=r=>NOTES.get(noteKey(r))
const rowOfNote=n=>byNk.get(n.k)||rows.find(r=>noteKey(r)===n.k)
let day='',only=false,showPast=false,saved=new Set(),shown,grouped=false,folded=new Set();
try{({grouped=false,folded=[]}=JSON.parse(localStorage.irDeskView||'{}'));folded=new Set(folded)}catch{}
const keepView=()=>{try{localStorage.irDeskView=JSON.stringify({grouped,folded:[...folded]})}catch{}}
try{saved=new Set(JSON.parse(localStorage.irDesk||'[]'))}catch{}
const now=()=>Date.now(),ended=r=>now()>r.endMs
const fetched=new Date(META.fetched),fd=new Date(fetched.getTime()+8*HOUR).toISOString(),fetchedText=fd.slice(0,10).replace(/-/g,'/')+' '+fd.slice(11,16)
$('#updated').textContent='資料更新於 '+fetchedText;$('#nMops').textContent=rows.filter(r=>!r.yahoo).length;$('#nYahoo').textContent=rows.filter(r=>r.yahoo).length;$('#fetched').textContent=fetchedText;$('#indFetched').textContent=META.indFetched
{let age=(Date.now()-fetched)/DAY;if(age>=1.5){$('#stale').hidden=false;$('#stale').textContent=`⚠ 資料已 ${Math.floor(age)} 天未更新`}}
function header(){let up=rows.filter(r=>!ended(r));$('#stats').innerHTML='共 <strong>'+up.length+'</strong> 場'
if(!up.length){$('#range').textContent='目前沒有即將舉行的場次';return}
let ds=up.map(r=>r.dt.slice(0,10).split('/').map(Number)),a=ds[0],b=ds[ds.length-1];$('#range').textContent=`${a[0]} 年 ${a[1]} 月 ${a[2]} 日 – ${b[0]!==a[0]?b[0]+' 年 ':''}${b[0]!==a[0]||b[1]!==a[1]?b[1]+' 月 ':''}${b[2]} 日`}
for(let k of ['上市','上櫃','創新板','興櫃',...new Set(rows.map(r=>r.market))].filter((k,i,a)=>a.indexOf(k)===i&&rows.some(r=>r.market===k)))$('#market').add(new Option(k+'（'+rows.filter(r=>r.market===k).length+'）',k))
for(let [k,n] of Object.entries(rows.reduce((m,r)=>(m[r.ind]=(m[r.ind]||0)+1,m),{})).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-Hant')))$('#ind').add(new Option(k+'（'+n+'）',k))
const DEF_BROKER='永豐金證券'
for(let [k,n] of Object.entries(rows.reduce((m,r)=>(m[r.broker]=(m[r.broker]||0)+1,m),{[DEF_BROKER]:0})).sort((a,b)=>(b[0]===DEF_BROKER)-(a[0]===DEF_BROKER)||(a[0]==='公司自辦')-(b[0]==='公司自辦')||(a[0]==='未註明')-(b[0]==='未註明')||b[1]-a[1]||a[0].localeCompare(b[0],'zh-Hant')))$('#broker').add(new Option(k+'（'+n+'）',k))
$('#broker').value=DEF_BROKER
for(let d of new Set(['',...rows.map(r=>r.day)])){
let el=document.createElement('button');el.innerHTML='<b>'+(d||'全部日期')+'</b><small></small>';el.dataset.day=d;el.dataset.wd=d?rows.find(r=>r.day===d).wd+' · ':'';el.onclick=()=>{day=d;render()};$('#dates').append(el)}
// ---- 衝堂偵測：每場以 1 小時估算，只看尚未結束的收藏場次 ----
const live=()=>{let t=Date.now();return rows.filter(r=>saved.has(r.id)&&t<=r.start+HOUR)}
const clashOf=(r,L=live())=>L.filter(o=>o!==r&&Math.abs(o.start-r.start)<HOUR)
const hm=ms=>new Date(ms+8*HOUR).toISOString().slice(11,16),who=L=>L.map(o=>o.name+'（'+o.time+'）').join('、')
function clusters(L){let out=[],c=null;for(let r of [...L].sort((a,b)=>a.start-b.start)){if(c&&r.start<c.end){c.rs.push(r);c.end=Math.max(c.end,r.start+HOUR)}else out.push(c={rs:[r],end:r.start+HOUR})}return out.filter(c=>c.rs.length>1)}
let clashGroups=[],toastT
function toast(m){let el=$('#toast');el.textContent=m;el.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),5000)}
function reset(){day='';only=false;$$('#vList select,#vList input').forEach(x=>x.value='');$('#dates').scrollLeft=0;render()}
const STAT={plan:'預計參加',att:'已參加',skip:'未參加'},HOW=['實體','線上','看錄影','只看簡報'],VIEW={pos:'正面',neu:'中性',neg:'負面'}
const nbadge=r=>{let n=noteOf(r);if(!n)return '';return STAT[n.status]?`<span class="nb ${n.status}">${STAT[n.status]}</span>`:`<span class="nb note">有筆記</span>`}
function render(){
header()
let q=$('#search input').value.trim().toLowerCase(),f=['market','mode','ind','broker'].map(k=>[k,$('#'+k).value]).filter(x=>x[1]),t=now()
let base=rows.filter(r=>(showPast||!ended(r))&&(!only||saved.has(r.id))&&f.every(([k,v])=>r[k]===v)&&(r.name+r.code+r.ind+r.broker).toLowerCase().includes(q))
$$('#dates button').forEach(x=>{let d=x.dataset.day,all=rows.filter(r=>r.day===d),gone=d&&all.every(ended);x.hidden=gone&&!showPast;if(x.hidden&&day===d)day=''})
shown=base.filter(r=>!day||r.day===day)
$$('#dates button').forEach(x=>{x.classList.toggle('on',day===x.dataset.day);x.setAttribute('aria-pressed',day===x.dataset.day);x.lastChild.textContent=x.dataset.wd+base.filter(r=>!x.dataset.day||r.day===x.dataset.day).length+' 場'})
$('#dates').style.setProperty('--n',$$('#dates button').filter(x=>!x.hidden).length)
for(let [id,v] of [['fav',only],['past',showPast],['grp',grouped]]){$('#'+id).classList.toggle('on',v);$('#'+id).setAttribute('aria-pressed',v)}
$('#count').textContent=shown.length+' 場'
let LV=live(),clash=new Map(LV.map(r=>[r.id,clashOf(r,LV)]).filter(x=>x[1].length));clashGroups=clusters(LV)
$('#clash').hidden=!clashGroups.length
$('#clash').innerHTML=clashGroups.length?`<b>⚠ 收藏的場次有 ${clashGroups.length} 組時間重疊</b><small>每場以 1 小時估算，點一下可只看該日收藏</small>`+clashGroups.map((c,i)=>`<button data-c="${i}">${c.rs[0].day}　${c.rs[0].time}–${hm(c.end)}　${c.rs.map(r=>esc(r.name)).join('、')}</button>`).join(''):''
const item=(r,i)=>{let past=t>r.endMs;return `<div class="row entry${past?' past':''}" data-i="${i}"><time>${r.time}<small>${r.day}${past?' · 已結束':''}</small>${r.yahoo?'<span class="ysrc" title="觀測站尚未申報，資料取自 Yahoo 股市">未申報</span>':''}${clash.has(r.id)?`<span class="clash" title="與 ${esc(who(clash.get(r.id)))} 時間重疊">衝堂</span>`:''}${nbadge(r)}</time><b class="company">${esc(r.name)}<small>${esc(r.code)}<span class="ind"> · ${esc(r.ind)}</span></small></b><span class="tag ${{'上櫃':'otc','創新板':'inno','興櫃':'emg'}[r.market]||''}">${esc(r.market)}</span><span class="mode flex ${r.mode==='實體'?'':'online'}">${icon(r.mode==='實體'?'pin':'video')}${esc(r.mode)}</span><span class="place">${esc(r.placeText)}</span><button class="icon star ${saved.has(r.id)?'saved':''}" aria-label="收藏${esc(r.name)}" aria-pressed="${saved.has(r.id)}">${icon('star')}</button><button class="icon" aria-label="${esc(r.name)}詳情">${icon('next')}</button></div>`}
let html
if(grouped){let G=new Map();shown.forEach((r,i)=>{if(!G.has(r.ind))G.set(r.ind,[]);G.get(r.ind).push(i)})
html=[...G].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'zh-Hant')).map(([k,is])=>{let open=!folded.has(k),days=Object.entries(is.reduce((m,i)=>(m[shown[i].day]=(m[shown[i].day]||0)+1,m),{})).map(([d,n])=>d+(n>1?'×'+n:'')).join('、')
return `<button class="grp${open?' open':''}" data-g="${esc(k)}" aria-expanded="${open}">${icon('chev')}<b>${esc(k)}</b><span class="gn">${is.length} 場</span><small>${days}</small></button>`+(open?is.map(i=>item(shown[i],i)).join(''):'')}).join('')}
else html=shown.map(item).join('')
$('#list').innerHTML=html||'<div id="empty">沒有符合條件的場次<button id="resetAll">清除所有篩選</button></div>'
$('#export').disabled=$('#ics').disabled=!shown.length}
// ---- 行事曆（.ics）----
const utc=ms=>new Date(ms).toISOString().replace(/[-:]|\.\d+/g,'')
const icsEsc=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n')
function fold(line){let enc=new TextEncoder(),out=[],cur='',n=0;for(let ch of line){let b=enc.encode(ch).length;if(n+b>(out.length?74:75)){out.push(cur);cur='';n=0}cur+=ch;n+=b}out.push(cur);return out.join('\r\n ')}
const title=r=>`${r.name}（${r.code}）法說會`
const desc=r=>`形式：${r.mode}\n地點／平台：${r.place}\n說明：${r.note}\n主辦：${r.broker}${r.bY?'（Yahoo 補充）':''}\n資料來源：${r.yahoo?'Yahoo 股市（觀測站尚未申報）':'公開資訊觀測站'}\n${r.market} · ${r.ind}\n※結束時間為預估（1 小時），場次與參加方式請以公司最新公告為準。`
function ics(list){let stamp=utc(Date.now()),L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//IR Desk//Earnings Calls//ZH-TW','CALSCALE:GREGORIAN','METHOD:PUBLISH']
for(let r of list)L.push('BEGIN:VEVENT','UID:'+r.code+'-'+utc(r.start)+'@ir-desk','DTSTAMP:'+stamp,'DTSTART:'+utc(r.start),'DTEND:'+utc(r.start+HOUR),'SUMMARY:'+icsEsc(title(r)),'LOCATION:'+icsEsc(r.placeText),'DESCRIPTION:'+icsEsc(desc(r)),...(r.link?['URL:'+r.link]:[]),'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT30M','DESCRIPTION:'+icsEsc(title(r)),'END:VALARM','END:VEVENT')
L.push('END:VCALENDAR');return L.map(fold).join('\r\n')+'\r\n'}
function save(data,type,name){let a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
// 以 = + - @ 或定位／換行字元開頭的文字（非單純數字）前面加 '，避免試算表當成公式執行
const csvCell=x=>{let v=String(x??'');if(/^[=+\-@\t\r\n]/.test(v)&&!/^[+-]?\d+(\.\d+)?%?$/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}
const csv=rows=>'\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')
const NAS='https://mopsov.twse.com.tw/nas/STR/',nasURL=f=>NAS+encodeURIComponent(f),MOPSW='https://mopsov.twse.com.tw/mops/web/'
const linkify=s=>esc(s).replace(/https?:\/\/[^\s<)）」，、]+/g,u=>`<a class="inline" target="_blank" rel="noopener noreferrer" href="${u}">${u}</a>`)
const okTS=v=>v!=null&&v!==''&&Number.isFinite(+v)&&+v>=0&&+v<4102444800000 // 1970～2100 年的毫秒時間戳
const okURL=u=>/^https?:\/\/[^\s]+$/i.test(String(u||'')) // 只放行 http(s) 連結（資料來自觀測站與備份檔）
const ext=(t,u)=>okURL(u)?`<a class="inline" target="_blank" rel="noopener noreferrer" href="${esc(u)}">${t} ↗</a>`:''
const res=r=>{let L=[];if(r.x.zh)L.push(['中文簡報',nasURL(r.x.zh)]);if(r.x.en)L.push(['英文簡報',nasURL(r.x.en)]);if(r.x.web)L.push(['公司網站',r.x.web]);for(let [k,u] of r.x.links||[])L.push([k.replace(/網址$/,''),u]);L=L.filter(x=>okURL(x[1]))
return L.length?`<small>簡報與相關連結</small><div class="res">${L.map(([k,u])=>`<a target="_blank" rel="noopener noreferrer" href="${esc(u)}">${esc(k)} ↗</a>`).join('')}</div>`:''}
const fname=ext=>'法說會行程'+(day?'_'+day.replace('/',''):'')+'.'+ext
const ymd=(d=new Date())=>new Date(d.getTime()+8*HOUR).toISOString().slice(0,10)
const stamp=ms=>{if(!okTS(ms))return '';let d=new Date(+ms+8*HOUR).toISOString();return d.slice(0,10).replace(/-/g,'/')+' '+d.slice(11,16)}

// ================= 個人資料：IndexedDB，只存在這個瀏覽器 =================
// roy5168.github.io 底下的網站共用同一個來源，資料庫名稱一律加 irdesk 前綴
let NOTES=new Map(),CONTACTS=new Map(),CLIPS=new Map(),MARKS=new Set(),KV={},dbErr=''
function idb(){return idb.p||(idb.p=new Promise((ok,no)=>{if(!window.indexedDB)return no(new Error('這個瀏覽器不支援本機資料庫'));let q=indexedDB.open('irdesk-notes',1);q.onupgradeneeded=()=>{for(let s of ['notes','contacts','clips','kv'])if(!q.result.objectStoreNames.contains(s))q.result.createObjectStore(s)};q.onsuccess=()=>{let d=q.result;d.onversionchange=()=>{d.close();idb.p=null};d.onclose=()=>{idb.p=null};ok(d)};q.onerror=()=>{idb.p=null;no(q.error||new Error('無法開啟本機資料庫'))};q.onblocked=()=>{idb.p=null;no(new Error('本機資料庫被其他分頁占用，請關閉其他 IR Desk 分頁後重新整理'))}}))}
async function dbDo(store,mode,fn){let d=await idb();return new Promise((ok,no)=>{let t=d.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r?r.result:undefined);t.onerror=()=>no(t.error||new Error('寫入失敗'));t.onabort=()=>no(t.error||new Error('寫入中止（可能是儲存空間不足）'))})}
const dbPut=(s,k,v)=>dbDo(s,'readwrite',o=>o.put(v,k)),dbDel=(s,k)=>dbDo(s,'readwrite',o=>o.delete(k)),dbAll=s=>dbDo(s,'readonly',o=>o.getAll())
let persistAsked=false
const BC=window.BroadcastChannel?new BroadcastChannel('irdesk-notes'):null
const bcast=(st,k)=>{try{BC&&BC.postMessage({st,k})}catch{}}
if(BC)BC.onmessage=async({data:{st,k}={}})=>{try{if(st==='all'){try{saved=new Set(JSON.parse(localStorage.irDesk||'[]'))}catch{}let mine=[...DIRTY.values()];await loadStore();mine.forEach(n=>NOTES.set(n.k,n))
if(curNote&&DIRTY.get(curNote.k)!==curNote){let v=NOTES.get(curNote.k);if(v&&v!==curNote){curNote=v;if(tab==='note'&&dlg.open){showTab();toast('另一個分頁還原了備份，這篇筆記已更新為最新內容')}}}return}let v=await dbDo(st,'readonly',o=>o.get(k)),M={notes:NOTES,contacts:CONTACTS,clips:CLIPS}[st]
if(st==='kv'){if(v)KV[v.k]=v.v;if(k==='marks')MARKS=new Set(KV.marks||[]);if(k==='fav'){try{saved=new Set(JSON.parse(localStorage.irDesk||'[]'))}catch{}}}
else if(M){v?M.set(k,v):M.delete(k)}
// 正在編輯同一篇且本分頁沒有未存的修改：換成另一分頁的最新版本
if(st==='notes'&&curNote&&curNote.k===k&&DIRTY.get(k)!==curNote){curNote=v||{k,status:'',view:'',todo:[]};if(tab==='note'&&dlg.open){showTab();toast('這篇筆記已在另一個分頁修改，已更新為最新內容')}}
counts();if(!dlg.open){if(!$('#vList').hidden)render();else if(!$('#vNotes').hidden)renderNotes();else renderContacts()}}catch{}}
async function store(s,k,v){try{v==null?await dbDel(s,k):await dbPut(s,k,v);if(!persistAsked&&navigator.storage&&navigator.storage.persist){persistAsked=true;navigator.storage.persist().catch(()=>{})}return true}
catch(e){toast('⚠ 儲存失敗：'+(e&&e.message||e)+'。請先用「備份與還原」匯出，避免資料遺失。');return false}}
const setKV=(k,v)=>{KV[k]=v;return store('kv',k,{k,v}).then(ok=>(ok&&bcast('kv',k),ok))}
async function loadStore(){try{let [n,c,cl,kv]=await Promise.all(['notes','contacts','clips','kv'].map(dbAll))
NOTES=new Map(n.map(x=>[x.k,x]));CONTACTS=new Map(c.map(x=>[x.id,x]));CLIPS=new Map(cl.map(x=>[x.id,x]));kv.forEach(x=>KV[x.k]=x.v);MARKS=new Set(KV.marks||[])}
catch(e){dbErr=e&&e.message||String(e)}
counts();backupWarn();render();if(!$('#vNotes').hidden)renderNotes();if(!$('#vContacts').hidden)renderContacts()}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const FIELDS=['how','with','ops','outlook','qa','risk','other','viewText','tags']
const hasContent=n=>!!(n.status||n.view||FIELDS.some(f=>(n[f]||'').trim())||(n.todo||[]).some(t=>t.t.trim()))
function counts(){$('#nN').textContent=[...NOTES.values()].filter(hasContent).length;$('#nC').textContent=CONTACTS.size}
function backupWarn(){let el=$('#bkwarn'),n=NOTES.size+CONTACTS.size+CLIPS.size,last=KV.lastBackup||0
if(dbErr){el.hidden=false;el.innerHTML=`⚠ 無法使用本機資料庫（${esc(dbErr)}），筆記與名片功能暫停。若使用無痕視窗，請改用一般視窗。`;return}
let snooze=0;try{snooze=+sessionStorage.irdeskSnooze||0}catch{}
if(!n||now()-last<7*DAY||snooze){el.hidden=true;return}
el.hidden=false;el.innerHTML=`💾 筆記與名片只存在這個瀏覽器，${last?'距上次備份已 '+Math.floor((now()-last)/DAY)+' 天':'還沒有備份過'}；瀏覽器清除資料或長期未開啟時可能被刪除。<button id="bkNow">立即備份</button><button class="x" id="bkLater" aria-label="稍後提醒">×</button>`}

// ================= 詳細視窗（分頁） =================
let cur=null,tab='info',curNote=null,saveT=null,URLS={}
const dlg=$('dialog')
function snapOf(r){return {name:r.name,code:r.code,sym:r.sym,dt:r.dt,place:r.placeText,mode:r.mode,broker:r.broker,ind:r.ind,market:r.market,zh:r.x.zh||'',en:r.x.en||'',note:r.note}}
// 已不在行程清單的場次（已結束超過 7 天）：用筆記裡的快照組出一個簡化的場次
function pseudo(n){let s=n.snap||{},nums=String(s.dt||'').match(/\d+/g),[y,mo,d,h=0,mi=0]=(nums&&nums.length>=3?nums:[2000,1,1,0,0]).map(Number),start=Date.UTC(y,mo-1,d,h-8,mi)
return {pseudo:true,nk:n.k,name:s.name||n.k,code:s.code||n.k.split('|')[0],sym:s.sym||'',dt:s.dt||'',day:(s.dt||'').slice(5,10),time:(s.dt||'').slice(-5),wd:wdOf(y,mo,d),placeText:s.place||'',place:s.place||'',mode:s.mode||'',broker:s.broker||'',ind:s.ind||'',market:s.market||'',note:s.note||'',x:{zh:s.zh,en:s.en},start,endMs:start+HOUR,link:''}}
function openSession(r,t='info'){flushNote();cur=r;tab=t;curNote=noteOf(r)||{k:r.nk,status:'',view:'',todo:[]};dlg.classList.add('wide');showTab();if(!dlg.open)dlg.showModal()}
function tabsHTML(){let n=curNote,f=cur.x&&cur.x.zh,c=[...CONTACTS.values()].filter(x=>x.code===cur.code).length
const T=[['info','資訊'],['note','我的筆記'+(hasContent(n)?' <span class="dot"></span>':'')],['ai','AI 重點'+(f&&AI[f]?' <span class="dot"></span>':'')],['news','公司訊息'],['people','聯絡人'+(c?` (${c})`:'')]]
return T.map(([k,l])=>`<button data-tab="${k}" class="${tab===k?'on':''}" role="tab" aria-selected="${tab===k}">${l}</button>`).join('')}
function showTab(){revoke();$('#tabs').innerHTML=tabsHTML();let r=cur,d=$('#detail')
const head=`<small>${esc(r.market)} · ${esc(r.code)} · ${esc(r.ind)}${r.broker?' · 主辦：'+esc(r.broker):''}</small><h2 style="margin:10px 0 14px">${esc(r.name)}　<small>${esc(r.dt)}</small></h2>`
if(tab==='info')d.innerHTML=infoHTML(r)
else if(tab==='note')d.innerHTML=head+noteHTML(curNote)
else if(tab==='ai')d.innerHTML=head+aiHTML(r)
else if(tab==='news'){d.innerHTML=head+'<p class="muted">載入中…</p>';newsHTML(r).then(h=>{if(cur===r&&tab==='news')d.innerHTML=head+h})}
else if(tab==='people')d.innerHTML=head+peopleHTML(r)
d.scrollTop=0}
function infoHTML(r){if(r.pseudo)return `<small>${[r.market,r.code,r.ind,r.broker&&'主辦：'+r.broker].filter(Boolean).map(esc).join(' · ')}</small><h2 style="margin:12px 0">${esc(r.name)}</h2><p>${esc(r.dt)}　${esc(r.mode)}　<span class="ended">已結束</span></p><p class="muted">這場法說會已不在目前的行程資料中，以下是寫筆記時留下的紀錄。</p><small>會議地點／平台</small><p>${esc(r.placeText)}</p><small>法人說明會擇要訊息</small><p>${linkify(r.note)}</p>${r.x.zh?`<div class="res">${ext('中文簡報',nasURL(r.x.zh))}${r.x.en?ext('英文簡報',nasURL(r.x.en)):''}</div>`:''}`
let g='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:title(r),dates:utc(r.start)+'/'+utc(r.start+HOUR),location:r.placeText,details:desc(r)}),past=ended(r)
return `<small>${esc(r.market)} · ${esc(r.code)} · ${esc(r.ind)} · 主辦：${esc(r.broker)}${r.bY?'<span class="ysup">Yahoo 補充</span>':''}${r.abroad?' · 國外場次':''}</small><h2 style="margin:12px 0">${esc(r.name)}</h2>${r.yahoo?'<p class="warn">⚠ 本場次尚未見於公開資訊觀測站，資料取自 Yahoo 股市，請以公司公告為準。</p>':''}<p>${r.dt}${r.x.end?' 至 '+r.x.end:''}${r.x.timeText?'（'+esc(r.x.timeText)+'）':''}　${r.mode}${past?'　<span class="ended">已結束</span>':''}</p>${(c=>c.length?`<p class="warn">⚠ 與收藏的 ${esc(who(c))} 時間重疊</p>`:'')(r.start+HOUR<now()?[]:clashOf(r))}<small>會議地點／平台</small><p>${esc(r.placeText)}${r.link?`<br><a class="inline" target="_blank" rel="noopener noreferrer" href="${esc(r.link)}">報名／會議連結 ↗</a>`:''}</p><small>${r.yahoo?'會議說明（Yahoo）':'法人說明會擇要訊息'}</small><p>${linkify(r.note)}</p>${r.x.other?`<small>其他應敘明事項</small><p>${linkify(r.x.other)}</p>`:''}${res(r)}<div class="acts"><button id="one-ics">${icon('cal')}加入行事曆</button><a class="sub" target="_blank" rel="noopener" href="${esc(g)}">Google 日曆 ↗</a></div><a target="_blank" rel="noopener" href="https://tw.stock.yahoo.com/quote/${esc(r.sym)}">查看公司資訊 ↗</a><p class="srcnote"><small>資料來源：${r.yahoo?'Yahoo 股市法說會行事曆':'公開資訊觀測站 法人說明會一覽表'}${r.bY&&!r.yahoo?'；主辦單位觀測站未註明，取自 Yahoo 股市':''}</small></p>`}

// ---- 我的筆記 ----
const todoRow=(t,i)=>`<div class="todo${t.done?' done':''}" data-i="${i}"><input type="checkbox" data-t="done" ${t.done?'checked':''} aria-label="完成"><input data-t="t" value="${esc(t.t)}" placeholder="例：追蹤下季毛利率是否回到 30%"><input type="date" data-t="due" value="${esc(t.due||'')}" aria-label="追蹤日期"><button class="icon" data-del="${i}" aria-label="刪除">×</button></div>`
function noteHTML(n){if(dbErr)return `<p class="warn">無法使用本機資料庫（${esc(dbErr)}），暫時不能寫筆記。</p>`
const seg=(key,M)=>`<div class="seg" data-seg="${key}">${Object.entries(M).map(([k,v])=>`<button type="button" data-v="${k}" class="${n[key]===k?'on':''}" aria-pressed="${n[key]===k}">${v}</button>`).join('')}</div>`
const ta=(f,l,ph)=>`<label>${l}<textarea data-f="${f}" placeholder="${ph}">${esc(n[f]||'')}</textarea></label>`
return `<div class="fg" id="noteForm"><div><div class="cap">參加狀態</div>${seg('status',STAT)}</div>
<div class="two"><label>參加方式<select data-f="how"><option value="">—</option>${HOW.map(h=>`<option${n.how===h?' selected':''}>${h}</option>`).join('')}</select></label><label>同行人員<input data-f="with" value="${esc(n.with||'')}" placeholder="例：王經理、李研究員"></label></div>
${ta('ops','營運概況','營收、毛利率、產品組合、產能利用率…')}${ta('outlook','財測與展望','下一季／全年看法、資本支出、新產品時程…')}${ta('qa','問答重點','法人提問與公司回答')}${ta('risk','風險與疑慮','')}${ta('other','其他','')}
<div><div class="cap">我的看法</div>${seg('view',VIEW)}<textarea data-f="viewText" placeholder="一句話結論" style="min-height:60px;margin-top:8px">${esc(n.viewText||'')}</textarea></div>
<div><div class="cap">待辦追蹤</div><div id="todos">${(n.todo||[]).map(todoRow).join('')}</div><button type="button" class="small" id="addTodo">＋ 新增待辦</button></div>
<label>標籤<input data-f="tags" value="${esc(n.tags||'')}" placeholder="以空白或逗號分隔，例：AI伺服器 擴產"></label>
<p class="savedat" id="savedAt">${n.updated?'已儲存於 '+stamp(n.updated):'輸入後自動儲存在這個瀏覽器'}</p></div>`}
function touchNote(){let n=curNote;n._rev=(n._rev||0)+1;n.updated=now();if(!n.created)n.created=n.updated;n.snap=cur.pseudo?(n.snap||{}):snapOf(cur)
if(hasContent(n))NOTES.set(n.k,n);DIRTY.set(n.k,n);clearTimeout(saveT);saveT=setTimeout(flushNote,400);let s=$('#savedAt');if(s){s.className='savedat';s.textContent='儲存中…'}}
// DIRTY：尚未成功寫入資料庫的筆記；寫入失敗會留在這裡，下次切換、關閉或再輸入時重試，關閉分頁前會提醒
const DIRTY=new Map() // 筆記鍵 → 最新的待存筆記物件
// 寫入一律排隊依序進行；每次修改遞增修訂號 _rev，寫入完成時修訂號沒變才算存好（寫入期間又輸入的內容會再存一次）
let flushQ=Promise.resolve()
function flushNote(){clearTimeout(saveT);saveT=null;return flushQ=flushQ.then(doFlush,doFlush)}
async function doFlush(){if(!DIRTY.size)return
for(let n of [...DIRTY.values()]){let rev=n._rev,keep=hasContent(n)
let ok=await store('notes',n.k,keep?n:null),same=n._rev===rev&&DIRTY.get(n.k)===n
if(ok&&!keep&&NOTES.get(n.k)===n&&!hasContent(n))NOTES.delete(n.k)
if(ok&&same){DIRTY.delete(n.k);bcast('notes',n.k)}
if(ok&&!same&&!saveT)saveT=setTimeout(flushNote,400)
let s=$('#savedAt');if(s&&curNote===n){s.className='savedat'+(ok?'':' err');s.textContent=!ok?'⚠ 儲存失敗，內容仍在畫面上，請勿關閉並先備份':!same?'儲存中…':keep?'已儲存於 '+stamp(n.updated):'已清空'}}
counts();if(!$('#vList').hidden)render();else if(!$('#vNotes').hidden)renderNotes()}

// ---- AI 重點 ----
let AI={},AIERR=''
fetch('ai.json',{cache:'no-cache'}).then(r=>r.ok?r.json():Promise.reject(new Error('HTTP '+r.status))).then(j=>{AI=j;if(dlg.open&&cur)$('#tabs').innerHTML=tabsHTML()}).catch(e=>{AIERR=location.protocol==='file:'?'本機檔案無法讀取 AI 重點，請用網頁版開啟':'AI 重點載入失敗（'+e.message+'）'})
const AISEC=[['operations','營運概況'],['financials','財務重點'],['outlook','展望與指引'],['risks','風險與關注'],['questions','建議提問']]
function aiHTML(r){let f=r.x&&r.x.zh
if(!f)return `<p class="muted">這場法說會在觀測站沒有上傳中文簡報，所以沒有 AI 重點。</p>`
if(!/\.pdf$/i.test(f))return `<p class="muted">這場的簡報是 ${esc(f.split('.').pop().toUpperCase())} 檔，目前只有 PDF 簡報會自動產生 AI 重點。</p><p>${ext('開啟原始簡報',nasURL(f))}</p>`
let a=AI[f],pdf=ext('開啟原始簡報',nasURL(f))
if(!a){let fl=(AI._failed||{})[f];return `<p class="muted">${AIERR?esc(AIERR):fl?(fl.tmp?'這份簡報暫時下載不到（觀測站維護或限流），之後的更新會自動再試。':'這份簡報無法自動摘要（'+esc(fl.why)+'）'+(fl.n>=3?'，請直接開啟原始簡報。':'，下次更新會再試。')):(favCodes().includes(String(r.code).toUpperCase())?'簡報已上傳。這家公司在你的收藏中，若已加入 AI 關注清單，AI 重點會在下一次自動更新（每天 18:00 左右）後出現。':'為了控制費用，AI 重點只替關注清單裡的公司產生。收藏（★）這家公司的場次，再到右上角「資料更新」更新關注清單，下一次自動更新就會產生。')}</p><p>${pdf}</p>`}
let s=a.s||{}
return `<div class="ai"><p class="aiwarn">以下是 AI 依觀測站簡報產生的<b>草稿</b>，可能有遺漏或誤讀，數字請以${pdf}為準。</p>${s.headline?`<p class="hl">${esc(s.headline)}</p>`:''}${AISEC.map(([k,l])=>(s[k]||[]).length?`<h4>${l}</h4><ul>${s[k].map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'').join('')}
<div class="acts"><button id="aiToNote">帶入我的筆記</button></div><p class="muted" style="text-align:center">產生於 ${esc(a.at)}・${esc(a.model)}</p></div>`}
function aiToNote(){let f=cur.x.zh,s=(AI[f]||{}).s;if(!s)return
let n=curNote;if(n.aiUsed&&!confirm('已經帶入過 AI 重點，要再帶入一次嗎？（會附加在現有內容後面）'))return
const L=a=>(a||[]).map(x=>'・'+x).join('\n'),add=(k,t)=>{if(!t)return;n[k]=(n[k]||'').trim()?n[k].trimEnd()+'\n\n【AI 草稿】\n'+t:'【AI 草稿】\n'+t}
add('ops',[s.headline?'・'+s.headline:'',L(s.operations),L(s.financials)].filter(Boolean).join('\n'));add('outlook',L(s.outlook));add('risk',L(s.risks));add('qa',s.questions&&s.questions.length?'擬提問：\n'+L(s.questions):'')
n.aiUsed=true;tab='note';touchNote();showTab();toast('已帶入 AI 草稿，請核對後修改')}

// ---- 公司訊息（觀測站重大訊息＋自己補充）----
const NEWS=new Map()
function loadNews(code){if(!NEWS.has(code))NEWS.set(code,fetch('news/'+encodeURIComponent(code)+'.json',{cache:'no-cache'}).then(r=>r.status===404?{items:[]}:r.ok?r.json():Promise.reject(new Error('HTTP '+r.status))).catch(e=>{NEWS.delete(code);throw e}));return NEWS.get(code)}
const mkey=(c,it)=>c+'|'+it.d+'|'+it.t+'|'+it.s
let newsOnlyMarked=false
function mopsForm(c,it){const h=(k,v)=>`<input type="hidden" name="${k}" value="${esc(v)}">`
let f=it.seq?{encodeURIComponent:1,step:2,firstin:1,off:1,TYPEK:it.typek||'all',co_id:c,spoke_date:it.d.replace(/\//g,''),spoke_time:it.t.replace(/:/g,''),seq_no:it.seq}:{encodeURIComponent:1,step:1,firstin:1,off:1,keyword4:'',code1:'',TYPEK2:'',checkbtn:'',queryName:'co_id',inpuType:'co_id',TYPEK:'all',co_id:c,year:+it.d.slice(0,4)-1911,month:'',b_date:'',e_date:''}
return `<form method="post" action="${MOPSW}ajax_t05st01" target="_blank" rel="noopener">${Object.entries(f).map(([k,v])=>h(k,v)).join('')}<button>觀測站原文 ↗</button></form>`}
async function newsHTML(r){let c=r.code,mine=[...CLIPS.values()].filter(x=>x.code===c).sort((a,b)=>(b.date||'').localeCompare(a.date||''))
let part,items=[]
try{items=(await loadNews(c)).items||[];part=''}catch(e){part=`<p class="warn">${location.protocol==='file:'?'本機檔案無法讀取觀測站訊息，請用網頁版開啟。':'觀測站訊息載入失敗（'+esc(e.message)+'），請稍後重試。'}</p>`}
let list=items.filter(it=>!newsOnlyMarked||MARKS.has(mkey(c,it)))
part+=`<div class="newsbar"><b>觀測站重大訊息</b><span class="muted">近 60 天 ${items.length} 則${MARKS.size?'・★ 標記 '+items.filter(it=>MARKS.has(mkey(c,it))).length+' 則':''}</span><button class="small${newsOnlyMarked?' on':''}" id="onlyMk">只看★</button></div>`
part+=list.length?list.map(it=>{let k=mkey(c,it),on=MARKS.has(k);return `<details class="news"><summary><button class="mk${on?' on':''}" data-mk="${esc(k)}" aria-label="標記重要" aria-pressed="${on}">${on?'★':'☆'}</button><span class="d">${esc(it.d.slice(5))} ${esc(it.t.slice(0,5))}</span><span>${esc(it.s)}${it.law?`<span class="law">${esc(it.law)}</span>`:''}</span></summary>${it.b?`<div class="body">${esc(it.b)}</div>`:'<p class="src muted">（說明全文尚未下載，請按下方連結到觀測站查看）</p>'}<p class="src">${mopsForm(c,it)}</p></details>`}).join(''):`<p class="muted">${newsOnlyMarked?'沒有標記的訊息。':'近 60 天沒有重大訊息。'}</p>`
part+=`<div class="newsbar" style="margin-top:22px"><b>我的補充</b><span class="muted">新聞、研究報告、產業消息</span><button class="small" id="clipNew">＋ 新增</button></div><div id="clipForm"></div>`
part+=mine.length?mine.map(m=>`<div class="mine"><b>${esc(m.title)}</b> <span class="muted">${esc(m.date)}${m.src?'・'+esc(m.src):''}</span>${m.url?' '+ext('連結',m.url):''}${m.sum?`<p style="margin:4px 0">${esc(m.sum)}</p>`:''}<button class="linkbtn" data-clipedit="${esc(m.id)}">修改</button>　<button class="linkbtn" data-clipdel="${esc(m.id)}">刪除</button></div>`).join(''):'<p class="muted">還沒有補充資料。</p>'
return part}
function clipFormHTML(m){return `<div class="fg" style="background:#f7f9fb;padding:12px;border-radius:10px;margin-bottom:10px" data-clip="${esc(m.id||'')}"><div class="two"><label>日期<input type="date" data-c="date" value="${esc(m.date||ymd())}"></label><label>來源<input data-c="src" value="${esc(m.src||'')}" placeholder="例：經濟日報、某券商報告"></label></div><label>標題<input data-c="title" value="${esc(m.title||'')}"></label><label>連結<input type="url" data-c="url" value="${esc(m.url||'')}" placeholder="https://"></label><label>摘要<textarea data-c="sum">${esc(m.sum||'')}</textarea></label><div class="acts" style="margin-top:0"><button id="clipSave">儲存</button><button id="clipCancel">取消</button></div></div>`}
async function clipSave(){let box=$('[data-clip]'),g=k=>box.querySelector(`[data-c="${k}"]`).value.trim(),m={id:box.dataset.clip||uid(),code:cur.code,name:cur.name,date:g('date'),src:g('src'),title:g('title'),url:g('url'),sum:g('sum'),updated:now()}
if(!m.title){toast('請輸入標題');return}if(m.url&&!/^https?:\/\//i.test(m.url))m.url='https://'+m.url
let old=CLIPS.get(m.id);m.created=old&&old.created||m.updated;if(await store('clips',m.id,m)){CLIPS.set(m.id,m);bcast('clips',m.id);showTab()}}

// ---- 聯絡人與名片 ----
let editC=null
const cline=c=>[c.title,c.dept].filter(Boolean).join('・')
function cardHTML(c){let u=c.img?objURL(c.img):'';return `<button class="card" data-cid="${esc(c.id)}">${u?`<img src="${u}" alt="">`:'<span class="ph"></span>'}<span><b>${esc(c.name||'（未填姓名）')}</b><small>${esc(cline(c))}</small><small>${esc(c.company||'')}</small><small>${esc(c.mobile||c.phone||'')}${c.email?'<br>'+esc(c.email):''}</small></span></button>`}
// 聯絡人列表與對話框各有一組縮圖網址：開對話框不會撤銷背景列表的圖
let urlPool='dlg'
function objURL(b){let u=URL.createObjectURL(b);(URLS[urlPool]||=[]).push(u);return u}
function revoke(pool='dlg'){(URLS[pool]||[]).forEach(u=>URL.revokeObjectURL(u));URLS[pool]=[]}
function peopleHTML(r){if(dbErr)return `<p class="warn">無法使用本機資料庫（${esc(dbErr)}）。</p>`
if(editC)return contactEditHTML(editC)
let L=[...CONTACTS.values()].filter(c=>c.code===r.code).sort((a,b)=>(a.name||'').localeCompare(b.name||'','zh-Hant'))
return `<div class="newsbar"><b>${esc(r.name)} 聯絡人</b><span class="muted">財務長、發言人、IR 窗口…</span><button class="small" id="cAdd">＋ 新增名片</button></div>${L.length?`<div class="cards">${L.map(cardHTML).join('')}</div>`:'<p class="muted">還沒有聯絡人。可以拍名片或上傳名片照片，系統會在這台裝置上辨識文字，照片不會上傳。</p>'}`}
const CF=[['name','姓名'],['title','職稱'],['dept','部門'],['company','公司'],['phone','電話'],['mobile','手機'],['email','電子郵件'],['addr','地址']]
function contactEditHTML(c){let u=c.img?objURL(c.img):''
return `<div class="cedit"><div class="cimg">${u?`<img src="${u}" alt="名片照片">`:''}</div><div class="cimg"><label class="filebtn" style="height:40px;padding:0 14px">${c.img?'換一張照片':'拍照／選擇名片照片'}<input type="file" accept="image/*" id="cfile"></label><button id="cocr" ${c.img?'':'disabled'}>辨識文字</button><span id="ocrst">${c.img?'':'照片只存在這台裝置'}</span></div>
<div class="fg"><div class="two">${CF.map(([k,l])=>`<label>${l}<input data-k="${k}" value="${esc(c[k]||'')}"${k==='email'?' type="email"':''}${k==='company'?' list="coList"':''}></label>`).join('')}</div><datalist id="coList">${companies().map(x=>`<option value="${esc(x[1])}（${esc(x[0])}）">`).join('')}</datalist><label>備註<textarea data-k="note" placeholder="例：2026/12 法說會後交換名片，負責 AI 伺服器業務">${esc(c.note||'')}</textarea></label>${c.ocr?`<details><summary class="muted">辨識原文</summary><pre class="raw">${esc(c.ocr)}</pre></details>`:''}</div>
<div class="acts"><button id="cSave">儲存</button><button id="cCancel">取消</button>${CONTACTS.has(c.id)?'<button id="cDel">刪除</button>':''}</div></div>`}
function companies(){let m=new Map();rows.forEach(r=>m.set(r.code,r.name));NOTES.forEach(n=>n.snap&&n.snap.code&&m.set(n.snap.code,n.snap.name));return [...m]}
function readContactForm(){let c=editC;$$('.cedit [data-k]').forEach(i=>c[i.dataset.k]=i.value.trim());let m=(c.company||'').match(/^(.*)（(\w+)）$/);if(m){c.company=m[1];c.code=m[2]}else{let hit=companies().find(([k,n])=>n===c.company||k===c.company),was=CONTACTS.get(c.id)
c.code=hit?hit[0]:c.company&&((was&&was.company===c.company)||(cur&&cur.code===c.code&&c.company.includes(cur.name)))?c.code||'':''}return c}
async function downscale(file){let bmp;try{bmp=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{bmp=await new Promise((ok,no)=>{let i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('無法讀取這張圖片'));i.src=URL.createObjectURL(file)})}
let w=bmp.width,h=bmp.height,s=Math.min(1,1800/Math.max(w,h)),cv=document.createElement('canvas');cv.width=Math.round(w*s);cv.height=Math.round(h*s);cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height)
return new Promise(ok=>cv.toBlob(ok,'image/jpeg',.86))}
// 名片文字辨識：Tesseract.js 在這台裝置的瀏覽器內執行（第一次約需下載 20MB 的辨識元件與中文字形資料），照片不會上傳
// 版本與路徑固定（網站 CSP 只放行這幾個路徑）；主程式另以 SRI 雜湊驗證內容
const TESS_CDN='https://cdn.jsdelivr.net/npm/',TESS=TESS_CDN+'tesseract.js@7.0.0/dist/tesseract.min.js',TESS_SRI='sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM'
const TESS_OPT={workerPath:TESS_CDN+'tesseract.js@7.0.0/dist/worker.min.js',corePath:TESS_CDN+'tesseract.js-core@7.0.0'} // 語料沿用 Tesseract 預設（@tesseract.js-data/<語言>/4.0.0_best_int/）
let tessP=null
function loadTess(){return tessP||(tessP=new Promise((ok,no)=>{let s=document.createElement('script');s.src=TESS;s.integrity=TESS_SRI;s.crossOrigin='anonymous';s.onload=()=>window.Tesseract?ok(window.Tesseract):no(new Error('辨識元件載入不完整'));s.onerror=()=>{tessP=null;no(new Error('無法下載辨識元件，請確認網路連線'))};document.head.append(s)}))}
// 前處理：轉灰階並放大到寬 2400px；bin＝再以 Otsu 法二值化。實測灰階版英數（Email、電話）較準，
// 二值化版大字中文（姓名、職稱）較準，所以兩種各辨識一次，再逐欄挑較可信的結果
async function prepImg(blob,bin){let bmp=await createImageBitmap(blob),s=Math.min(3,Math.max(1,2400/bmp.width)),cv=document.createElement('canvas');cv.width=bmp.width*s|0;cv.height=bmp.height*s|0;let g=cv.getContext('2d');g.drawImage(bmp,0,0,cv.width,cv.height)
let im=g.getImageData(0,0,cv.width,cv.height),d=im.data,h=new Array(256).fill(0);for(let i=0;i<d.length;i+=4){let y=(d[i]*299+d[i+1]*587+d[i+2]*114)/1000|0;d[i]=d[i+1]=d[i+2]=y;h[y]++}
if(bin){let tot=d.length/4,sum=0,sB=0,wB=0,best=0,th=128;for(let i=0;i<256;i++)sum+=i*h[i];for(let t=0;t<256;t++){wB+=h[t];if(!wB)continue;let wF=tot-wB;if(!wF)break;sB+=t*h[t];let v=wB*wF*(sB/wB-(sum-sB)/wF)**2;if(v>best){best=v;th=t}}for(let i=0;i<d.length;i+=4){let v=d[i]>th?255:0;d[i]=d[i+1]=d[i+2]=v}}
g.putImageData(im,0,0);return new Promise(ok=>cv.toBlob(ok,'image/png'))}
async function ocrImage(blob,st){st('下載辨識元件（第一次約 20MB）…');let T=await loadTess(),pass='',w=await T.createWorker(['chi_tra','eng'],1,{...TESS_OPT,logger:m=>{if(m.status==='recognizing text')st('辨識中'+pass+' '+Math.round(m.progress*100)+'%');else if(/load|download|initial/i.test(m.status))st('準備中（'+m.status+'）…')}})
try{pass='（1/2）';let a=(await w.recognize(await prepImg(blob,false))).data.text||'';pass='（2/2）';let b=(await w.recognize(await prepImg(blob,true))).data.text||'';return {gray:a,bin:b}}finally{w.terminate()}}
const cjkScore=v=>(v.match(/[\u3400-\u9fff]/g)||[]).length-3*(v.match(/[A-Za-z]/g)||[]).length-3*(v.match(/[。，、|_~^*]/g)||[]).length
function mergeCard(a,b){let o={};for(let k of new Set([...Object.keys(a),...Object.keys(b)])){let x=a[k]||'',y=b[k]||''
o[k]=!x?y:!y?x:['email','phone','mobile'].includes(k)?x:cjkScore(y)>cjkScore(x)?y:x}return o}
const TITLE_RE=/董事長|總經理|副總|協理|經理|處長|主任|總監|財務長|會計長|發言人|特助|專員|副理|課長|部長|執行長|[\u3400-\u9fff]長(?:兼|$)/
function parseCard(t){let L=t.split(/\n+/).map(s=>s.replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff\d])|(?<=\d)\s+(?=[\u3400-\u9fff])/g,'').replace(/\s{2,}/g,' ').trim()).filter(Boolean),o={}
const pick=re=>{let i=L.findIndex(l=>re.test(l));return i<0?'':L[i]}
let em=t.replace(/\s+@\s+/g,'@').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);if(em)o.email=em[0]
let mob=t.match(/(?:\+?886[\s-]?)?0?9\d{2}[\s-]?\d{3}[\s-]?\d{3}/);if(mob)o.mobile=mob[0].replace(/\s+/g,' ').trim()
for(let l of L){if(/傳真|fax|\bF[:：.]/i.test(l))continue;let m=l.match(/(?:\+?886[\s-]?\(?0?\d{1,2}\)?|\(0\d{1,2}\)|0\d{1,2})[\s-]?\d{3,4}[\s-]?\d{3,4}(?:\s*(?:#|ext\.?|分機|轉)\s*\d+)?/i);if(m&&(!o.mobile||!m[0].replace(/\D/g,'').endsWith(o.mobile.replace(/\D/g,'').slice(-9)))){o.phone=m[0].trim();break}}
o.addr=pick(/[市縣].*[路街道段巷].*號|樓.*號/).replace(/^(?:地址|Add(?:ress)?)[:：.\s]*/i,'')
o.company=pick(/股份有限公司|有限公司|集團|Corp|Inc|Co\.,?\s*Ltd|Limited/i)
let tl=L.find(l=>l!==o.company&&l!==o.addr&&(TITLE_RE.test(l)||/\b(?:CFO|CEO|IR|Director|Manager|VP|President)\b/i.test(l)))||''
// 姓名與職稱常印在同一行（例：王大明 財務長）：行首 2～3 個中文字當姓名
let nt=tl.match(/^([\u3400-\u9fff]{2,3}?)\s*((?:[\u3400-\u9fff]{1,4})?(?:董事長|總經理|副總|協理|經理|處長|主任|總監|財務長|會計長|發言人|特助|專員|副理|課長|部長|執行長|[\u3400-\u9fff]長).*)$/)
if(nt&&tl.replace(/\s/g,'').length>=5&&!/[部處室]|中心|關係|公司/.test(tl.slice(0,(nt[1].length===2&&/^[\u3400-\u9fff]{3}/.test(tl)?3:nt[1].length)+4))){o.name=nt[1].length===2&&/^[\u3400-\u9fff]{3}/.test(tl)?tl.slice(0,3):nt[1];o.title=tl.slice(o.name.length).trim()}else o.title=tl
o.dept=pick(/[部處室]$|中心$|投資人關係|財務部|會計|Investor Relations/i);if(o.dept===o.title)o.dept=''
if(!o.name){let nm=L.find(l=>/^[\u3400-\u9fff]{2,4}$/.test(l)&&l!==o.dept&&!/公司|部|處|室|經理|董事|總/.test(l));if(nm)o.name=nm}
return o}

// ================= 筆記本總覽 =================
const noteList=()=>[...NOTES.values()].filter(hasContent).sort((a,b)=>((b.snap||{}).dt||'').localeCompare((a.snap||{}).dt||'')||b.updated-a.updated)
function filteredNotes(){let q=$('#nbQ').value.trim().toLowerCase(),st=$('#nbStat').value
return noteList().filter(n=>{let s=n.snap||{};if(st==='todo'?!(n.todo||[]).some(t=>!t.done&&t.t.trim()):st&&n.status!==st)return false
return !q||[s.name,s.code,s.ind,s.broker,...FIELDS.map(f=>n[f]),...(n.todo||[]).map(t=>t.t)].join(' ').toLowerCase().includes(q)})}
function renderNotes(){let L=filteredNotes(),td=[]
$('#nbCount').textContent=L.length+' 篇'
noteList().forEach(n=>(n.todo||[]).forEach((t,i)=>{if(!t.done&&t.t.trim())td.push([n,t,i])}))
td.sort((a,b)=>(a[1].due||'9999').localeCompare(b[1].due||'9999'))
let tb=$('#todoBox');tb.hidden=!td.length;let today=ymd()
tb.innerHTML=`<h3>待追蹤事項（${td.length}）</h3>`+td.slice(0,12).map(([n,t,i])=>`<div class="tdl"><input type="checkbox" data-done="${esc(n.k)}" data-i="${i}" aria-label="完成"><span class="${t.due&&t.due<today?'over':''}">${t.due?esc(t.due.slice(5).replace('-','/')):'未定'}</span><span>${esc(t.t)}　<a data-open="${esc(n.k)}">${esc((n.snap||{}).name||'')}</a></span></div>`).join('')+(td.length>12?`<p class="muted">另有 ${td.length-12} 項</p>`:'')
$('#nbList').innerHTML=L.length?L.map(n=>{let s=n.snap||{},snip=[n.viewText,n.ops,n.qa,n.outlook].find(x=>(x||'').trim())||'',open=(n.todo||[]).filter(t=>!t.done&&t.t.trim()).length
return `<div class="nbi" data-open="${esc(n.k)}"><time>${esc((s.dt||'').slice(0,10))}<small>${esc((s.dt||'').slice(11))} ${esc(s.mode||'')}</small></time><div><span class="t">${esc(s.name||n.k)}</span> <span class="muted">${esc(s.code||'')} · ${esc(s.ind||'')}</span><div>${STAT[n.status]?`<span class="tag2 nb ${n.status}" style="display:inline-block">${STAT[n.status]}</span>`:''}${VIEW[n.view]?`<span class="tag2 v-${n.view}">${VIEW[n.view]}</span>`:''}${(n.tags||'').split(/[\s,，、]+/).filter(Boolean).map(t=>`<span class="tag2">#${esc(t)}</span>`).join('')}</div>${snip?`<div class="snip">${esc(snip.replace(/【AI 草稿】\n?/g,''))}</div>`:''}</div><div class="r">${open?`待辦 ${open} 項<br>`:''}更新 ${esc(stamp(n.updated).slice(5))}</div></div>`}).join(''):`<p class="muted" style="padding:30px 0;text-align:center">${NOTES.size?'沒有符合條件的筆記。':'還沒有筆記。在法說會行程點任一場次，切到「我的筆記」即可開始記錄。'}</p>`}
function noteDocHTML(L){const sec=(l,v)=>v&&v.trim()?`<h3>${l}</h3><p>${esc(v).replace(/\n/g,'<br>')}</p>`:''
return `<html><head><meta charset="utf-8"><title>法說會筆記</title><style>body{font-family:"PingFang TC","Microsoft JhengHei",sans-serif;font-size:11pt;line-height:1.6}h1{font-size:18pt}h2{font-size:14pt;border-bottom:1px solid #999;padding-bottom:4px;margin-top:24pt}h3{font-size:11pt;margin:10pt 0 2pt;color:#0d5c55}p{margin:0}.m{color:#555;font-size:10pt}</style></head><body><h1>法說會筆記</h1><p class="m">匯出於 ${stamp(now())}・共 ${L.length} 篇</p>`+L.map(n=>{let s=n.snap||{};return `<h2>${esc(s.name||'')}（${esc(s.code||'')}）${esc(s.dt||'')}</h2><p class="m">${esc([s.market,s.ind,s.mode,s.broker&&'主辦：'+s.broker,n.status&&STAT[n.status],n.how,n.with&&'同行：'+n.with].filter(Boolean).join('・'))}</p>${sec('營運概況',n.ops)}${sec('財測與展望',n.outlook)}${sec('問答重點',n.qa)}${sec('風險與疑慮',n.risk)}${sec('其他',n.other)}${n.view||n.viewText?sec('我的看法',(n.view?VIEW[n.view]+'：':'')+(n.viewText||'')):''}${(n.todo||[]).filter(t=>t.t.trim()).length?'<h3>待辦追蹤</h3><p>'+n.todo.filter(t=>t.t.trim()).map(t=>(t.done?'☑ ':'☐ ')+esc(t.t)+(t.due?'（'+esc(t.due)+'）':'')).join('<br>')+'</p>':''}${n.tags?sec('標籤',n.tags):''}`}).join('')+'</body></html>'}

// ================= 聯絡人總覽 =================
function renderContacts(){revoke('list');urlPool='list';try{renderContacts0()}finally{urlPool='dlg'}}
function renderContacts0(){let q=$('#ctQ').value.trim().toLowerCase(),L=[...CONTACTS.values()].filter(c=>!q||CF.map(([k])=>c[k]).concat(c.code,c.note).join(' ').toLowerCase().includes(q)).sort((a,b)=>(a.company||'').localeCompare(b.company||'','zh-Hant')||(a.name||'').localeCompare(b.name||'','zh-Hant'))
$('#ctCount').textContent=L.length+' 位'
$('#ctList').innerHTML=dbErr?`<p class="warn">無法使用本機資料庫（${esc(dbErr)}）。</p>`:L.length?`<div class="cards">${L.map(cardHTML).join('')}</div>`:`<p class="muted" style="padding:30px 0;text-align:center">${CONTACTS.size?'沒有符合條件的聯絡人。':'還沒有聯絡人。按「新增名片」拍照或上傳名片，文字會在這台裝置上辨識。'}</p>`}
function openContact(c){flushNote();cur=null;editC=c;dlg.classList.add('wide');$('#tabs').innerHTML='';revoke();$('#detail').innerHTML='<h2 style="margin:0 0 14px">聯絡人</h2>'+contactEditHTML(c);if(!dlg.open)dlg.showModal()}
const vcfEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n').replace(/\r/g,'')

// ================= 備份與還原 =================
const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return btoa(s)},unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const blobToData=b=>new Promise((ok,no)=>{let f=new FileReader();f.onload=()=>ok(f.result);f.onerror=()=>no(f.error);f.readAsDataURL(b)})
const dataToBlob=u=>{let [h,d]=u.split(',');return new Blob([unb64(d)],{type:(h.match(/data:([^;]+)/)||[])[1]||'image/jpeg'})}
async function deriveKey(pw,salt,iter){let base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function exportBackup(pw){let contacts=[];for(let c of CONTACTS.values())contacts.push({...c,img:c.img?await blobToData(c.img):null})
let payload={notes:[...NOTES.values()],contacts,clips:[...CLIPS.values()],marks:[...MARKS],fav:[...saved]},out={app:'IR Desk',kind:'notes-backup',v:1,at:new Date().toISOString(),counts:{notes:NOTES.size,contacts:CONTACTS.size,clips:CLIPS.size,fav:saved.size}}
if(pw){let salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),iter=310000,key=await deriveKey(pw,salt,iter),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(payload))));Object.assign(out,{enc:{alg:'AES-GCM',kdf:'PBKDF2-SHA256',iter,salt:b64(salt),iv:b64(iv)},data:b64(ct)})}
else Object.assign(out,payload)
save(new Blob([JSON.stringify(out)],{type:'application/json'}),'','IR-Desk筆記備份_'+ymd().replace(/-/g,'')+(pw?'_加密':'')+'.json');await setKV('lastBackup',now());backupWarn()}
async function importBackup(obj,pw){let p=obj
if(obj.enc){let key=await deriveKey(pw,unb64(obj.enc.salt),obj.enc.iter);try{p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(obj.enc.iv)},key,unb64(obj.data))))}catch{throw new Error('密碼錯誤或檔案已損壞')}}
if(!p||typeof p!=='object')throw new Error('備份檔內容不正確')
const str=v=>typeof v==='string'?v:v==null?'':String(v),num=v=>okTS(v)?+v:0,arr=v=>Array.isArray(v)?v:[]
const cleanNote=n=>({...n,k:str(n.k),status:STAT[n.status]?n.status:'',view:VIEW[n.view]?n.view:'',todo:arr(n.todo).filter(t=>t&&typeof t==='object').map(t=>({t:str(t.t),due:/^\d{4}-\d{2}-\d{2}$/.test(t.due)?t.due:'',done:!!t.done})),...Object.fromEntries(FIELDS.map(f=>[f,str(n[f])])),snap:n.snap&&typeof n.snap==='object'?Object.fromEntries(Object.entries(n.snap).map(([a,b])=>[a,str(b)])):{},updated:num(n.updated),created:num(n.created)})
let W={notes:[],contacts:[],clips:[]},add={n:0,c:0,k:0,skip:0},newer=(o,x)=>!o||(x.updated||0)>(o.updated||0)
for(let n of arr(p.notes)){if(!n||!n.k)continue;W.notes.push(cleanNote(n))}
for(let c of arr(p.contacts)){if(!c||!c.id)continue;let v={...Object.fromEntries(['id','code',...CF.map(x=>x[0]),'note','ocr'].map(k=>[k,str(c[k])])),updated:num(c.updated),created:num(c.created),img:null}
if(c.img){if(typeof c.img!=='string'||!/^data:image\/(?:jpe?g|png|webp|gif);base64,/i.test(c.img))throw new Error('備份檔中的名片照片格式不正確');v.img=dataToBlob(c.img)}
W.contacts.push(v)}
for(let m of arr(p.clips)){if(!m||!m.id)continue;let v={...Object.fromEntries(['id','code','name','date','src','title','url','sum'].map(k=>[k,str(m[k])])),updated:num(m.updated),created:num(m.created)};if(v.url&&!okURL(v.url))v.url=''
W.clips.push(v)}
let inMarks=arr(p.marks).map(str),done={notes:[],contacts:[],clips:[]},marks
// 單一交易：逐筆讀出資料庫現有版本、較新才寫入（另一分頁剛存的新版不會被舊備份蓋掉）；
// 全部成功才算，中途失敗（例如空間不足）整批不寫，記憶體也不變
let d=await idb();await new Promise((ok,no)=>{let t=d.transaction(['notes','contacts','clips','kv'],'readwrite')
for(let [st,key] of [['notes','k'],['contacts','id'],['clips','id']]){let os=t.objectStore(st);for(let v of W[st]){let g=os.get(v[key]);g.onsuccess=()=>{if(newer(g.result,v)){os.put(v,v[key]);done[st].push(v)}else add.skip++}}}
let kv=t.objectStore('kv'),g=kv.get('marks');g.onsuccess=()=>{marks=new Set([...((g.result&&g.result.v)||[]),...MARKS,...inMarks]);kv.put({k:'marks',v:[...marks]},'marks')}
t.oncomplete=ok;t.onerror=()=>no(t.error||new Error('寫入失敗'));t.onabort=()=>no(t.error||new Error('寫入中止（可能是儲存空間不足），資料未變更'))})
done.notes.forEach(n=>NOTES.set(n.k,n));done.contacts.forEach(c=>CONTACTS.set(c.id,c));done.clips.forEach(m=>CLIPS.set(m.id,m));MARKS=marks;KV.marks=[...marks];add.n=done.notes.length;add.c=done.contacts.length;add.k=done.clips.length
let nf=saved.size;for(let k of arr(p.fav))saved.add(str(k));add.f=saved.size-nf;try{localStorage.irDesk=JSON.stringify([...saved])}catch{add.favErr=true}
bcast('all','*') // 其他分頁整批重新讀取一次，不逐筆通知
return add}
async function backupHTML(){let est='';try{let e=await navigator.storage.estimate(),p=navigator.storage.persisted?await navigator.storage.persisted():false;est=`已使用約 ${(e.usage/1048576).toFixed(1)} MB${p?'・已設為持久保存':'・瀏覽器可能在空間不足時清除'}`}catch{}
return `<div class="backup"><h2 style="margin:0 0 6px">備份與還原</h2><p class="muted" style="white-space:normal">筆記 ${[...NOTES.values()].filter(hasContent).length} 篇、聯絡人 ${CONTACTS.size} 位、補充資料 ${CLIPS.size} 則、收藏 ${saved.size} 場，只存在這個瀏覽器${est?'（'+est+'）':''}。上次備份：${KV.lastBackup?stamp(KV.lastBackup):'從未備份'}。</p>
<div class="box"><h3>匯出備份檔</h3><p class="muted" style="white-space:normal">備份檔含筆記、收藏、名片照片與聯絡資料。建議設密碼（AES-256 加密），密碼遺失將無法還原。</p><input type="password" id="bkPw" placeholder="密碼（可留空，不加密）" autocomplete="new-password"><input type="password" id="bkPw2" placeholder="再輸入一次密碼" autocomplete="new-password"><div class="acts"><button id="bkExport">${icon('download')}匯出備份</button></div></div>
<div class="box"><h3>從備份檔還原</h3><p class="muted" style="white-space:normal">會與目前資料合併：同一篇筆記或聯絡人以較新的版本為準，不會刪除現有資料。</p><label class="filebtn" style="height:42px;width:100%">選擇備份檔<input type="file" accept=".json,application/json" id="bkFile"></label><div id="bkImp"></div></div>
<p class="muted" style="white-space:normal">提醒：這個網站與 roy5168.github.io 底下其他網頁共用同一個瀏覽器儲存區；清除瀏覽紀錄與網站資料會一併刪除筆記。Safari 若超過 7 天未開啟本站，也可能清除資料，請定期備份。</p></div>`}
async function openBackup(){flushNote();cur=null;editC=null;dlg.classList.add('wide');$('#tabs').innerHTML='';$('#detail').innerHTML=await backupHTML();if(!dlg.open)dlg.showModal()}
let pendingImport=null

// ================= 事件 =================
$('#ics').onclick=()=>{if(shown.length>20&&!confirm(`將把 ${shown.length} 場全部加入行事曆。\n建議先用日期、產業或「已收藏」縮小範圍。\n\n確定要匯出嗎？`))return;save(ics(shown),'text/calendar;charset=utf-8',fname('ics'))}
$('#list').onclick=e=>{if(e.target.closest('#resetAll'))return reset();let gh=e.target.closest('.grp');if(gh){let k=gh.dataset.g;folded.has(k)?folded.delete(k):folded.add(k);keepView();render();return}
let el=e.target.closest('.entry');if(!el)return;let r=shown[el.dataset.i];if(e.target.closest('.star')){let add=!saved.has(r.id);add?saved.add(r.id):saved.delete(r.id);try{localStorage.irDesk=JSON.stringify([...saved])}catch{}bcast('kv','fav');render()
if(add&&Date.now()<=r.start+HOUR){let c=clashOf(r);if(c.length)toast(`已收藏「${r.name}」，但與 ${who(c)} 時間重疊`)}return}
editC=null;openSession(r,'info')}
$('#tabs').onclick=e=>{let b=e.target.closest('[data-tab]');if(!b||!cur)return;flushNote();editC=null;tab=b.dataset.tab;showTab()}
$('#detail').addEventListener('input',e=>{let t=e.target
if(t.dataset.f&&curNote){curNote[t.dataset.f]=t.value;touchNote();return}
let td=t.closest('.todo');if(td&&curNote){let i=+td.dataset.i,it=curNote.todo[i];if(!it)return;if(t.dataset.t==='done'){it.done=t.checked;td.classList.toggle('done',t.checked)}else it[t.dataset.t]=t.value;touchNote()}})
$('#detail').addEventListener('change',async e=>{let t=e.target
if(t.dataset.f&&curNote&&t.tagName==='SELECT'){curNote[t.dataset.f]=t.value;touchNote()}
if(t.id==='cfile'&&t.files[0]){readContactForm();let target=editC,job=++ocrJob,st=$('#ocrst'),b=$('#cocr');st.textContent='處理照片中…';BUSY.add(target);if(b)b.disabled=true;let img=null
try{img=await downscale(t.files[0])}catch(err){if(stillOn(target,job))$('#ocrst').textContent='⚠ '+err.message}finally{BUSY.delete(target);let b2=$('#cocr');if(b2&&stillOn(target,job))b2.disabled=false}
if(img&&stillOn(target,job)){readContactForm();target.img=img;redrawContact();runOCR(true)}}
if(t.id==='bkFile'&&t.files[0]){let box=$('#bkImp');try{let o=JSON.parse(await t.files[0].text());if(o.app!=='IR Desk'||o.kind!=='notes-backup')throw new Error('這不是 IR Desk 的筆記備份檔');pendingImport=o
const cnt=k=>{let v=(o.counts||{})[k];return Number.isFinite(+v)&&v!==''&&v!=null?String(Math.max(0,Math.floor(+v))):'?'}
box.innerHTML=`<p class="muted" style="white-space:normal">備份時間：${esc(stamp(Date.parse(o.at)))}・筆記 ${cnt('notes')}、聯絡人 ${cnt('contacts')}、補充 ${cnt('clips')}${cnt('fav')!=='?'?'、收藏 '+cnt('fav'):''}${o.enc?'・已加密':''}</p>${o.enc?'<input type="password" id="bkPwIn" placeholder="備份檔密碼" autocomplete="current-password">':''}<div class="acts"><button id="bkDoImp">還原並合併</button></div>`}catch(err){box.innerHTML=`<p class="warn">${esc(err.message||'檔案無法讀取')}</p>`}}})
// 縮圖與辨識都是非同步：開始時記下對象與工作序號，完成時對象已換（關閉、改開別人、又換照片）就不套用
let ocrJob=0
const BUSY=new WeakSet() // 正在縮小照片的聯絡人：這段期間不可儲存，免得存成舊照片
const stillOn=(target,job)=>editC===target&&ocrJob===job&&dlg.open&&!!$('.cedit')
function redrawContact(){let d=$('#detail'),keep=cur?'':d.querySelector('h2')?.outerHTML||'';revoke();if(cur&&tab==='people')showTab();else d.innerHTML=keep+contactEditHTML(editC)}
async function runOCR(auto){let target=editC;if(!target||!target.img||BUSY.has(target))return;let job=++ocrJob,b=$('#cocr');b&&(b.disabled=true)
const st=m=>{if(stillOn(target,job)&&$('#ocrst'))$('#ocrst').textContent=m}
try{let r=await ocrImage(target.img,st);if(!stillOn(target,job))return
readContactForm();target.ocr=r.gray.trim()+'\n\n——（二值化）——\n'+r.bin.trim();let o=mergeCard(parseCard(r.gray),parseCard(r.bin)),filled=0
for(let [k,v] of Object.entries(o))if(v&&!(target[k]||'').trim()){target[k]=v;filled++}
if(!target.company&&cur){target.company=cur.name;target.code=cur.code}
redrawContact();st(`辨識完成，自動填入 ${filled} 欄，請逐欄核對`)}
catch(err){st('⚠ '+(err.message||err)+(auto?'；可手動輸入':''))}finally{let b2=$('#cocr');if(b2&&stillOn(target,job))b2.disabled=false}}
$('#detail').addEventListener('click',async e=>{let t=e.target,b
if(t.closest('#one-ics'))return save(ics([cur]),'text/calendar;charset=utf-8',cur.name+'_法說會.ics')
if(b=t.closest('[data-seg] button')){let key=b.parentNode.dataset.seg;curNote[key]=curNote[key]===b.dataset.v?'':b.dataset.v;b.parentNode.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',curNote[key]===x.dataset.v);x.setAttribute('aria-pressed',curNote[key]===x.dataset.v)})
if(key==='status'&&curNote.status==='att'&&!curNote.how&&cur.mode){curNote.how=cur.mode==='線上'?'線上':'實體';let s=$('[data-f="how"]');if(s)s.value=curNote.how}touchNote();return}
if(t.closest('#addTodo')){(curNote.todo=curNote.todo||[]).push({t:'',due:'',done:false});$('#todos').insertAdjacentHTML('beforeend',todoRow(curNote.todo.at(-1),curNote.todo.length-1));$('#todos .todo:last-child input[data-t=t]').focus();return}
if(b=t.closest('[data-del]')){curNote.todo.splice(+b.dataset.del,1);$('#todos').innerHTML=curNote.todo.map(todoRow).join('');touchNote();return}
if(t.closest('#aiToNote'))return aiToNote()
if(b=t.closest('[data-mk]')){e.preventDefault();let k=b.dataset.mk;MARKS.has(k)?MARKS.delete(k):MARKS.add(k);b.classList.toggle('on',MARKS.has(k));b.textContent=MARKS.has(k)?'★':'☆';b.setAttribute('aria-pressed',MARKS.has(k));setKV('marks',[...MARKS]);return}
if(t.closest('#onlyMk')){newsOnlyMarked=!newsOnlyMarked;return showTab()}
if(t.closest('#clipNew')){$('#clipForm').innerHTML=clipFormHTML({});return}
if(b=t.closest('[data-clipedit]')){$('#clipForm').innerHTML=clipFormHTML(CLIPS.get(b.dataset.clipedit));$('#clipForm').scrollIntoView({block:'nearest'});return}
if(b=t.closest('[data-clipdel]')){let id=b.dataset.clipdel;if(!confirm('刪除這則補充資料？'))return;if(await store('clips',id,null)){CLIPS.delete(id);bcast('clips',id)}return showTab()}
if(t.closest('#clipSave'))return clipSave()
if(t.closest('#clipCancel')){$('#clipForm').innerHTML='';return}
if(t.closest('#cAdd')){editC={id:uid(),code:cur.code,company:cur.name};return showTab()}
if(b=t.closest('[data-cid]')){editC={...CONTACTS.get(b.dataset.cid)};return cur?showTab():openContact(editC)}
if(t.closest('#cocr'))return runOCR(false)
if(t.closest('#cCancel')){editC=null;return cur?showTab():(dlg.close())}
if(t.closest('#cSave')){if(BUSY.has(editC)){toast('照片還在處理中，請稍候再儲存');return}let c=readContactForm();if(!c.name&&!c.company&&!c.img){toast('請至少填寫姓名或公司');return}c.updated=now();c.created=c.created||c.updated;if(await store('contacts',c.id,c)){CONTACTS.set(c.id,c);bcast('contacts',c.id);toast('已儲存聯絡人');editC=null;counts();if(cur)showTab();else{dlg.close();renderContacts()}}return}
if(t.closest('#cDel')){if(!confirm('刪除這位聯絡人與名片照片？此動作無法復原（除非有備份）。'))return;let id=editC.id;if(!await store('contacts',id,null))return;CONTACTS.delete(id);bcast('contacts',id);editC=null;counts();if(cur)showTab();else{dlg.close();renderContacts()}return}
if(t.closest('#bkExport')){let p1=$('#bkPw').value,p2=$('#bkPw2').value;if(p1!==p2){toast('兩次輸入的密碼不同');return}if(p1&&p1.length<6){toast('密碼至少 6 個字元');return}try{await exportBackup(p1);toast('已匯出備份檔，請存到安全的地方');$('#detail').innerHTML=await backupHTML()}catch(err){toast('⚠ 匯出失敗：'+err.message)}return}
if(t.closest('#bkDoImp')){try{let r=await importBackup(pendingImport,($('#bkPwIn')||{}).value||'');pendingImport=null;counts();render();toast(`已還原：筆記 ${r.n}、聯絡人 ${r.c}、補充 ${r.k}${r.f?'、收藏 '+r.f:''}${r.skip?`；${r.skip} 筆本機較新、保留不動`:''}${r.favErr?'；⚠ 收藏無法寫入這個瀏覽器（儲存空間受限），重新整理後會消失':''}`);$('#detail').innerHTML=await backupHTML()}catch(err){toast('⚠ '+(err.message||err))}return}})
$('#close').onclick=()=>dlg.close()
dlg.addEventListener('close',()=>{if(dlg.open)return;flushNote(); // close 事件是非同步送出：關閉後立刻又開啟時不可清掉新內容
revoke();editC=null;cur=null;dlg.classList.remove('wide');$('#tabs').innerHTML='';if(!$('#vContacts').hidden)renderContacts();if(!$('#vNotes').hidden)renderNotes()})
dlg.onclick=e=>{let b=e.currentTarget.getBoundingClientRect();if(e.target===e.currentTarget&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))e.currentTarget.close()}
$('#fav').onclick=()=>{only=!only;render()}
$('#past').onclick=()=>{showPast=!showPast;render()}
// AI 重點只替關注清單產生：清單取自目前行程中已收藏（★）的場次，以 gh 指令寫入 GitHub Actions 變數 AI_WATCH（不公開）
const favCodes=()=>[...new Set(rows.filter(r=>saved.has(r.id)).map(r=>String(r.code).toUpperCase()).filter(c=>/^[0-9A-Z]{4,6}$/.test(c)))].sort()
function watchHTML(){let cs=favCodes(),nm=new Map(rows.map(r=>[String(r.code).toUpperCase(),r.name]))
return `<h3 style="margin:18px 0 6px">AI 重點關注清單</h3>`+(cs.length?`<p>為了控制費用，AI 重點只替關注清單裡的公司產生。依你目前收藏（★）的場次，清單是 <b>${cs.length}</b> 家：${esc(cs.map(c=>nm.get(c)+'（'+c+'）').join('、'))}</p><pre id="watchCmd" style="white-space:pre-wrap;word-break:break-all;background:#eef3f7;padding:8px 10px;border-radius:6px;font-size:13px">gh variable set AI_WATCH -R Roy5168/ir-desk -b "${esc(cs.join(' '))}"</pre><div class="acts"><button id="cpWatch">複製指令</button></div><p class="muted" style="white-space:normal">把指令貼到 Mac 的「終端機」執行，下一次自動更新就會改用這份清單。收藏有增減時，回到這裡再複製一次。清單存在 GitHub 的設定裡，網站訪客看不到；不過已產生的 AI 重點會顯示在網站上。</p>`:`<p class="muted" style="white-space:normal">你還沒有收藏任何場次。AI 重點只替關注清單裡的公司產生：先在行程列表按 ★ 收藏想追蹤的公司，再回到這裡取得設定指令。</p>`)}
$('#upd').onclick=()=>{flushNote();cur=null;dlg.classList.remove('wide');$('#tabs').innerHTML='';$('#detail').innerHTML=`<small>資料更新於 ${fetchedText}</small><h2 style="margin:12px 0">資料更新</h2><p>行程、公司重大訊息與簡報 AI 重點<b>每天 18:00 左右自動更新</b>，重新整理網頁即可看到最新資料。</p><ul class="steps"><li>行程：公開資訊觀測站「法人說明會一覽表」為主（上市、上櫃、興櫃，今天起 6 個月，並保留近 7 天已結束場次）；觀測站尚未申報的場次與未註明的主辦單位，才以 Yahoo 股市補充並標示。</li><li>公司訊息：觀測站重大訊息，近 60 天。</li><li>AI 重點：觀測站上傳的中文 PDF 簡報，由 Claude Sonnet 5.5 產生草稿；只限下方關注清單裡的公司。</li></ul>${watchHTML()}<p class="muted">需要立即更新時，可在 Mac 上雙擊 <code>IR-Desk更新資料.command</code>，約 3～5 分鐘後重新整理本頁。收藏、筆記與名片不受更新影響。</p>`;let cp=$('#cpWatch');if(cp)cp.onclick=async()=>{let t=$('#watchCmd').textContent;try{await navigator.clipboard.writeText(t);toast('已複製，請到「終端機」貼上並按 Enter')}catch{let r=document.createRange();r.selectNodeContents($('#watchCmd'));getSelection().removeAllRanges();getSelection().addRange(r);toast('請按 ⌘C 複製選取的指令')}};if(!dlg.open)dlg.showModal()}
$('#clash').onclick=e=>{let b=e.target.closest('[data-c]');if(!b)return;day=clashGroups[b.dataset.c].rs[0].day;only=true;render();$('#clash').scrollIntoView({block:'start',behavior:'smooth'})}
$('#grp').onclick=()=>{grouped=!grouped;keepView();render()}
$$('#vList input,#vList select').forEach(x=>x.oninput=x.onchange=render)
$('#export').onclick=()=>save(csv([['日期時間','公司','代號','市場','產業','主辦單位','主辦單位來源','形式','地點','說明','資料來源','中文簡報','英文簡報','我的參加狀態'],...shown.map(r=>{let n=noteOf(r);return [r.dt,r.name,r.code,r.market,r.ind,r.broker,r.bY?'Yahoo 補充':r.broker==='未註明'?'':'觀測站',r.mode,r.place,r.note,r.yahoo?'Yahoo（觀測站未申報）':'公開資訊觀測站',r.x.zh?nasURL(r.x.zh):'',r.x.en?nasURL(r.x.en):'',n&&STAT[n.status]||'']})]),'text/csv;charset=utf-8',fname('csv'))
$('#views').onclick=e=>{let b=e.target.closest('[data-v]');if(b)showView(b.dataset.v);if(e.target.closest('#bk'))openBackup()}
function showView(v){$$('#views [data-v]').forEach(b=>{b.classList.toggle('on',b.dataset.v===v);b.setAttribute('aria-selected',b.dataset.v===v)});$('#vList').hidden=v!=='list';$('#vNotes').hidden=v!=='notes';$('#vContacts').hidden=v!=='contacts'
if(v==='notes')renderNotes();else if(v==='contacts')renderContacts();else render();try{sessionStorage.irdeskView=v}catch{}}
$('#bkwarn').onclick=e=>{if(e.target.closest('#bkNow'))openBackup();if(e.target.closest('#bkLater')){try{sessionStorage.irdeskSnooze=1}catch{}$('#bkwarn').hidden=true}}
$('#nbQ').oninput=$('#nbStat').onchange=renderNotes
$('#nbList').onclick=e=>{let el=e.target.closest('[data-open]');if(!el)return;let n=NOTES.get(el.dataset.open);if(n)openSession(rowOfNote(n)||pseudo(n),'note')}
$('#todoBox').onclick=async e=>{let c=e.target.closest('[data-done]');if(c){let n=NOTES.get(c.dataset.done),t=n&&n.todo[+c.dataset.i];if(t){t.done=true;n.updated=now();if(await store('notes',n.k,n))bcast('notes',n.k);else t.done=false;renderNotes()}return}let a=e.target.closest('[data-open]');if(a){let n=NOTES.get(a.dataset.open);if(n)openSession(rowOfNote(n)||pseudo(n),'note')}}
$('#nbWord').onclick=()=>{let L=filteredNotes();if(!L.length)return toast('沒有可匯出的筆記');save(new Blob(['\ufeff'+noteDocHTML(L)],{type:'application/msword'}),'','法說會筆記_'+ymd().replace(/-/g,'')+'.doc')}
$('#nbCsv').onclick=()=>{let L=filteredNotes();if(!L.length)return toast('沒有可匯出的筆記');save(csv([['日期時間','公司','代號','產業','主辦單位','參加狀態','參加方式','同行人員','營運概況','財測與展望','問答重點','風險與疑慮','其他','我的看法','看法說明','待辦追蹤','標籤','最後更新'],...L.map(n=>{let s=n.snap||{};return [s.dt,s.name,s.code,s.ind,s.broker,STAT[n.status]||'',n.how,n.with,n.ops,n.outlook,n.qa,n.risk,n.other,VIEW[n.view]||'',n.viewText,(n.todo||[]).filter(t=>t.t.trim()).map(t=>(t.done?'[完成] ':'')+t.t+(t.due?'（'+t.due+'）':'')).join('\n'),n.tags,stamp(n.updated)]})]),'text/csv;charset=utf-8','法說會筆記_'+ymd().replace(/-/g,'')+'.csv')}
$('#nbPrint').onclick=()=>{let L=filteredNotes();if(!L.length)return toast('沒有可列印的筆記');let f=document.createElement('iframe');f.style.cssText='position:fixed;width:0;height:0;border:0;right:0;bottom:0';document.body.append(f);f.contentDocument.open();f.contentDocument.write(noteDocHTML(L));f.contentDocument.close();setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),2000)},300)}
$('#ctQ').oninput=renderContacts
$('#ctNew').onclick=()=>openContact({id:uid(),code:'',company:''})
$('#ctList').onclick=e=>{let b=e.target.closest('[data-cid]');if(b)openContact({...CONTACTS.get(b.dataset.cid)})}
const ctRows=()=>[...CONTACTS.values()].sort((a,b)=>(a.company||'').localeCompare(b.company||'','zh-Hant'))
$('#ctCsv').onclick=()=>{if(!CONTACTS.size)return toast('沒有聯絡人');save(csv([['公司','代號','姓名','職稱','部門','電話','手機','電子郵件','地址','備註','最後更新'],...ctRows().map(c=>[c.company,c.code,c.name,c.title,c.dept,c.phone,c.mobile,c.email,c.addr,c.note,stamp(c.updated)])]),'text/csv;charset=utf-8','法說會聯絡人_'+ymd().replace(/-/g,'')+'.csv')}
$('#ctVcf').onclick=()=>{if(!CONTACTS.size)return toast('沒有聯絡人');save(ctRows().map(c=>['BEGIN:VCARD','VERSION:3.0','FN:'+vcfEsc(c.name||c.company),'N:'+vcfEsc(c.name)+';;;;',c.company&&'ORG:'+vcfEsc(c.company)+(c.dept?';'+vcfEsc(c.dept):''),c.title&&'TITLE:'+vcfEsc(c.title),c.phone&&'TEL;TYPE=WORK,VOICE:'+vcfEsc(c.phone),c.mobile&&'TEL;TYPE=CELL:'+vcfEsc(c.mobile),c.email&&'EMAIL;TYPE=INTERNET:'+vcfEsc(c.email),c.addr&&'ADR;TYPE=WORK:;;'+vcfEsc(c.addr)+';;;;',c.note&&'NOTE:'+vcfEsc(c.note),'END:VCARD'].filter(Boolean).map(fold).join('\r\n')).join('\r\n')+'\r\n','text/vcard;charset=utf-8','法說會聯絡人_'+ymd().replace(/-/g,'')+'.vcf')}
window.addEventListener('pagehide',flushNote);window.addEventListener('beforeunload',e=>{if(saveT||DIRTY.size){flushNote();e.preventDefault();e.returnValue=''}});document.addEventListener('visibilitychange',()=>{if(document.hidden)flushNote()})
render();loadStore()
try{let v=sessionStorage.irdeskView;if(v&&v!=='list')showView(v)}catch{}
setInterval(()=>{if(!$('#vList').hidden&&!(dlg.open&&document.activeElement&&dlg.contains(document.activeElement)))render()},6e4) // 每分鐘更新「已結束」標記
let c=$('canvas'),g=c.getContext('2d');c.width=1800;c.height=500;
for(let j=0;j<58;j++){g.beginPath();for(let x=0;x<=1800;x+=4){let y=352+j*2.6-(215*Math.exp(-(((x-1260-j*6)/270)**2))+74*Math.sin(x/160+j*.046))*x/1500;g.lineTo(x,y)}g.strokeStyle='rgba(70,226,213,'+(.54-j*.008)+')';g.stroke()}
