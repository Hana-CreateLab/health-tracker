import {key,date,add,month,last,range,holiday,grid,fresh,empty,pour,grams,sum,cycle,stats,validate,restore,csv,records} from './core.mjs'
import {openDB,transaction} from './db.mjs'
const APP_VERSION='1.1'
import {drinkName,drinkTone,upgradeDrinks,weightSeries,weightTicks} from './core.mjs'
const $=q=>document.querySelector(q),main=$('main'),nav=$('nav')
let db,state,s,today=key(),day=today,page=0,panel=-1,span=1,busy=false,actions=[],edit=''
let pendingDay=false
const drafts=new Map()
const modified=el=>el.validity.badInput||el.value!==el.defaultValue
// Keep the original controls, including incomplete numeric input, until saved.
function rememberSettings(){
 if(page!==3)return
 for(const el of main.querySelectorAll('.preferences input:not([type=file])')){
  const id=el.id==='len'?'len':edit+':'+el.id
  if(modified(el))drafts.set(id,el)
  else drafts.delete(id)
 }
}
function clearDraft(group){
 for(const k of drafts.keys())if(k===group||k.startsWith(group+':'))drafts.delete(k)
}
const names=['体重','運動','飲酒','生理'],tabs=['カレンダー','グラフ','月間集計','設定']
const paths=[
'M4 3h16v18H4z M8 8q4-3 8 0l-4 5z M12 13l1-4',
'M2 12h20 M2 9v6 M5 6v12 M7 6v12 M17 6v12 M19 6v12 M22 9v6',
'M6 3h12l-1 7a5 5 0 0 1-10 0z M7 8h10 M12 15v6 M8 21h8',
'M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2Z',
'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h2',
'M3 3v18h18 M6 16l5-6 4 3 6-8',
'M5 20v-7h2v7z M11 20V4h2v16z M17 20V9h2v11z',
'M2 6h5m4 0h11M2 17h12m4 0h4 M7 4h4v4H7z M14 15h4v4h-4z',
'M12 22v-8C12 7 16 3 23 3Q23 13 12 14C12 8 7 6 1 6Q2 16 12 14Z']
const icon=i=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[i]}"/></svg>`
const calendarDumbbell='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h4v12H4z M16 6h4v12h-4z M8 12h8 M4 9H1.5v6H4 M20 9h2.5v6H20"/></svg>'
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const fmt=(x,n=2)=>x==null?'—':Number(x.toFixed(n))
const btn=(label,fn,cls='',attr='')=>`<button type="button" data-i="${actions.push(fn)-1}" class="${cls}" ${attr}>${label}</button>`
const field=(label,id,v='',type='number')=>`<label>${label}<input id="${id}" type="${type}" value="${esc(v??'')}" ${type==='number'?'inputmode="decimal" step="any"':'maxlength="48"'}></label>`
function val(id){let el=$('#'+id);if(el.validity.badInput)throw Error('数値を確認してください');return el.value===''?null:el.valueAsNumber}
const row=(...a)=>'<div class="row">'+a.join('')+'</div>'
const card=x=>'<section>'+x+'</section>'
const title=k=>date(k).toLocaleDateString('ja-JP',{year:'numeric',month:'long'})
const short=k=>+k.slice(5,7)+'月'+ +k.slice(8)+'日'
function status(){ main.setAttribute('aria-busy',String(busy)) }
async function run(fn){
 if(busy)return
 busy=true;status();$('#error').textContent=''
 try{await fn()}catch(e){$('#error').textContent='処理できませんでした。'+e.message}
 finally{busy=false;status();rollover()}
}
// Route horizontal swipes through the existing month buttons and date guards.
let swipe
main.addEventListener('touchstart',e=>{
 swipe=null
 if(busy||e.touches.length!==1||!e.target.closest('.grid'))return
 const {clientX:x,clientY:y}=e.touches[0]
 if(x>20&&x<innerWidth-20)swipe={x,y}
},{passive:true})
main.addEventListener('touchcancel',()=>{swipe=null})
main.addEventListener('touchend',e=>{
 const start=swipe
 swipe=null
 if(!start||busy||e.touches.length||!e.cancelable)return
 const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y
 if(Math.abs(dx)<50||Math.abs(dx)<1.6*Math.abs(dy))return
 e.preventDefault()
 main.querySelector(dx<0?'button[aria-label="翌月"]':'button[aria-label="前月"]')?.click()
},{passive:false})
document.onclick=e=>{
 const b=e.target.closest('button')
 if(!b||busy||!b.hasAttribute('data-i'))return
 if(rollover()){
  $('#error').textContent='日付が変わりました。選択日を確認してもう一度操作してください。'
  return
 }
 rememberSettings()
 // Any navigation outside the active panel replaces its unsaved controls.
 if(!b.closest('#panel')&&(pendingDay||[...main.querySelectorAll('#panel input')].some(modified))){
  if(!confirm('入力中の内容を破棄して移動しますか？'))return
  pendingDay=false
 }
 run(actions[b.dataset.i])
}
async function save(change,after){
 if(pendingDay&&!confirm(day+' の記録として保存しますか？'))return
 let data=structuredClone(s)
 change(data)
 validate(data)
 try{state=await transaction(db,{...state,data})}
 catch(e){throw Error('未保存です。'+e.message)}
 pendingDay=false
 const closePanel=page===0&&panel>=0
 if(closePanel)panel=-1
 s=state.data;after?.();render()
 if(closePanel)scrollTo(0,0)
}
const update=fn=>save(x=>fn(x.days[day]??=empty()))
function go(k){day=k;panel=-1;render()}
function heading(){
 let next=month(day,1)
 return row(btn('‹',()=>go(month(day,-1)),'arrow','aria-label="前月"'),'<h1>'+title(day)+'</h1>',btn('›',()=>go(next),'arrow','aria-label="翌月"'),btn('今日',()=>go(key()),'soft'))
}
function calendar(){
 let {starts,next}=cycle(s,today)
 const selected=s.days[day]||empty()
 const recorded=[selected.weight!=null,selected.moves.length,selected.cups.length||selected.dry,day in s.periods||starts.some(k=>k<day&&s.periods[k]>=day)]
 const dates=grid(day)
 let cells=dates.map(k=>{
  let d=s.days[k]||empty(),w=date(k).getDay(),g=sum(d.cups.map(grams))
  let a=starts.findLast(x=>x<=k),end=s.periods[a]
  let real=a&&(a===k||end>=k),est=a&&!end&&k<=add(a,s.length-1)
  let color=d.dry?'sprout':drinkTone(g)
  let cls=['cell',holiday(k)||!w?'sun':w===6?'sat':'',month(k)!==month(day)?'other':'',real?'actual':est?'est':'',k===next?'predict':'',k===today?'today':'',k===day?'chosen':''].join(' ')
  return btn(`<b>${+k.slice(8)}</b><small>${d.weight?.toFixed(1)??''}</small><i>${d.moves.length?calendarDumbbell:''}${d.cups.length||d.dry?'<span class="'+color+'">'+icon(d.dry?8:2)+'</span>':''}</i>`,()=>go(k),cls,`aria-label="${k} ${d.weight??''} ${d.moves.length?'運動':''} ${d.dry?'休肝日':d.cups.length?'飲酒':''} ${real?'生理記録':est?'生理推定':''}${next===k?'予測':''}"`)
 }).join('')
 return heading()+card('<div class="grid">'+[...'日月火水木金土'].map(x=>'<small>'+x+'</small>').join('')+cells+'</div>')+
 (holiday(day)==null?'<p>祝日未収録</p>':'')+
 '<h2>'+short(day)+'（'+ '日月火水木金土'[date(day).getDay()]+'）'+(day===today?' 今日':'')+'</h2>'+
 (day>today?'<p>未来日の記録はできません。</p>':row(...names.map((x,i)=>btn(icon(i)+x,()=>{panel=panel===i?-1:i;render();$('#panel')?.scrollIntoView({block:'nearest'})},'tile t'+i+(panel===i?' active':'')+(recorded[i]?' recorded':'')+(i===2&&selected.dry?' rest':''))))+
 (panel<0?'':'<div id="panel" class="t'+panel+'">'+card(inputPanel(s.days[day]||empty()))+'</div>'))
}
function inputPanel(d){
 if(panel===0){
  let prev=Object.keys(s.days).sort().findLast(k=>k<day&&s.days[k].weight!=null)
  let v=d.weight??s.days[prev]?.weight
  let step=n=>()=>{$('#kg').value=((val('kg')??0)+n).toFixed(1)}
  return '<h2>体重 '+(d.weight?'・記録済み':v?'・前回の候補':'')+'</h2>'+row(btn('−0.1',step(-.1)),field('kg','kg',v?.toFixed(1)),btn('＋0.1',step(.1)))+
  row(btn('確定',()=>update(x=>{let w=val('kg');if(!w)throw Error('体重を入力してください');x.weight=w}),'primary'),d.weight?btn('削除',()=>update(x=>x.weight=null)):'')
 }
 if(panel===1)return '<div class="sports">'+s.sports.map(x=>{
  let m=d.moves.find(y=>y.id===x.id)
  if(!m&&x.hidden)return ''
  return btn('<span aria-hidden="true">'+(m?'✓':'＋')+'</span>'+esc(m?.name??x.name),()=>update(y=>{
   if(m)y.moves=y.moves.filter(z=>z.id!==x.id)
   else y.moves.push({id:x.id,name:x.name,min:null,kcal:null})
  }),m?'primary':'','aria-pressed="'+Boolean(m)+'"')
 }).join('')+'</div>'
 if(panel===2){
  let options=s.drinks.filter(x=>!x.hidden)
  let list=[...new Set([...options,...d.cups].map(x=>x.id))]
  const g=sum(d.cups.map(grams))
  const total=d.dry?'休肝日':!d.cups.length?'未記録':d.cups.length+'杯・約'+fmt(sum(d.cups.map(x=>x.kcal)))+' kcal'
  return '<h2 class="drink-total '+drinkTone(g)+'">'+total+'</h2>'+
  '<div class="drinks"><div>'+btn((d.dry?'✓ ':'')+'休肝日',()=>update(x=>{if(!x.cups.length)x.dry=!x.dry}),
   d.dry?'dry primary':'dry','aria-pressed="'+d.dry+'"'+(d.cups.length?' disabled title="飲酒を0杯にすると選べます"':''))+'</div>'+list.map(id=>{
   const cups=d.cups.filter(x=>x.id===id),p=options.find(x=>x.id===id)??cups.at(-1)
   const name=esc(drinkName(p))
   const plus=btn(name+'<small>約'+p.kcal+' kcal／杯</small><b>＋　'+cups.length+'杯</b>',
    ()=>update(y=>pour(y,p)),cups.length?'pour primary':'pour','aria-label="'+name+'を1杯追加、1杯約'+p.kcal+' kcal、現在'+cups.length+'杯"')
   const minus=btn('−',()=>update(y=>y.cups.splice(y.cups.findLastIndex(x=>x.id===id),1)),
    'minus','aria-label="'+name+'を1杯減らす"'+(cups.length?'':' disabled'))
   return '<div>'+plus+minus+'</div>'
  }).join('')+'</div>'+
  '<details><summary>今回のみ追加</summary>'+editor('drinks',null,true)+'</details><p>背景色はその日の純アルコール量に応じた独自の目安です。緑も安全を意味しません。kcalは推定値です。</p>'
 }
 let {starts,next}=cycle(s,today),a=starts.findLast(k=>k<=day),end=s.periods[a]
 return '<h2>生理の記録</h2><p>直近の開始日　'+(a??'—')+'<br>終了日　'+(end??(a?'未入力（推定 '+add(a,s.length-1)+' まで）':'—'))+'<br>次回開始予測　'+(next??'—')+'</p>'+
 btn(day===a?'開始記録を削除':'この日から開始',()=>{
  if(day===a&&!confirm('この開始日と対応する終了日を削除しますか？'))return
  return save(x=>{if(day===a)delete x.periods[day];else x.periods[day]=null})
 },'primary wide')+(a?btn(end===day?'終了記録を解除':'この日を終了日に設定',()=>save(x=>x.periods[a]=end===day?null:day),'wide'):'')
}
function editor(group,x,once=false){
 let drink=group==='drinks'
 return field('名称','nm',x?.name,'text')+(drink?row(field('容量 ml','ml',x?.ml),field('度数 %','pct',x?.pct),field('推定 kcal','kc',x?.kcal)):'')+
 btn(once?'1杯追加':'保存',()=>save(y=>{
  let p={id:x?.id??crypto.randomUUID(),name:$('#nm').value.trim(),hidden:x?.hidden??false}
  if(drink)Object.assign(p,{ml:val('ml'),pct:val('pct'),kcal:val('kc')})
  if(once)pour(y.days[day]??=empty(),p)
  else if(x)y[group][s[group].indexOf(x)]=p
  else y[group].push(p)
 },()=>{if(!once)clearDraft(edit);edit=''}),'primary wide')
}
function presets(group){
 let toggle=id=>()=>{edit=edit===id?'':id;render()}
 return s[group].map((x,i)=>
 row(btn(esc(x.name)+(x.ml?'<small>'+x.ml+'ml / '+x.pct+'% / '+x.kcal+'kcal</small>':''),toggle(group+x.id),'drink'),
 i?btn('↑',()=>save(y=>{let a=y[group];a.splice(i-1,0,...a.splice(i,1))}),'minus'):'',
 btn(x.hidden?'再表示':'非表示',()=>save(y=>y[group][i].hidden=!x.hidden),'hide'))+
 (edit===group+x.id?editor(group,x):'')).join('')+btn('＋ 種類を追加',toggle(group),'soft wide')+(edit===group?editor(group):'')
}
async function download(json){
 // JSON reserves its revision atomically. Never start a download on a conflict.
 let exportedAt=new Date().toISOString()
 if(json){
  state=await transaction(db,{...state,backup:exportedAt})
 }else{
  const latest=await transaction(db)
  if((latest?.revision??0)!==state.revision)throw Error('他の画面で変更されました。入力を控えて再読み込みしてください')
 }
 let blob=new Blob([json?JSON.stringify({schemaVersion:1,exportedAt,data:s}):csv(s)],{type:json?'application/json':'text/csv;charset=utf-8'})
 let link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download='hibi-'+exportedAt.replaceAll(':','-')+(json?'.json':'.csv')
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 if(json)render()
}
function restorePrompt(exportedAt){
 const d=new Date(exportedAt)
 const stamp=Number.isFinite(d.getTime())?title(key(d))+d.getDate()+'日 '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'):'不明'
 const dialog=document.createElement('dialog')
 dialog.setAttribute('aria-labelledby','restore-title')
 dialog.innerHTML='<form method="dialog"><h2 id="restore-title">バックアップから復元しますか？</h2>'+
  '<p>バックアップ作成日時<br><strong>'+stamp+'</strong></p>'+
  '<p>現在の記録と設定は、バックアップの内容に置き換わります。この操作は元に戻せません。</p>'+
  '<div class="row"><button value="cancel" autofocus>キャンセル</button><button class="primary" value="restore">OK</button></div></form>'
 document.body.append(dialog)
 return new Promise(resolve=>{
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='restore')}
  dialog.showModal()
 })
}
function settings(){
 const backup='<p>最終バックアップ出力日時　'+(state.backup?new Date(state.backup).toLocaleString('ja-JP'):'なし')+'<br>端末保存は永久保証されません。ファイル保存・PC転送の成功は別途確認してください。</p>'+
 row(btn('バックアップ保存',()=>download(true),'primary'),btn('CSV出力（Excel用）',()=>download(false)))+
 '<label>バックアップファイル<input type="file" id="file" accept=".json"></label>'+btn('データを復元',async()=>{
  let f=$('#file').files[0];if(!f)throw Error('バックアップファイルを選択してください')
  const raw=await f.text(),data=upgradeDrinks(restore(raw))
  if(drafts.size&&!confirm('未保存の設定を破棄して復元に進みますか？'))return
  if(!await restorePrompt(JSON.parse(raw).exportedAt))return
  await save(y=>Object.assign(y,data),()=>{drafts.clear();edit='';page=0;day=today=key()})
  scrollTo(0,0)
  alert('バックアップの復元が完了しました。')
 },'wide')
 const period=row(field('生理の推定日数（1〜31）','len',s.length),btn('保存',()=>save(y=>y.length=val('len'),()=>clearDraft('len'))))
 const group=(label,tone,body)=>card(fold('<span class="'+tone+'">'+label+'</span>',body))
 return '<h1>設定</h1><div class="report preferences">'+
  group('バックアップ','backup',backup)+group('生理の設定','t3',period)+
  group('飲酒の設定','t2','<p>名称を押すと編集できます。kcalは暫定値です。変更は新しい記録に適用されます。</p>'+presets('drinks'))+
  group('運動の設定','t1','<p>名称を押すと編集できます。変更は新しい記録に適用されます。</p>'+presets('sports'))+
  '</div><p>祝日収録　2026・2027年（内閣府）</p><small class="version">Ver.'+APP_VERSION+'</small>'
}
function reportTable(headers,rows,cls=''){
 if(!rows.length)return '<p>記録なし</p>'
 const head=headers.map(h=>'<th scope="col">'+h+'</th>').join('')
 const body=rows.map(([name,...values])=>'<tr><th scope="row">'+esc(name)+'</th>'+values.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')
 return '<table class="'+cls+'"><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table>'
}
const fold=(name,body)=>'<details><summary>'+name+'</summary>'+body+'</details>'
const pair=(name,value)=>'<div class="pair"><span>'+name+'</span><b>'+value+'</b></div>'
function trends(end){
 const rows=[]
 for(let i=0;i<date(end).getMonth()+1;i++){
  const k=month(end,i-date(end).getMonth())
  const v=stats(s,k,last(k)<end?last(k):end)
  rows.push([(i+1)+'月',v[0]?.toFixed(1)??'—',v[4],v[6],v[9].toFixed(1)])
 }
 return '<h3>'+end.slice(0,4)+'年</h3>'+reportTable(['月','平均体重<br>kg','運動<br>日','休肝日<br>日','純アルコール<br>g'],rows,'trends')
}
const reportKcal=n=>fmt(n).toLocaleString('ja-JP')
function byType(days){
 const moves=days.flatMap(d=>d.moves),cups=days.flatMap(d=>d.cups)
 const sports=[...new Set(moves.map(x=>x.name))].map(n=>[n,days.filter(d=>d.moves.some(x=>x.name===n)).length])
 const drinks=[...new Set(cups.map(drinkName))].map(n=>{
  const c=cups.filter(x=>drinkName(x)===n)
  return [n,c.length,fmt(sum(c.map(grams))),reportKcal(sum(c.map(x=>x.kcal)))]
 })
 return '<h3>運動</h3>'+reportTable(['種類','実施日数（日）'],sports)+
 '<h3>飲酒</h3>'+reportTable(['種類','杯数','純アルコール<br>g','推定<br>kcal'],drinks)
}
function summary(){
 const a=month(day),b=last(day)<today?last(day):today
 if(a>b)return heading()+'<p>未来の月です。</p>'
 const p=month(day,-1)
 let q=add(p,+b.slice(8)-1)
 if(q>last(p)||b===last(a))q=last(p)
 const cur=stats(s,a,b),prev=stats(s,p,q)
 const days=range(a,b).map(k=>s.days[k]||empty())
 const {starts,avg,next,gaps}=cycle(s,b)
 const {current,longest,best}=records(s,b)
 const elapsed=next&&next<b?Math.round((date(b)-date(next))/86400000):0
 const forecast=next?(next.slice(0,4)===b.slice(0,4)?'':next.slice(0,4)+'年')+short(next):'—'
 const units=['kg','kg','kg','kg','日','日','日','日','杯','g','kcal']
 const labels=['平均体重','最小体重','最大体重','体重変化','運動日数','飲酒日数','休肝日数','飲酒未記録','合計杯数','純アルコール','推定カロリー']
 const detail=(i,n)=>i===0?n?.toFixed(2)??'—':i===10?reportKcal(n):fmt(n)
 const comparison=reportTable(['月初から',short(b)+'まで',short(q)+'まで'],
  labels.map((n,i)=>[n+' ('+units[i]+')',detail(i,cur[i]),detail(i,prev[i])]),'breakdown')
 function result(i,label,theme){
  const value=v=>((i===6||i===10)&&!v[5]&&!v[6])?null:v[i]
  const n=value(cur),before=value(prev),unit=units[i]
  const display=v=>v==null?'—':i===0?v.toFixed(1):i===10?reportKcal(v):fmt(v)
  const diff=n==null||before==null||(!cur[4]&&!prev[4]&&i===4)?null:i===0?fmt(n-before,1):fmt(fmt(n)-fmt(before))
  const change=diff==null?'—':(diff>0?'+':'')+display(diff)+' '+unit
  return '<div class="metric '+theme+'"><span>'+label+'</span><strong>'+display(n)+
   (n==null?'':'<small>'+unit+'</small>')+'</strong><span>前月比　'+change+'</span></div>'
 }
 const metrics=result(0,'平均体重','t0')+result(4,'運動日数','t1')+result(6,'休肝日数','rest-day')+result(10,'飲酒カロリー','t2')
 const hiddenCycle=pair('今月の開始日',starts.filter(k=>k>=a).map(short).join('、')||'—')+
  pair('最短周期',gaps.length?Math.min(...gaps)+'日':'—')+pair('最長周期',gaps.length?Math.max(...gaps)+'日':'—')+
  '<p>平均は直近最大6周期で計算</p>'
 return heading()+'<div class="report"><div class="report-title"><h2>今月の記録</h2><small>'+short(b)+'時点</small></div>'+
  '<div class="metrics">'+metrics+'</div>'+
  card('<h2>自己記録</h2>'+pair('現在の連続休肝日数',current+'日')+pair('最長連続休肝日数',longest+'日')+pair('月間運動日数ベスト',best+'日'))+
  card('<h2>生理周期</h2>'+pair('平均周期',avg==null?'—':fmt(avg,1)+'日')+
   pair('次回予測日',forecast+(elapsed?'<small>予測から'+elapsed+'日経過</small>':''))+fold('周期の詳細',hiddenCycle))+
  card(fold('今月の詳細データ',comparison)+fold('運動・飲酒の内訳',byType(days))+fold('月別推移',trends(b)))+'</div>'
}
function graph(){
 let end=month(day)===month(today)?today:last(day)
 let start=span?month(end,1-[0,1,3,6,12][span]):add(end,-6)
 const {dates,values,avg}=weightSeries(s,start,end,span,today)
 const grouped=span>=3
 let nums=[...values,...avg].filter(n=>n!=null)
 const levels=weightTicks(nums),lo=levels[0],hi=levels.at(-1)
 const lastIndex=dates.length-1
 const x=i=>lastIndex?42+i*268/lastIndex:176,y=n=>266-244*(n-lo)/(hi-lo)
 const steps=span===4?lastIndex:Math.min(lastIndex,span===1?6:5)
 const ticks=Array.from({length:steps+1},(_,j)=>{
  const i=steps?Math.round(j*lastIndex/steps):0
  const d=date(dates[i])
  const label=span===4?(d.getMonth()+1)+'月':span===1?d.getDate()+'日':(d.getMonth()+1)+'/'+d.getDate()
  return `<path stroke="#c9cad4" d="M${x(i)} 266v5"/><text text-anchor="middle" x="${x(i)}" y="288">${label}</text>`
 }).join('')
 const [radius,width]=span===2?[1.15,1.4]:[1.7,2]
 function line(a,color,stroke,dots=false){
  let path='',points=''
  a.forEach((v,i)=>{
   if(v==null)return
   path+=(a[i-1]==null?'M':'L')+x(i)+' '+y(v)
   if(dots){
    const r=a[i-1]==null&&a[i+1]==null?1.7:radius
    points+=`<circle cx="${x(i)}" cy="${y(v)}" r="${r}" fill="${color}"/>`
   }
  })
  return `<path d="${path}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linejoin="round"/>`+points
 }
 const series=grouped?line(values,'#917bb7',2,true):line(values,'#208457',width,true)+line(avg,'#917bb7',2)
 const legend=grouped?'<span>'+(span===3?'週平均':'月平均')+'</span>':'<span>記録値</span><span>7日移動平均</span>'
 let chart='<svg viewBox="0 0 330 300">'+levels.map(v=>`<text x="0" y="${y(v)+4}">${v}</text><path stroke="#e6e8ef" d="M38 ${y(v)}H314"/>`).join('')+ticks+series+'</svg>'
 return heading()+'<h2 class="t0">体重（kg）</h2>'+
 card(row(...['週','月','3か月','6か月','年'].map((n,i)=>btn(n,()=>{span=i;render()},span===i?'soft':'')))+'<p>'+start+' 〜 '+end+'</p>'+(nums.length?chart:'記録なし')+'<p class="graph-key">'+legend+'</p>')
}
function render(reset=false){
 const file=page===3&&!reset?$('#file'):null
 const open=page===3&&!reset?[...main.querySelectorAll('.preferences details')].map(d=>d.open):[]
 actions=[]
 main.innerHTML=[calendar,graph,summary,settings][page]()
 main.querySelectorAll('.preferences details').forEach((d,i)=>{if(open[i])d.open=true})
 if(file)$('#file').replaceWith(file)
 if(page===3)for(const el of main.querySelectorAll('.preferences input')){
  const draft=drafts.get(el.id==='len'?'len':edit+':'+el.id)
  if(draft)el.replaceWith(draft)
 }
 nav.innerHTML=tabs.map((n,i)=>btn(icon(4+i)+n,()=>{
  if(drafts.size&&!confirm('未保存の設定を破棄して移動しますか？'))return
  drafts.clear();page=i;panel=-1;edit='';render(true);scrollTo(0,0)
 },page===i?'current':'')).join('')
}
function rollover(){
 const now=key()
 if(today===now||busy||!state)return false
 const old=today
 today=now
 if(page===3){
  if(day===old)day=today
  return false
 }
 const fields=[...main.querySelectorAll('#panel input')]
 const expanded=$('#panel details')?.open
 pendingDay=fields.some(modified)
 if(!pendingDay&&day===old)day=today
 render()
 if(pendingDay){
  for(const el of fields)$('#'+el.id)?.replaceWith(el)
  if(expanded&&$('#panel details'))$('#panel details').open=true
  $('#error').textContent='日付が変わりました。入力中の記録先は '+day+' です。'
 }
 return true
}
try{
 db=await openDB()
 state=await transaction(db)??{revision:0,data:fresh(),backup:null}
 s=upgradeDrinks(validate(state.data));render();status()
 setInterval(rollover,30000);document.addEventListener('visibilitychange',rollover)
 window.addEventListener('pageshow',rollover)
 window.addEventListener('focus',rollover)
 navigator.storage?.persist?.().catch(()=>{})
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>$('#status').textContent='オフライン準備失敗')
}catch(e){$('#error').textContent='起動できません。端末の保存設定を確認してください。'+e.message}

