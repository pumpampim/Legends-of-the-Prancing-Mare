// Desktop-only presentation mockups. No network, sheet mutations, casting,
// inventory operations, messages or quest actions.
(function(){
 const $=id=>document.getElementById(id),panel=$('scene-look-panel'),body=$('scene-look-content'),title=$('scene-look-title');
 if(!panel||!body||!title)return;
 const media=matchMedia('(min-width:761px)'),buttons=Array.from(document.querySelectorAll('.actionbar button[data-action]')).filter(b=>b.dataset.action!=='character');
 let active=null;
 const names={inventory:'Инвентарь',spells:'Книга заклинаний',favorites:'Избранные заклинания',attack:'Атака',social:'Общение',quests:'Журнал заданий'};
 const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text)a.textContent=text;return a;};
 function icon(name){const im=el('img','look-icon');im.src='img/ui/'+name+'.webp';im.alt='';return im;}
 function section(name,desc){const a=el('section','look-section');a.append(el('h3','',name));if(desc)a.append(el('p','muted',desc));return a;}
 function row(parent,ic,name,subtitle,tail){const a=el('div','look-row'),mid=el('div','look-row-body');mid.append(el('strong','',name),el('small','',subtitle));a.append(icon(ic),mid,el('b','look-tail',tail));parent.append(a);}
 function tabs(parent,labels,render){const head=el('div','look-tabs'),content=el('div','look-tab-body');parent.append(head,content);
  labels.forEach((label,i)=>{const b=el('button','',label);b.type='button';b.setAttribute('aria-pressed',String(i===0));b.onclick=()=>{for(const t of head.children)t.setAttribute('aria-pressed',String(t===b));content.replaceChildren();render(i,content);};head.append(b);});render(0,content);
 }
 const spells=[['flame','Пламя','Разрушение'],['heart','Лечение','Восстановление'],['shield','Дубовая плоть','Изменение'],['moon','Приглушение шагов','Иллюзия'],['fang','Призыв фамильяра','Колдовство']];
 function book(root,favorites=false){const a=section(favorites?'Быстрый доступ':'Гримуар','Пример списка, эффекты и текущая стоимость появятся после подключения книги.');a.classList.add('look-book');
  const school=favorites?['Избранное']:['Все','Разрушение','Восстановление','Изменение','Иллюзия','Колдовство','Ветви судьбы'];
  tabs(a,school,(i,c)=>{
    const selected=i===0?spells:spells.filter(s=>s[2]===school[i]);
    if(!selected.length)c.append(el('p','muted','Место для особых заклинаний и ветвей судьбы.'));
    for(const [im,name,kind] of selected)row(c,im,name,kind+' · описание эффекта','МП —');
  });root.append(a);
 }
 function inventory(root){const a=section('Сумка путника','Оформление инвентаря и подсумка. Показаны примерные предметы, не реальная выдача.');a.classList.add('look-inventory');
  tabs(a,['Инвентарь','Подсумок'],(i,c)=>{const bar=el('div','look-column-head');bar.append(el('span','','Предмет'),el('span','','Вес · число'));c.append(bar);for(const r of (i===0?[['sword','Железный меч','Оружие'],['shield','Щит','Снаряжение'],['bread','Хлеб','Провизия'],['gem','Камни душ','Материалы']]:[['potion','Зелье','Расходуемое'],['flame','Факел','Походное'],['scroll','Свиток','Магия']]))row(c,...r,'—');});root.append(a);
 }
 function social(root){const a=section('Связь с группой','Календарь, сообщения партии и шёпот мастера.');
  tabs(a,['Календарь','Группа','Шёпот'],(i,c)=>{if(i===0){c.append(el('p','look-note','Общее время: '+($('scene-clock')?.textContent||'День')),el('p','muted','Здесь будут дата, ближайшие праздники и события.'));}else{c.append(el('p','muted','Зона переписки. Отправка появится на следующем этапе.'));const input=el('textarea','look-compose');input.placeholder='Написать сообщение…';input.disabled=true;c.append(input);}});root.append(a);
 }
 function attack(root){const a=section('Подготовка атаки','Визуальная панель выбора цели и типа атаки. Не совершает бросок.');row(a,'swords','Обычная атака','Цель · дальность · модификатор','—');row(a,'burst','Силовая атака','Дополнительные условия','—');const b=el('button','look-confirm','Подтвердить атаку');b.disabled=true;a.append(b);root.append(a);}
 function quests(root){const a=section('Журнал приключений','Место для активных заданий, заказов жителей и завершённых историй.');tabs(a,['Активные','Заказы','Завершённые'],(i,c)=>{row(c,'scroll',['Задание мастера','Заказ жителя','Завершённая история'][i],'Пример карточки · без реального задания','—');});root.append(a);}
 function show(id){if(!media.matches||!names[id])return;if(active===id){close();return;}const char=$('scene-character');if(char&&!char.hidden){char.hidden=true;$('scene-character-btn').setAttribute('aria-expanded','false');}active=id;title.textContent=names[id];body.replaceChildren();
   if(id==='spells'||id==='favorites')book(body,id==='favorites');else if(id==='inventory')inventory(body);else if(id==='social')social(body);else if(id==='attack')attack(body);else quests(body);
   panel.hidden=false;for(const b of buttons)b.setAttribute('aria-expanded',String(b.dataset.action===id));$('scene-look-close').focus({preventScroll:true});
 }
 function close(focus=true){const id=active;active=null;panel.hidden=true;for(const b of buttons)b.setAttribute('aria-expanded','false');if(focus)buttons.find(b=>b.dataset.action===id)?.focus({preventScroll:true});}
 function enable(){for(const b of buttons){b.disabled=!media.matches;b.title=media.matches?'Визуальный прототип панели':'Будущий этап';b.setAttribute('aria-controls','scene-look-panel');}if(!media.matches)close(false);}
 buttons.forEach(b=>b.addEventListener('click',()=>show(b.dataset.action)));$('scene-look-close').addEventListener('click',()=>close());media.addEventListener('change',enable);enable();
 window.MareSceneLook={close,isOpen:()=>!panel.hidden};
})();
