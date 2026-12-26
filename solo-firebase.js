/* Scoped compatibility bridge for the dedicated local adventure host.
 * Normal index.html/gm.html never replace the real Firebase SDK.
 * Every local document operation is delegated to the host-owned store;
 * this code does not perform any network requests or use credentials.
 */
(function(){
 'use strict';
 const params=new URLSearchParams(location.search),role=params.get('mareSoloRole'),nonce=params.get('mareSoloNonce');
 if(!role&&!nonce)return;
 window.MareSoloRequested=true;
 document.documentElement.dataset.soloEmbedded="true";
 let context=null;
 try{
  if(parent!==window&&['player','master'].includes(role)&&/^[a-zA-Z0-9-]{16,100}$/.test(nonce||'')&&location.origin===parent.location.origin)
   context=parent.MareSoloHost?.claim(window,role,nonce)||null;
 }catch{}
 if(!context){
  // A direct or forged local-role URL must not read/write the ordinary hero
  // even if the ordinary offline UI later initializes.
  const isolated=()=>{const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(String(k))??null,setItem:(k,v)=>m.set(String(k),String(v)),removeItem:k=>m.delete(String(k)),clear:()=>m.clear()};};
  try{Object.defineProperty(window,'localStorage',{configurable:true,value:isolated()});Object.defineProperty(window,'sessionStorage',{configurable:true,value:isolated()});}catch{}
  return; // firebase-config also refuses cloud initialization
 }
 const store=context.store;
 try{
  Object.defineProperty(window,'localStorage',{configurable:true,value:context.localStorage});
  Object.defineProperty(window,'sessionStorage',{configurable:true,value:context.sessionStorage});
 }catch{return;}
 const metadata=Object.freeze({fromCache:false,hasPendingWrites:false});
 const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 const newId=()=>crypto.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+Math.random().toString(36).slice(2);
 function FV(kind,vals,n){this.kind=kind;this.vals=vals;this.n=n;}
 function encode(v,key){
  // The actual sheet uses Infinity for never-expiring effects. Its own
  // loader restores the JSON null sentinel to Infinity; preserve that
  // meaning without letting an invalid number enter local storage.
  if(v===Infinity&&key==='turnsRemaining')return null;
  if(v instanceof FV){const field={__fv:v.kind};if(v.vals!==undefined)field.vals=v.vals.map(x=>encode(x));if(v.n!==undefined)field.n=v.n;return field;}
  if(v===undefined)throw Error('Undefined в локальном документе.');
  if(Array.isArray(v))return v.map(x=>encode(x));
  if(v instanceof Date)return {__ts:v.getTime()};
  if(v&&typeof v==='object'){const out=Object.create(null);for(const [k,x] of Object.entries(v))out[k]=encode(x,k);return out;}
  return v;
 }
 function decode(v){
  if(Array.isArray(v))return v.map(decode);
  if(v&&typeof v==='object'){
   if(Object.hasOwn(v,'__ts')&&Number.isFinite(v.__ts)){const ms=v.__ts;return {seconds:Math.floor(ms/1000),nanoseconds:0,toMillis:()=>ms,toDate:()=>new Date(ms)};}
   const out={};for(const [k,x] of Object.entries(v))out[k]=decode(x);return out;
  }return v;
 }
 function valAt(row,key){return key.split('.').reduce((x,k)=>x&&typeof x==='object'?x[k]:undefined,row);}
 function snap(path,row){
  const exists=row!==null;return {id:path.split('/').pop(),exists,ref:new DocRef(path),metadata,data:()=>exists?decode(row):undefined,get:key=>exists?decode(valAt(row,key)):undefined};
 }
 function argumentsForSnapshot(a,b,c){return typeof a==='function'?[a,b]:[b,c];}
 function watch(read,affected,fn,onError){
  let active=true;const emit=()=>{if(!active)return;try{fn(read());}catch(e){if(onError)onError(e);else console.error('Ошибка локальной подписки:',e);}};
  const unsub=store.subscribe(paths=>{if(paths.some(affected))emit();});queueMicrotask(emit);return()=>{active=false;unsub();};
 }
 function DocRef(path){this.path=path;this.id=path.split('/').pop();}
 DocRef.prototype.get=async function(){return snap(this.path,store.get(this.path).doc);};
 DocRef.prototype.set=async function(data,opts){store.commit([['set',{path:this.path,data:encode(data),merge:!!opts?.merge}]]);};
 DocRef.prototype.update=async function(data,value){store.commit([['update',{path:this.path,data:encode(typeof data==='string'?{[data]:value}:data)}]]);};
 DocRef.prototype.delete=async function(){store.commit([['delete',{path:this.path}]]);};
 DocRef.prototype.collection=function(c){return new Query(this.path+'/'+c);};
 DocRef.prototype.onSnapshot=function(a,b,c){const [fn,error]=argumentsForSnapshot(a,b,c);return watch(()=>snap(this.path,store.get(this.path).doc),p=>p===this.path,fn,error);};
 function Query(path,filters=[],orders=[],max=null){Object.assign(this,{path,filters,orders,max,id:path.split('/').pop()});}
 Query.prototype.doc=function(id=newId()){return new DocRef(this.path+'/'+id);};
 Query.prototype.where=function(k,op,v){return new Query(this.path,[...this.filters,[k,op,encode(v)]],this.orders,this.max);};
 Query.prototype.orderBy=function(k,d='asc'){return new Query(this.path,this.filters,[...this.orders,[k,d]],this.max);};
 Query.prototype.limit=function(n){return new Query(this.path,this.filters,this.orders,n);};
 Query.prototype.add=async function(data){const ref=this.doc();await ref.set(data);return ref;};
 Query.prototype.read=function(){const docs=store.query(this.path,this.filters,this.orders,this.max).map(([p,row])=>snap(p,row));return {docs,size:docs.length,empty:!docs.length,forEach:fn=>docs.forEach(fn),metadata};};
 Query.prototype.get=async function(){return this.read();};
 Query.prototype.onSnapshot=function(a,b,c){const [fn,error]=argumentsForSnapshot(a,b,c),pre=this.path+'/';return watch(()=>this.read(),p=>p.startsWith(pre)&&!p.slice(pre.length).includes('/'),fn,error);};
 const op=(kind,ref,data,opts)=>[kind,{path:ref.path,...(kind==='delete'?{}:{data:encode(data)}),...(kind==='set'?{merge:!!opts?.merge}:{})}];
 const db={
  collection:p=>new Query(p),doc:p=>new DocRef(p),
  runTransaction:async fn=>{
   for(let attempt=0;attempt<5;attempt++){
    if(attempt)await new Promise(r=>setTimeout(r,25*2**attempt));
    const ops=[],reads=Object.create(null);
    const tx={get:async ref=>{if(ops.length)throw Error('Локальная транзакция: чтение после записи.');const r=store.get(ref.path);reads[ref.path]=r.ver;return snap(ref.path,r.doc);},
     set(ref,data,opts){ops.push(op('set',ref,data,opts));return tx;},update(ref,data,v){ops.push(op('update',ref,typeof data==='string'?{[data]:v}:data));return tx;},delete(ref){ops.push(op('delete',ref));return tx;}};
    const result=await fn(tx);if(store.commit(ops,reads))return result;
   }
   const e=Error('transaction contention');e.code='aborted';throw e;
  },
  batch(){const ops=[];const b={set(ref,data,opts){ops.push(op('set',ref,data,opts));return b;},update(ref,data,v){ops.push(op('update',ref,typeof data==='string'?{[data]:v}:data));return b;},delete(ref){ops.push(op('delete',ref));return b;},commit:async()=>{store.commit(ops);}};return b;},
  waitForPendingWrites:async()=>{},enablePersistence:async()=>{},settings(){},
 };
 const firestore=()=>db;
 firestore.FieldValue={arrayUnion:(...v)=>new FV('arrayUnion',v),arrayRemove:(...v)=>new FV('arrayRemove',v),increment:n=>new FV('increment',undefined,n),delete:()=>new FV('delete'),serverTimestamp:()=>new FV('serverTimestamp')};
 firestore.Timestamp={fromMillis:ms=>({__ts:ms}),now:()=>({__ts:Date.now()})};
 const user=Object.freeze({uid:context.uid,displayName:context.name,email:null,isAnonymous:true});
 let authCallbacks=new Set();
 const notCloud=()=>Promise.reject(Error('В локальном приключении аккаунт не требуется.'));
 const auth={currentUser:user,onAuthStateChanged(fn){authCallbacks.add(fn);queueMicrotask(()=>{if(authCallbacks.has(fn))fn(auth.currentUser);});return()=>authCallbacks.delete(fn);},setPersistence:async()=>{},signInWithEmailAndPassword:notCloud,createUserWithEmailAndPassword:notCloud,signInWithPopup:notCloud,signOut:async()=>{auth.currentUser=null;for(const cb of authCallbacks)cb(null);}};
 const authFn=()=>auth;authFn.Auth={Persistence:{LOCAL:'local',SESSION:'session',NONE:'none'}};authFn.GoogleAuthProvider=function(){};
 window.firebase={initializeApp:()=>({}),apps:[],auth:authFn,firestore};
 window.MareSoloActive=true;
})();
