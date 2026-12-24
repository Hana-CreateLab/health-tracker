export function openDB(){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open('hibi',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('records')
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)}
  r.onerror=()=>reject(r.error)
  r.onblocked=()=>reject(Error('別の画面を閉じてください'))
 })
}
export function transaction(db,next){
 return new Promise((resolve,reject)=>{
  const t=db.transaction('records',next?'readwrite':'readonly')
  const store=t.objectStore('records'),get=store.get('state')
  let result,reason
  get.onsuccess=()=>{
   result=get.result
   if(next){
    if((result?.revision??0)!==next.revision){
     reason=Error('他の画面で変更されました。入力を控えて再読み込みしてください')
     t.abort();return
    }
    result={...next,revision:next.revision+1};store.put(result,'state')
   }
  }
  t.oncomplete=()=>resolve(result)
  t.onabort=()=>reject(reason||t.error||Error('保存中断'))
 })
}
