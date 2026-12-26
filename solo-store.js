/* Local adventure document store. Never connects to Firebase or the network.
 * An adventure host owns one store; all local player/master frames use the
 * same atomic commit boundary. Storage failure leaves the old state intact.
 */
(function(root){
 'use strict';
 const own=(o,k)=>Object.hasOwn(o,k),obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 const forbidden=new Set(['__proto__','prototype','constructor']);
 const safeKey=k=>typeof k==='string'&&k.length>0&&k.length<=512&&!forbidden.has(k)&&!k.includes('\0');
 const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
 const eq=(a,b)=>{if(a===b)return true;if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>eq(x,b[i]));if(obj(a)&&obj(b)){const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();return ka.length===kb.length&&ka.every((k,i)=>k===kb[i]&&eq(a[k],b[k]));}return false;};
 function path(value,collection=false){
  if(typeof value!=='string'||value.length>1024)throw Error('Некорректный локальный путь.');
  const parts=value.split('/');if(parts.length%2!==(collection?1:0)||!parts.every(safeKey))throw Error('Некорректный локальный путь.');
  return value;
 }
 function safeValue(v,depth=0){
  if(depth>60||v===undefined||typeof v==='function'||typeof v==='symbol'||typeof v==='bigint'||typeof v==='number'&&!Number.isFinite(v))throw Error('Некорректное локальное значение.');
  if(Array.isArray(v))v.forEach(x=>safeValue(x,depth+1));
  else if(obj(v))for(const k of Object.keys(v)){if(!safeKey(k))throw Error('Некорректное локальное поле.');safeValue(v[k],depth+1);}
  return v;
 }
 const fv=v=>obj(v)&&own(v,'__fv');
 function applyFV(current,v,now){
  switch(v.__fv){
   case 'arrayUnion':{if(!Array.isArray(v.vals))throw Error('Некорректный массив.');const items=Array.isArray(current)?copy(current):[];for(const row of v.vals)if(!items.some(x=>eq(x,row)))items.push(copy(row));return items;}
   case 'arrayRemove':if(!Array.isArray(v.vals))throw Error('Некорректный массив.');return (Array.isArray(current)?current:[]).filter(x=>!v.vals.some(y=>eq(x,y))).map(copy);
   case 'increment':if(!Number.isFinite(v.n))throw Error('Некорректное приращение.');return (typeof current==='number'?current:0)+v.n;
   case 'serverTimestamp':return {__ts:now};
   case 'delete':return undefined;
   default:throw Error('Неизвестная локальная операция.');
  }
 }
 function resolve(value,current,now){
  if(fv(value))return applyFV(current,value,now);
  if(Array.isArray(value))return value.map(x=>resolve(x,undefined,now));
  if(obj(value)){const out={};for(const k of Object.keys(value)){const v=resolve(value[k],obj(current)?current[k]:undefined,now);if(v!==undefined)out[k]=v;}return out;}
  return value;
 }
 function merge(target,source,now){
  for(const [k,v] of Object.entries(source)){
   if(obj(v)&&!fv(v)&&Object.keys(v).length){if(!obj(target[k]))target[k]={};merge(target[k],v,now);}
   else{const x=resolve(v,target[k],now);if(x===undefined)delete target[k];else target[k]=x;}
  }
  return target;
 }
 function updateField(target,dotted,value,now){
  const parts=dotted.split('.');if(!parts.every(safeKey))throw Error('Некорректное локальное поле.');
  for(let i=0;i<parts.length-1;i++){if(!obj(target[parts[i]]))target[parts[i]]={};target=target[parts[i]];}
  const k=parts.at(-1),v=resolve(value,target[k],now);if(v===undefined)delete target[k];else target[k]=v;
 }
 function field(data,key){return key.split('.').reduce((value,k)=>obj(value)&&safeKey(k)?value[k]:undefined,data);}
 function match(data,[k,op,value]){
  const v=field(data,k);
  switch(op){case '==':return eq(v,value);case '!=':return v!==undefined&&!eq(v,value);case '<':return v<value;case '<=':return v<=value;case '>':return v>value;case '>=':return v>=value;case 'in':return Array.isArray(value)&&value.some(x=>eq(v,x));case 'array-contains':return Array.isArray(v)&&v.some(x=>eq(x,value));default:throw Error('Неподдерживаемый локальный фильтр.');}
 }
 function create(storage,key,{now=Date.now,maxBytes=4000000}={}){
  if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||!safeKey(key))throw Error('Нет локального хранилища.');
  let state={version:1,records:{}};
  const saved=storage.getItem(key);
  if(saved!==null){try{const parsed=JSON.parse(saved);if(parsed?.version!==1||!obj(parsed.records))throw Error();for(const [p,row] of Object.entries(parsed.records)){path(p);if(!Number.isSafeInteger(row?.ver)||row.ver<1||row.doc!==null&&!obj(row.doc))throw Error();safeValue(row.doc);}state=parsed;}catch{throw Error('Локальное приключение повреждено. Сохранение не перезаписано.');}}
  const listeners=new Set();let group=null;
  function get(p){path(p);const row=state.records[p];return {doc:row?.doc===null||!row?null:copy(row.doc),ver:row?.ver||0};}
  function query(p,filters=[],orders=[],limit=null){
   path(p,true);const prefix=p+'/';
   let rows=Object.entries(state.records).filter(([k,r])=>k.startsWith(prefix)&&!k.slice(prefix.length).includes('/')&&r.doc!==null&&filters.every(f=>match(r.doc,f))).map(([k,r])=>[k,copy(r.doc)]);
   if(orders.length)rows.sort((a,b)=>{for(const [key,direction] of orders){const x=field(a[1],key),y=field(b[1],key),r=x<y?-1:x>y?1:0;if(r)return direction==='desc'?-r:r;}return a[0].localeCompare(b[0]);});
   if(limit!==null){if(!Number.isSafeInteger(limit)||limit<0)throw Error('Некорректный лимит локального запроса.');rows=rows.slice(0,limit);}
   return rows;
  }
  function commit(ops,reads={}){
   if(!Array.isArray(ops)||ops.length>500||!obj(reads))throw Error('Некорректный пакет локальных операций.');
   for(const [p,ver] of Object.entries(reads)){if(get(p).ver!==ver)return false;}
   if(!ops.length)return true;
   const next=copy(state),changed=new Set(),stamp=now();
   for(const [op,a] of ops){
    const p=path(a.path),old=next.records[p],current=old?.doc,ver=(old?.ver||0)+1;
    let doc;
    if(op==='delete')doc=null;
    else if(op==='set'){if(!obj(a.data))throw Error('Ожидается локальный документ.');safeValue(a.data);doc=a.merge&&obj(current)?merge(copy(current),a.data,stamp):resolve(a.data,current,stamp);}
    else if(op==='update'){if(!obj(current)){const e=Error('Локальный документ не найден.');e.code='not-found';throw e;}if(!obj(a.data))throw Error('Ожидается локальное обновление.');safeValue(a.data);doc=copy(current);for(const [k,v] of Object.entries(a.data))updateField(doc,k,v,stamp);}
    else throw Error('Неизвестная локальная операция.');
    if(doc!==null){safeValue(doc);if(bytes(doc)>1048000)throw Error('Локальный документ превышает 1 МБ.');}
    next.records[p]={doc,ver};changed.add(p);
   }
   if(bytes(next)>maxBytes)throw Error('Локальное сохранение переполнено. Сохраните резервную копию.');
   if(!group)storage.setItem(key,JSON.stringify(next)); // quota/error: state not changed
   else for(const p of changed)group.changed.add(p);
   state=next;
   for(const fn of listeners)queueMicrotask(()=>{if(listeners.has(fn))fn([...changed]);});
   return true;
  }
  function subscribe(fn){if(typeof fn!=='function')throw Error('Некорректная подписка.');listeners.add(fn);return()=>listeners.delete(fn);}
  function exportData(){return copy(state);}
  // An automated turn may comprise several existing game transactions. Keep
  // all of them as one durable local checkpoint; a closed tab sees the last
  // complete turn rather than half an enemy action. Frames see interim state.
  function beginGroup(){if(group)throw Error('Локальный ход уже обрабатывается.');const token=Object.freeze({});group={token,before:state,changed:new Set()};return token;}
  function finishGroup(token){if(group?.token!==token)throw Error('Неверная локальная группа.');storage.setItem(key,JSON.stringify(state));group=null;}
  function abortGroup(token){if(group?.token!==token)return false;const changed=[...group.changed];state=group.before;group=null;for(const fn of listeners)queueMicrotask(()=>{if(listeners.has(fn))fn(changed);});return true;}
  return Object.freeze({get,query,commit,subscribe,exportData,beginGroup,finishGroup,abortGroup});
 }
 function namespace(storage,prefix){
  const keys=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k?.startsWith(prefix)).map(k=>k.slice(prefix.length));
  return Object.freeze({get length(){return keys().length;},key:i=>keys()[i]??null,getItem:k=>storage.getItem(prefix+String(k)),setItem:(k,v)=>storage.setItem(prefix+String(k),String(v)),removeItem:k=>storage.removeItem(prefix+String(k)),clear:()=>keys().forEach(k=>storage.removeItem(prefix+k))});
 }
 const api={create,namespace};root.MareLocalAdventureStore=Object.freeze(api);
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
