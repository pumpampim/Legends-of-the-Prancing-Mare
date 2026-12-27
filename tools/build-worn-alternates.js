'use strict';
// Static registry of independently authored, registered armor surfaces.
// Keep measurements in source JSON; browser never fetches registration files.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),art=path.join(__dirname,'art'),manifest=JSON.parse(fs.readFileSync(path.join(art,'worn-alternates-manifest.json'),'utf8')),out={};
for(const entry of manifest){
 const source=JSON.parse(fs.readFileSync(path.join(art,entry.registration),'utf8'));let record=source;
 if(entry.record)for(const key of entry.record.split('.'))record=record[key];
 const {race,material}=entry,variantKey=entry.key||record.variantKey||material,armorType=record.armorType||null,armor=record.armor||{href:'img/scenes/actors/worn/'+race+'-'+material+'-poses.webp',width:record.width,height:record.height},register=record.register;
 if(!/^[a-z-]+$/.test(race)||!/^[a-z-]+$/.test(material)||!/^[a-z-]+$/.test(variantKey)||armorType&&!['Тяжёлая','Лёгкая'].includes(armorType)||!armor||!/^img\/scenes\/actors\/worn\/[a-z-]+\.webp$/.test(armor.href)||!fs.existsSync(path.join(root,armor.href))||!Number.isInteger(armor.width)||!Number.isInteger(armor.height))throw Error('Invalid authored alternate '+race+'/'+material);
 for(const sex of ['male','female'])if(!Array.isArray(register?.[race+'-'+sex])||register[race+'-'+sex].length!==4||register[race+'-'+sex].some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||v[0]<=0))throw Error('Invalid frame transforms '+race+'/'+material+'/'+sex);
 const requiredHalfWidth=record.headMask?.requiredHalfWidth||record.headW,headMask=requiredHalfWidth?{requiredHalfWidth,...(record.headMask?.lowerHalfWidth?{lowerHalfWidth:record.headMask.lowerHalfWidth}:{}),...(record.headMask?.suggestedHeight?{suggestedHeight:record.headMask.suggestedHeight}:{})}:undefined;
 const gloveCutlines=record.gloveCutlines||(entry.gloveOverrideKey?source[entry.gloveOverrideKey]:null);
 const group=out[race]??={};
 if(group[variantKey])throw Error('Duplicate alternate '+race+'/'+variantKey);
 group[variantKey]={armor,register,...(variantKey!==material||armorType?{material}:{}),...(armorType?{armorType}:{}),...(headMask?{headMask}:{}),...(gloveCutlines?{gloveCutlines}:{}),...(record.bootMasks?{bootMasks:record.bootMasks}:{}),...(record.cropRects?{cropRects:record.cropRects}:{}),...(record.headCutlines?{headCutlines:record.headCutlines}:{})};
}
const extensions={};
for(const file of JSON.parse(fs.readFileSync(path.join(art,'worn-extensions-manifest.json'),'utf8'))){
 const x=JSON.parse(fs.readFileSync(path.join(art,file),'utf8')),race=x.race,family=x.family,group=extensions[race]??={};
 if(!/^[a-z-]+$/.test(race)||group[family]||!['extended','long','close'].includes(family)||!/^[a-z-]+$/.test(x.material)||x.strictArmorType&&!['Тяжёлая','Лёгкая'].includes(x.strictArmorType))throw Error('Invalid authored extra pose pack '+race+'/'+family);
 for(const img of [x.armor,x.base])if(!img||!/^img\/scenes\/actors\/worn\/[a-z-]+\.webp$/.test(img.href)||!fs.existsSync(path.join(root,img.href))||!Number.isInteger(img.width)||img.width<4||!Number.isInteger(img.height)||img.height<2)throw Error('Invalid extra-pose source '+race+'/'+family);
 for(const sex of ['male','female']){
  const frames=x.frames?.[race+'-'+sex];
  if(!Array.isArray(frames)||frames.length!==4||frames.some(f=>![f.head,f.headW,f.headY,f.dx,f.dy].every(Number.isFinite)||f.headW<=0||f.headY<=0||typeof f.glove!=='string'||!f.glove||f.baseScale!=null&&(!Number.isFinite(f.baseScale)||f.baseScale<=0)))throw Error('Invalid extra-pose anatomical frames '+race+'/'+family+'/'+sex);
  for(const f of frames)for(const [kind,rect] of Object.entries(f.cropRects||{})){
   const img=kind==='armor'?x.armor:kind==='base'?x.base:null;
   if(!img||![rect.x,rect.y,rect.width,rect.height].every(Number.isFinite)||rect.x<0||rect.y<0||rect.width<=0||rect.height<=0||rect.x+rect.width>img.width||rect.y+rect.height>img.height)throw Error('Invalid extra-pose crop '+race+'/'+family+'/'+sex);
  }
 }
 if(x.mixedUnsupportedPoses&&(!Array.isArray(x.mixedUnsupportedPoses)||x.mixedUnsupportedPoses.some(p=>!['spear-shield','pike','warhammer','crossbow','axe-shield','dagger','dual-daggers','battleaxe'].includes(p))))throw Error('Invalid mixed pose guards '+race);
 group[family]={material:x.material,...(x.strictArmorType?{strictArmorType:x.strictArmorType}:{}),...(x.mixedUnsupportedPoses?{mixedUnsupportedPoses:x.mixedUnsupportedPoses}:{}),source:{armor:x.armor,base:x.base},frames:x.frames};
}
for(const [race,group] of Object.entries(extensions)){if(group.long&&!group.extended&&race!=='nord')throw Error('Long poses need extended poses first: '+race);if(group.close&&!group.long&&race!=='nord')throw Error('Close poses need long poses first: '+race);}
const dest=path.join(root,'actor-worn-alternates.js'),text='/* Generated wearable alternate atlas registry; run npm run build:worn-alternates. */\nwindow.MareWornArmorAlternates='+JSON.stringify(out,null,1)+';\nwindow.MareWornPoseExtensions='+JSON.stringify(extensions,null,1)+';\n';
if(process.argv.includes('--check')){if(!fs.existsSync(dest)||fs.readFileSync(dest,'utf8')!==text){console.error('Run npm run build:worn-alternates');process.exitCode=1;}}
else fs.writeFileSync(dest,text);
