// Compact map-only source: IDs and descriptions are read from existing presets,
// never copy enemy/item data into the scene iframe.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');global.window=global;
require('../holds-data.js');require('../dungeon-presets-data.js');
const catalog=dungeonPresetsAuto.map(d=>{
 const notes=String(d.notes||'');
 const description=notes.split('\n')[0].toLowerCase();
 // Use the author's descriptions and explicit landscape/architecture facts.
 // Never copy adversary, reward or quest text into the player-facing catalog.
 const details=(description+' '+notes.split('\n').filter(l=>/^Особенности:/i.test(l)).join(' ')).toLowerCase();
 const tests={
   single:/один зал|одн[ау] комнат|единственн[аую] комнат|маленьк[аую] пещер|небольш[аую] пещер/,
   small:/небольш|маленьк|малые руины|один зал/,
   large:/крупн|огромн|обширн|больш[аоу]й зал|многоуровнев|две зоны|три зоны|четыре зоны/,
   water:/водоём|водоем|водопад|рек[аиу]|озер|пруд|канал|затопл|вод[аыой]/,
   waterfall:/водопад/,bridge:/мост|настил/,shaft:/шахт|руд[ауы]|жил[ыау]/,
   fort:/форт|крепост|оплот/,tower:/башн|вышк/,camp:/лагер|палатк/,cave:/пещер|грот/,
   prison:/тюрьм|камер[аы]|темниц/,forge:/кузниц|наковальн|верстак|плавиль/,
   altar:/алтар|святилищ|ритуальн/,wordwall:/слов[ао] сил|стен[аы] слов|стена крика/,
   statue:/стату|монумент/,gate:/ворот|решётк|решетк|заперт[аы]й проход/,
   stairs:/лестниц|ступен|верхн[ийе]|нижн[ийе]|уступ|возвышени/,
   puzzle:/головолом|когт[ья]|поворотн[ыые] колон|рычаг|пьедестал/,
   laboratory:/лаборатор|алхими|пентаграм/,secret:/тайн[аыой] проход|секретн[ыой] проход|потайн/,
   exit:/второй выход|задний выход|обратный путь|запасной выход|отдельный выход/,
   burial:/погребаль|саркофаг|гробниц|некропол/,icy:/ледян|лёд|ледник|снежн/,
   ship:/корабл|судно|палуб|трюм/,hut:/хижин|домик|дом|лачуга/,
   courtyard:/двор|внутренн[ийе] двор/,platform:/плато|площадк|платформ|возвышен/,
   lift:/подъёмник|подъемник|лифт/,cliff:/утёс|утес|скал[аые]|обрыв/,
   dwarven:/двемер|котельн|автоматон/,falmer:/фалмер/,
   grove:/рощ|дерев[оья]|лесн/,hearth:/кост[её]р|очаг|жаровн/,
 };
 const features=Object.keys(tests).filter(k=>tests[k].test(details));
 const words={'одна':1,'одно':1,'один':1,'две':2,'два':2,'три':3,'четыре':4,'пять':5,'шесть':6,'семь':7,'восемь':8};
 const n=details.match(/(\d+|одна|одно|один|две|два|три|четыре|пять|шесть|семь|восемь)\s*(?:зон|уровн|зал|комнат)/);
 return {features,sectionCount:n?Math.min(8,Number(n[1])||words[n[1]]||1):0,id:d.id,name:d.name,hold:d.hold,category:d.category,level:d.level||1,
   water:/водоём|водоем|водопад|рек[аиу]|озер|пруд|канал|затопл/.test(description),
   bridge:/мост|переход|настил/.test(description),
   tower:/башн|вышк/.test(description),
   cave:/пещер|грот/.test(description),
   ice:/ледян|лёд|ледник|снежн/.test(description),
   ash:/пепел|пепельн|вулкан/.test(description),
   outdoor:/снаружи|открыт|поляна|лагер|берег/.test(description),
   rooms:Math.max(0,Math.min(8,Number((description.match(/(\d+)\s*(?:зон|уровн|зал|комнат)/)||[])[1])||0))
 };
});
// City-local entrances do not occur in the wilderness preset list. Add
// independent tactical maps linked to the exact stable city point IDs.
const extras=[
 ['solitude-city','catacombs','Катакомбы Солитьюда','Солитьюд (Хаафингар)','Нордские руины'],
 ['falkreath-city','catacombs','Катакомбы Фолкрита','Фолкрит','Нордские руины'],
 ['whiterun-city','underforge','Нижняя кузница','Вайтран','Пещеры'],
 ['whiterun-city','dungeon','Тюрьма Драконьего предела','Вайтран','Форты'],
 ['riften-city','jail','Рифтен — Тюрьма','Рифт','Форты'],
 ['riften-canal','ratway','Крысиная нора','Рифт','Убежища'],
 ['riften-canal','flagon','Буйная фляга','Рифт','Убежища'],
 ['markarth-city','cidna','Шахта Сидна','Маркарт (Предел)','Шахты'],
 ['dawnstar-city','quicksilver','Ртутная шахта','Белый берег (Данстар)','Шахты'],
 ['dawnstar-city','iron-breaker','Железорудная шахта','Белый берег (Данстар)','Шахты'],
 ['winterhold-college','midden','Мидден','Винтерхолд','Нордские руины'],
 ['shors-stone-city','redbelly','Красная шахта','Рифт','Шахты'],
 ['darkwater-city','goldenrock','Шахта Золотая Скала','Истмарк (Виндхельм)','Шахты'],
 ['kynesgrove-city','steamscorch','Шахта Горячий Пар','Истмарк (Виндхельм)','Шахты'],
 ['left-hand-mine-city','left-hand','Шахта Левая Рука','Маркарт (Предел)','Шахты','local-karthwasten-city-left-hand'],
 ['karthwasten-city','fenn-gulch','Шахта Фенс-Галч','Маркарт (Предел)','Шахты'],
 ['karthwasten-city','sanuarach','Шахта Сануарах','Маркарт (Предел)','Шахты'],
 ['mor-khazgur-city','mine','Шахта Мор Казгура','Маркарт (Предел)','Шахты'],
 ['raven-rock-city','morvayn-tomb','Родовая гробница Морвейна','Схолстейм','Нордские руины'],
 ['raven-rock-city','ulen-tomb','Родовая гробница Улена','Схолстейм','Нордские руины'],
 ['raven-rock-city','prison','Тюрьма Бастиона','Схолстейм','Форты'],
 ['raven-rock-city','mine','Шахта Вороньей Скалы','Схолстейм','Шахты']
];
for(const [scene,point,name,hold,category,stableId] of extras)catalog.push({id:stableId||'local-'+scene+'-'+point,name,hold,category,level:1,citySceneId:scene,pointId:point,water:/Крысиная|фляга/.test(name)});
fs.writeFileSync(path.join(root,'world-map-catalog.js'),'// Generated by tools/build-world-map-catalog.js; names and features from existing source.\nwindow.MareWorldMapCatalog='+JSON.stringify(catalog)+';\n');
console.log(catalog.length);
