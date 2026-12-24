const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2,p3],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'},{uid:'p3',name:'Фрейя',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2,p3])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  for(const p of [p1,p2,p3]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').locator('#scene-city-enter').click();await p.frameLocator('#scene-frame').locator('[data-action=social]').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),f3=p3.frameLocator('#scene-frame');
  const tab=(f,name)=>f.getByRole('button',{name,exact:true}).click();
  const input=f=>f.getByRole('textbox',{name:'Текст сообщения'});
  const send=async(f,text)=>{await input(f).fill(text);await f.getByRole('button',{name:'Отправить',exact:true}).click();await f.locator('#scene-look-status').filter({hasText:'Сообщение отправлено'}).waitFor();await input(f).waitFor();};
  for(const f of [f1,f2,f3])await tab(f,'Группа');
  await input(f1).fill('Черновик Бьорна');await input(f1).focus();
  await send(f2,'Группа: привет путникам');
  await S.until('ooc saved',()=>party().oocChat?.some(m=>m.author==='Астрид'&&m.text==='Группа: привет путникам'));
  await f1.locator('.scene-chat-history').getByText('Группа: привет путникам',{exact:true}).waitFor();
  assert.equal(await input(f1).inputValue(),'Черновик Бьорна');
  assert.equal(await input(f1).evaluate(i=>document.activeElement===i),true);
  await send(f1,'<b>Буквальный текст</b>');
  await f2.locator('.scene-chat-history').getByText('<b>Буквальный текст</b>',{exact:true}).waitFor();
  assert.equal(await f2.locator('.scene-chat-history b').count(),0);
  await S.until('public chat exact',()=>party().oocChat?.filter(m=>m.text==='<b>Буквальный текст</b>').length===1);
  assert.equal(await input(f1).inputValue(),'');
  await tab(f1,'Журнал');await send(f1,'Проверка журнала без атаки');
  await S.until('combat log',()=>party().combatLog?.some(m=>m.text==='Проверка журнала без атаки'));
  assert.ok(!party().oocChat.some(m=>m.text==='Проверка журнала без атаки'));

  // Existing master inbox and reply path; only addressed records enter the iframe.
  await tab(f1,'Мастеру');await send(f1,'Только мастер 7391');
  await S.until('gm whisper',()=>party().whispers?.some(m=>m.fromUid==='p1'&&m.text==='Только мастер 7391'));
  await gm.evaluate(()=>{document.getElementById('gm-whisper-target').value='p1';document.getElementById('gm-whisper-input').value='Ответ только Бьорну 7392';sendGmWhisper();});
  await f1.locator('.scene-chat-history').getByText('Ответ только Бьорну 7392',{exact:true}).waitFor();
  await tab(f2,'Мастеру');await tab(f3,'Мастеру');
  assert.doesNotMatch(await f2.locator('.scene-chat-history').textContent(),/7391|7392/);
  assert.doesNotMatch(await f3.locator('.scene-chat-history').textContent(),/7391|7392/);
  await f1.getByRole('button',{name:'Отметить прочитанным'}).click();await f1.locator('#scene-look-status').filter({hasText:'Отмечено прочитанным'}).waitFor();

  // An explicit player recipient: neither other player nor public channels acquire it.
  await tab(f1,'Игроку');await f1.getByLabel('Собеседник').selectOption('p2');await send(f1,'Только Астрид 7393');
  await S.until('peer channel',()=>party().playerWhispers?.some(m=>m.fromUid==='p1'&&m.toUid==='p2'&&m.text==='Только Астрид 7393'));
  await tab(f2,'Игроку');await f2.getByLabel('Собеседник').selectOption('p1');
  await f2.locator('.scene-chat-history').getByText('Только Астрид 7393',{exact:true}).waitFor();
  await tab(f3,'Игроку');assert.doesNotMatch(await f3.locator('.scene-chat-history').textContent(),/7393/);
  const nobody=await p3.evaluate(()=>JSON.stringify(MareSceneSheetActions.socialProject()));
  assert.doesNotMatch(nobody,/7391|7392|7393/);
  const invalid=await p1.evaluate(async()=>{const v=CloudSync.sceneSnapshot(),context=MareSceneSheetActions.context(v);try{await MareSceneSheetActions.execute({action:'socialSend',context,channel:'peer',toUid:'missing',message:'do not send'},v,()=>{});return false;}catch(e){return /Адресат/.test(e.message);}});
  assert.equal(invalid,true);assert.equal(party().playerWhispers.filter(m=>m.text==='Только Астрид 7393').length,1);
  await p2.setViewportSize({width:390,height:844});assert.equal(await f2.locator('body').evaluate(()=>document.documentElement.scrollWidth),390);
  await p2.screenshot({path:path.join(__dirname,'out','social52-mobile.png')});
  await p1.screenshot({path:path.join(__dirname,'out','social52-pc.png')});
  // Conversation may continue while another hero has the battle turn.
  for(const p of [p1,p2,p3])await p.locator('#scene-close').click();
  await gm.evaluate(()=>GmGrid.disableScene());await S.until('town closed',()=>!party().sceneControl?.enabled);
  await S.gmAddEnemy(gm,'Волк');await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('battle',()=>party().sceneControl?.enabled&&party().grid);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('deployed',()=>party().grid.tokens.p_p1&&party().grid.tokens.p_p2);
  await gm.evaluate(()=>GmGrid.setSceneActor('p2'));await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos&&CloudSync.sceneSnapshot()?.canMove===false&&inCombatNow());
  const marks=await p1.evaluate(()=>JSON.stringify(combatMarks)),tick=party().sessionTickCounter;
  await p1.locator('#scene-entry').click();if(!await f1.locator('#scene-look-panel').isVisible())await f1.locator('[data-action=social]').click();await tab(f1,'Группа');await send(f1,'Разговор на чужом ходу');
  await S.until('chat during other turn',()=>party().oocChat?.some(m=>m.text==='Разговор на чужом ходу'));
  assert.equal(await p1.evaluate(()=>JSON.stringify(combatMarks)),marks);assert.equal(party().sessionTickCounter,tick);
  assert.equal(await p1.evaluate(async()=>{const v=CloudSync.sceneSnapshot(),context={...MareSceneSheetActions.context(v),sessionKey:'other-session'};try{await MareSceneSheetActions.execute({action:'socialSend',context,channel:'group',message:'do not send'},v,()=>{});return false;}catch(e){return /Сессия изменилась/.test(e.message);}}),true);
  assert.deepEqual(H.issues,[]);
  console.log('PASS three actual participants, group chat, combat log, existing GM reply, scoped friend whispers, draft focus, literal text, invalid recipient rejected and mobile width');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
