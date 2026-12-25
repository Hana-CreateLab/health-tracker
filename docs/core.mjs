const pad=n=>String(n).padStart(2,'0')
export const key=(d=new Date())=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export const date=k=>new Date(k+'T12:00:00')
export function add(k,n){let d=date(k);d.setDate(d.getDate()+n);return key(d)}
export function month(k,n=0){let d=date(k);d.setMonth(d.getMonth()+n,1);return key(d)}
export const last=k=>add(month(k,1),-1)
export function range(a,b){let out=[];for(let d=a;d<=b;d=add(d,1))out.push(d);return out}
const holidays={
  2026:'0101 0112 0211 0223 0320 0429 0503 0504 0505 0506 0720 0811 0921 0922 0923 1012 1103 1123',
  2027:'0101 0111 0211 0223 0321 0322 0429 0503 0504 0505 0719 0811 0920 0923 1011 1103 1123'
}
export const holiday=k=>holidays[k.slice(0,4)]?.split(' ').includes(k.slice(5).replace('-',''))
export function grid(k){
 const first=month(k),start=add(first,-date(first).getDay())
 return range(start,add(start,41))
}
export const fresh=()=>({
 days:{},periods:{},length:6,
 sports:['リングフィット','ボクシング','ダンス','ウォーキング','その他'].map((name,i)=>({id:'s'+i,name,hidden:false})),
 drinks:[[0,'ビール',350,5,140],[2,'焼酎',22.5,25,32],[1,'ハイボール',30,37,63],[4,'ワイン',160,12,120],[3,'日本酒',160,13,150]].map(([id,name,ml,pct,kcal])=>({id:'d'+id,name,ml,pct,kcal,hidden:false}))
})
export function drinkName({id,name}){
 if(id==='d1'&&/^ハイボール（原[酒液]）$/.test(name))return 'ハイボール'
 if(id==='d2'&&/^焼酎（キンミヤ原[酒液]）$/.test(name))return '焼酎'
 return name
}
export function upgradeDrinks(s){
 const a=s.drinks
 if(a.some(x=>drinkName(x)!==x.name)&&a.slice(0,5).every((x,i)=>x.id==='d'+i)&&a.length>=5){
  ;[a[1],a[2],a[3],a[4]]=[a[2],a[1],a[4],a[3]]
 }
 for(const x of a)x.name=drinkName(x)
 return s
}
export const empty=()=>({weight:null,dry:false,cups:[],moves:[]})
export function pour(day,{id,name,ml,pct,kcal}){day.cups.push({id,name,ml,pct,kcal});day.dry=false}
export const grams=c=>c.ml*c.pct*0.008
export const drinkTone=g=>g===0?'neutral':g<20?'green':g<40?'yellow':g<60?'orange':'red'
export const sum=a=>a.reduce((s,n)=>s+n,0)
export const mean=a=>a.length?sum(a)/a.length:null
export function cycle(s,end=key()){
 const starts=Object.keys(s.periods).filter(k=>k<=end).sort()
 const gaps=starts.slice(1).map((k,i)=>Math.round((date(k)-date(starts[i]))/86400000))
 const avg=mean(gaps.slice(-6))
 return {starts,gaps,avg,next:avg?add(starts.at(-1),Math.round(avg)):null}
}
export const moving=(s,k)=>mean(range(add(k,-6),k).map(d=>s.days[d]?.weight).filter(w=>w!=null))
export function weightSeries(s,start,end,span,today=key()){
 const days=range(start,end)
 if(span<3)return {
  dates:days,values:days.map(k=>s.days[k]?.weight??null),
  avg:days.map(k=>k<=today?moving(s,k):null)
 }
 const dates=[],groups=[]
 for(const k of days){
  if(k===start||(span===3?date(k).getDay()===0:k.endsWith('-01'))){
   dates.push(k)
   groups.push([])
  }
  const w=s.days[k]?.weight
  if(w!=null)groups.at(-1).push(w)
 }
 return {dates,values:groups.map(mean),avg:[]}
}
export function weightTicks(numbers){
 if(!numbers.length)return [0,1]
 const min=Math.min(...numbers),max=Math.max(...numbers)
 const step=[.5,1,2,5,10,20,50,100,200,500].find(n=>Math.ceil(max/n)-Math.floor(min/n)<=6)
 let low=Math.floor(min/step),high=Math.ceil(max/step)
 while(high-low<4){
  if(low>0&&min-low*step<=high*step-max)low--
  else high++
 }
 return Array.from({length:high-low+1},(_,i)=>(low+i)*step)
}
export function records(s,end){
 let current=0,longest=0,previous='',counts=new Map()
 for(let k of Object.keys(s.days).filter(k=>k<=end).sort()){
  const d=s.days[k]
  if(d.moves.length)counts.set(month(k),(counts.get(month(k))||0)+1)
  if(!d.dry)continue
  current=previous&&add(previous,1)===k?current+1:1
  longest=Math.max(longest,current)
  previous=k
 }
 return {current:previous===end?current:0,longest,best:Math.max(0,...counts.values())}
}
export function stats(s,a,b){
 const days=range(a,b).map(k=>s.days[k]||empty()),cups=days.flatMap(d=>d.cups)
 const w=days.map(d=>d.weight).filter(x=>x!=null)
 return [mean(w),w.length?Math.min(...w):null,w.length?Math.max(...w):null,w.length>1?w.at(-1)-w[0]:null,
 days.filter(d=>d.moves.length).length,days.filter(d=>d.cups.length).length,days.filter(d=>d.dry).length,days.filter(d=>!d.dry&&!d.cups.length).length,cups.length,sum(cups.map(grams)),sum(cups.map(c=>c.kcal))]
}
function check(x){if(!x)throw Error('データの形式・値またはバージョンが不正です')}
function obj(x,fields){
 check(x&&Object.getPrototypeOf(x)===Object.prototype)
 if(fields)check(Object.keys(x).sort().join(' ' )===fields.split(' ').sort().join(' ')&&fields.split(' ').every(f=>Object.hasOwn(x,f)))
}
function num(x,max,min=0){check(Number.isFinite(x)&&x>=min&&x<=max)}
function list(a){check(Array.isArray(a));return a}
function item(x,drink,preset){
 obj(x,'id name'+(drink?' ml pct kcal':preset?'':' min kcal')+(preset?' hidden':''))
 check(typeof x.id==='string'&&/^[a-z0-9-]{1,64}$/.test(x.id)&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=48&&!/[\x00-\x1f]/.test(x.name))
 if(preset)check(typeof x.hidden==='boolean')
 if(drink){num(x.ml,100000,0.01);num(x.pct,100);num(x.kcal,100000)}
 else if(!preset){if(x.min!==null)num(x.min,1440);if(x.kcal!==null)num(x.kcal,100000)}
}
function validDate(k){check(typeof k==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(k)&&key(date(k))===k)}
export function validate(s){
 obj(s,'days periods length sports drinks');obj(s.days);obj(s.periods)
 check(Number.isInteger(s.length));num(s.length,31,1)
 for(let a of [s.sports,s.drinks]){
  list(a).forEach(x=>item(x,a===s.drinks,true))
  check(new Set(a.map(x=>x.id)).size===a.length)
 }
 for(let [k,d] of Object.entries(s.days)){
  validDate(k);obj(d,'weight dry cups moves')
  if(d.weight!==null){num(d.weight,999.9,0.1);check(Number.isInteger(d.weight*10))}
  check(typeof d.dry==='boolean'&&!(d.dry&&d.cups.length))
  list(d.cups).forEach(x=>item(x,true,false))
  list(d.moves).forEach(x=>{item(x,false,false);check(s.sports.some(y=>y.id===x.id))})
  check(new Set(d.moves.map(x=>x.id)).size===d.moves.length)
 }
 let prev=''
 for(let k of Object.keys(s.periods).sort()){
  validDate(k);check(k>prev)
  let e=s.periods[k]
  if(e!==null){validDate(e);check(e>=k)}
  prev=e||k
 }
 return s
}
export function restore(raw){
 let b=JSON.parse(raw)
 obj(b,'schemaVersion exportedAt data')
 check(b.schemaVersion===1&&typeof b.exportedAt==='string'&&new Date(b.exportedAt).toISOString()===b.exportedAt)
 return validate(b.data)
}
export function csv(s){
 let rows=[['日付','体重kg','飲酒状態','生理開始','生理終了','区分','名称','分','ml','%','純アルコールg','kcal']]
 for(let k of [...new Set([...Object.keys(s.days),...Object.keys(s.periods)])].sort()){
  let d=s.days[k]||empty()
  rows.push([k,d.weight,d.dry?'休肝日':d.cups.length?'飲酒':'未記録',k in s.periods?k:'',s.periods[k],'日次','','','','','',''])
  for(let x of d.moves)rows.push([k,'','','','','運動',x.name,x.min,'','','',x.kcal])
  for(let x of d.cups)rows.push([k,'','','','','飲酒',x.name,'',x.ml,x.pct,grams(x),x.kcal])
 }
 return '\ufeff'+rows.map(row=>row.map(v=>{
  let str=String(v??'');if(/^[=+@-]/.test(str.trim()))str="'"+str
  return '"'+str.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
}
