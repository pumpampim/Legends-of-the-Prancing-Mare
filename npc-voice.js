(function(){
 'use strict';
 const pref='mare-npc-voice-enabled',normal=s=>String(s??'').trim().replace(/\s+/g,' ');
 const root=()=>document.getElementById('scene-npc-voice'),status=()=>document.getElementById('scene-npc-voice-status'),toggle=()=>document.getElementById('scene-npc-voice-toggle'),replay=()=>document.getElementById('scene-npc-voice-replay');
 let enabled=false,current=null,playing=null;
 try{enabled=localStorage.getItem(pref)==='1';}catch{}
 function find(npcId,text){
  if(!/^npc-[a-z0-9-]+$/.test(String(npcId)))return null;
  const rows=window.MareNpcVoiceClips?.[npcId];
  if(!Array.isArray(rows)||!normal(text))return null;
  return rows.find(c=>normal(c?.text)===normal(text)&&/^img\/npc-voices\/[a-z0-9-]+\.(ogg|mp3|wav|webm)$/.test(c?.file))||null;
 }
 function update(message=''){
  if(!root())return;
  root().hidden=!current;toggle().textContent=enabled?'Выключить озвучку':'Включить озвучку';toggle().setAttribute('aria-pressed',String(enabled));replay().hidden=!enabled||!current;status().textContent=message;
 }
 function stop(){
  const previous=playing;playing=null;
  if(previous){previous.onended=null;previous.onerror=null;try{previous.pause();previous.removeAttribute('src');previous.load();}catch{}}
 }
 function clear(){stop();current=null;update();}
 function play(){
  stop();if(!current||!enabled)return;
  const clip=current,a=new Audio();playing=a;a.preload='none';a.src=clip.file;
  a.onended=()=>{if(playing===a){playing=null;update('');}};
  a.onerror=()=>{if(playing===a){stop();update('Звук недоступен. Текст остаётся в диалоге.');}};
  update('Воспроизведение…');
  try{Promise.resolve(a.play()).catch(()=>{if(playing===a){stop();update('Нажмите «Повторить реплику», чтобы начать звук.');}});}catch{if(playing===a){stop();update('Звук недоступен. Текст остаётся в диалоге.');}}
 }
 function show(npcId,text){
  clear();current=find(npcId,text);update();if(current&&enabled)play();
 }
 function setEnabled(value){
  enabled=!!value;try{localStorage.setItem(pref,enabled?'1':'0');}catch{}
  if(enabled)play();else{stop();update();}
 }
 toggle()?.addEventListener('click',()=>setEnabled(!enabled));
 replay()?.addEventListener('click',play);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();update();}});
 window.addEventListener('pagehide',clear);
 window.MareNpcVoice={find,show,stop,clear,setEnabled};
})();
