/* NPC local-time schedule and GM overrides. Pure calculations: no clock
 * writes, no automatic quest/commerce action, and explicitly labelled approximate local routines. */
(function(){
 'use strict';
 const C=()=>window.MareNpcCatalog,G=()=>window.GridCore;
 const hours=(a,b,label='Работает')=>({from:Math.round(a*60)%1440,to:Math.round(b*60)%1440,label});
 const split=(pairs,label)=>({...hours(...pairs[0],label),intervals:pairs.map(p=>hours(...p,label))});
 // Explicit intervals supported by the existing holds-data biographies.
 // Approximate source descriptions are labelled as such, not universal rules.
 const defaults={
  'npc-4bfef109ad68':hours(8,20,'Торгует (примерно)'),
  'npc-5e1d99a6051b':hours(8,20,'Торгует (примерно)'),
  'npc-f0682f06cb84':hours(9,15,'На рынке'),
  'npc-fa6434c5a44e':hours(6,20,'Принимает в тронном зале'),
  'npc-0bb5e975c1e7':hours(6,20,'Работает у горна и прилавка'),
  'npc-3f07fc88fb0b':hours(8,19,'Торгует'),
  'npc-64ed4d2f7db0':hours(5,20,'Проповедует'),
  'npc-cc5a713cb975':hours(8,18,'Торгует'),
  'npc-c55e755d030e':hours(8,20,'Работает на конюшнях'),
  'npc-95eb4d5fca98-fianna':hours(8,20,'Работает во дворце'),
  'npc-95eb4d5fca98-gerda':hours(8,20,'Работает во дворце'),
  'npc-4305c1613c24':hours(7,19,'Работает'),
  'npc-aa699c664579':hours(8,20,'Работает в кузнице'),
  'npc-17eb21ff5949':hours(8,20,'Работает на ферме'),
  'npc-a5b0eeab2057':hours(7,18,'Работает в шахте'),
  'npc-950b636d6d05':hours(6,18,'Работает в шахте'),
  'npc-9aabc2bdad56':hours(6,18,'Работает в шахте'),
  'npc-1983e2d89a62':hours(7,20,'Работает на лесопилке'),
  'npc-0a4f13c7b35e':hours(6,18,'Работает на ферме'),
  'npc-a6eafe56cb50':hours(16,1,'Работает в таверне'),
  'npc-af925afa3c0f':hours(8,20,'Работает у кузницы'),
  'npc-4e28a20dd53e':hours(6,22,'Принимает при дворе (примерно)'),
  'npc-77797afa0779':hours(0,0,'Работает круглосуточно'),
  'npc-3a54703b2516':hours(8,20,'Тренирует солдат'),
  'npc-5cd57bdda662':hours(8,22,'Работает в кузнице'),
  'npc-11a5c2f68360':hours(8,18,'Торгует'),
  'npc-78926246d5b6':hours(8,20,'Работает в тюрьме'),
  'npc-e596b59af79f':hours(10,18,'Работает на ферме'),
  'npc-9583a4cfecca':hours(9,20,'Работает в таверне'),
  // Falkreath: explicit shop opening/closing in holds-data.
  'npc-6349028c293d':hours(8,20,'Торгует в лавке'),
  'npc-00353f854ba2':hours(8,20,'Торгует в Серых соснах'),
  'npc-18ae89df98ef':hours(7,12,'Рубит дрова'),
  // Riften: explicit working shifts; approximate where the text says so.
  'npc-d90ae24e799d':hours(9,17,'Учится у Элгрима'),
  'npc-05845840cda7':hours(6,0,'Работает у кузницы (с перерывами)'),
  'npc-0b346a7fcbae':hours(8,20,'Работает в кузнице'),
  'npc-af44f141efbf':hours(11,17,'У прилавка'),
  'npc-07ddf1c489fe':split([[7,14],[18,19]],'Работает за стойкой'),
  'npc-ec8cb6c79c85':hours(6,19,'Торгует (примерно)'),
  // Solitude: exact or explicitly approximate shop and workplace shifts.
  'npc-8f7af720dcfd':hours(4,22,'На кухне коллегии'),
  'npc-ad120ee02b1d':split([[4,12],[14,18]],'В коллегии'),
  'npc-7aa07cf210d6':split([[9,14],[17,0]],'Служит в храме'),
  'npc-feab70b0d8e6':hours(6,18,'Ухаживает за святилищами'),
  'npc-33248366b55d':hours(20,12,'В Зале мёртвых (примерно)'),
  'npc-c407d1a4ded8':hours(8,20,'Торгует (примерно)'),
  'npc-cb5b54948b28':hours(8,20,'Работает в кузнице'),
  'npc-ea557d344a36':hours(8,20,'У прилавка (примерно)'),
  'npc-628d3c16da27':hours(6,20,'Торгует рыбой (примерно)'),
  'npc-14dfc9b7f052':hours(8,20,'Работает у склада'),
  'npc-2952d0276ac5':hours(6,20,'Торгует на рынке'),
  'npc-5563cfbd485b':hours(6,20,'Торгует (примерно)'),
  'npc-fdd1245d0df3':hours(8,0,'Работает на лесопилке (с перерывами)'),
  'npc-31285a8a49e4':hours(6,22,'Работает на ферме'),
  'npc-0f9f0fa3c407':hours(9,20,'Работает на ферме (примерно)'),
  'npc-b29a067d4bd7':hours(8,20,'Ухаживает за лошадьми и огородом'),
  // Mor Khazgur now has its own exterior; these shifts are directly
  // documented in the source biographies.
  'npc-e39add7ef66b':hours(8,20,'Торгует и работает (примерно)'),
  'npc-6c63c4af21e3':hours(8,20,'Работает у кузницы'),
  'npc-62b72468f678':hours(0,0,'Работает в таверне круглосуточно'),
  'npc-f874f572ea4b':hours(7,0,'Работает во дворе таверны'),
  // Source biographies: waking hours for ordinary residents, working
  // hours only for trades/services. No new quest-dependent schedules.
  'npc-75fccc139bdb':hours(6,22,'Бодрствует'),
  'npc-d4aab3ca1d31':hours(8,0,'Бодрствует'),
  'npc-2c663c5e109a':hours(6,0,'Бодрствует'),
  'npc-85611d5e5de3':hours(9,2,'Бодрствует (примерно)'),
  'npc-1e5fa741777c':hours(2,19,'Патрулирует город'),
  'npc-79d69fb64001':hours(9,21,'Бодрствует'),
  'npc-bd02e532aa3d':hours(8,23,'Читает дома'),
  'npc-8242326359ad':hours(6,20,'Бодрствует'),
  'npc-a8f995b1d6ef':hours(9,21,'Работает в таверне (примерно)'),
  'npc-ed2292e426f4':hours(8,0,'Бодрствует'),
  'npc-fb38752cc3d9':hours(8,20,'Бодрствует'),
  'npc-8c26ea6c6177':hours(10,2,'Играет в таверне (примерно)'),
  'npc-2608ba074451':hours(5,22,'Бодрствует'),
  'npc-bc07f74dace3':hours(7,19,'Работает на лесопилке и развозит дрова'),
  'npc-87b59015e4ab':hours(7,17,'Торгует (примерно)'),
  'npc-c2667993e92a':hours(6,0,'Бодрствует'),
  'npc-87962a4ca158':hours(6,22,'Бодрствует'),
  'npc-816150bac3b9':hours(6,17,'Работает в поле (примерно)'),
  'npc-d4cedd3b7cde':hours(6,21,'Бодрствует'),
  'npc-b49189cd2f7f':hours(8,23,'Бодрствует'),
  'npc-b347c3aa5137':hours(6,18,'Работает в поле'),
  'npc-ab2d90e02b4e':hours(6,0,'Бодрствует'),
  'npc-fa5a33a0e4f2':hours(6,0,'Бодрствует'),
  // Riften/Rift: use explicit waking or service ranges, not inferred
  // shop hours from biographies that only describe part of a day.
  'npc-1e84db122ac7':hours(8,0,'Бодрствует'),
  'npc-91b9245c1ea2':hours(8,0,'Бодрствует'),
  'npc-2cae4b63d192':hours(11,3,'Бодрствует'),
  'npc-c2900139ef63':hours(8,0,'Бодрствует'),
  'npc-e3ff53885109':hours(5,1,'Бодрствует'),
  'npc-8528cedb5c84':hours(6,22,'Бодрствует'),
  'npc-3e4ae3de857f':hours(6,22,'Бодрствует'),
  'npc-9e13aa9d804e':hours(6,22,'Бодрствует'),
  'npc-1285a4dcfac2':hours(6,22,'Бодрствует'),
  'npc-d150fc67f5cc':hours(7,0,'Бодрствует (рынок днём примерно)'),
  'npc-96d4438b4b35':hours(6,16,'Рубит дрова на лесопилке'),
  'npc-362834662a74':split([[6,16],[17,20]],'Работает на лесопилке'),
  'npc-4211b5e0adbd':hours(9,4,'Бодрствует'),
  'npc-ca3c797725a3':hours(7,19,'Торгует и работает в кузнице'),
  // Falkreath residents with explicit waking and sleep intervals.
  'npc-d31b53509841':hours(5,0,'Бодрствует (примерно)'),
  'npc-be5fe48da42d':hours(4,20,'Бодрствует'),
  // Markarth: market and smelter workers. Service times come from
  // the source, with the merchant remaining in the appropriate place.
  'npc-5788469a13d8':hours(6,19,'Работает во дворце (примерно)'),
  'npc-1198fd609903':hours(6,19,'Работает во дворце (примерно)'),
  'npc-c0091e921115':hours(8,20,'Торгует на рынке'),
  'npc-f457c62f14a1':hours(8,20,'В общем зале'),
  'npc-f013d29fddfa':hours(8,0,'Бодрствует'),
  'npc-031cf2e5c40a':hours(8,0,'Бодрствует'),
  'npc-f5d4b70fea58':hours(8,22,'Бодрствует'),
  'npc-db7357fa6132':hours(8,19,'Работает на плавильне'),
  'npc-2ddf7a29d489':split([[7,9],[11,13],[15,17]],'Работает на плавильне'),
  'npc-b51d19948d40':hours(8,0,'Бодрствует'),
  'npc-34782a4d8735':hours(8,20,'Торгует'),
  'npc-d8bdb12ab033':hours(8,19,'Работает в лавке'),
  'npc-d1ada4c40847':hours(8,0,'Бодрствует'),
  'npc-def41e8199ab':hours(8,23,'Бодрствует (место днём примерно)'),
  'npc-7c8216ab74b5':hours(8,20,'Торгует на рынке'),
  'npc-f1834058901d':hours(6,19,'Работает с перерывами (примерно)'),
  'npc-8d1a70047d2f':hours(6,22,'Бодрствует'),
  'npc-7354fe622f7f':hours(8,22,'Бодрствует'),
  'npc-eeacbfbbce0c':hours(7,19,'Охраняет Сокровищницу'),
  'npc-d72881fee171':hours(6,0,'Бодрствует'),
  'npc-dbe7aa1f5325':hours(8,20,'Работает на конюшне'),
  'npc-23e428500f7a':hours(7,18,'Работает снаружи (примерно)'),
  'npc-c148b1695c4e':hours(7,19,'Работает возле дома'),
  'npc-47af5f38b029':hours(8,20,'Работает снаружи'),
  'npc-0ff3db3b8e55':hours(8,20,'Работает в шахте'),
  'npc-5d0aedf4802a':hours(7,19,'Работает на крыльце'),
  // Haafingar: explicit public, unconditional intervals from holds-data.
  'npc-b85e0a735674':hours(6,2,'Бодрствует при дворе'),
  'npc-44028e7c71ce':hours(6,20,'На дворцовой кухне'),
  'npc-4ec99e4f4da0':hours(8,0,'Бодрствует'),
  'npc-5eb532a80908':hours(6,19,'Бодрствует (примерно)'),
  'npc-ad25d78228e1':hours(4,11,'На утренних занятиях'),
  'npc-1bfb0069c6ef':hours(0,0,'Исполняет песни по заказу'),
  'npc-3cef6e929b1d':hours(8,20,'На палубе'),
  'npc-d8915ed4389f':hours(8,20,'В Синем дворце (примерно)'),
  'npc-6111775a8b7f':hours(8,0,'Бодрствует'),
  'npc-2b1da5758c36':hours(12,0,'Дежурит во дворце (примерно)'),
  'npc-897d6d16f824':hours(0,0,'На улицах города'),
  'npc-ee66bfb1c57b':hours(6,2,'Бодрствует'),
  'npc-ed25aca46168':hours(1,16,'Работает с перерывами (примерно)'),
  'npc-c0612240ae12':hours(8,0,'Бодрствует'),
  'npc-9909a3744eb4':hours(4,20,'Бодрствует'),
  'npc-878a0a5561e7':hours(6,18,'Рубит дрова'),
  'npc-ef2bb468ac69':hours(8,22,'Бодрствует'),
  'npc-d35909b1c34a':hours(8,0,'Бодрствует'),
  'npc-2f42311a158e':hours(6,18,'Рубит дрова'),
  'npc-09529172baeb':hours(8,18,'Работает на лесопилке (примерно)'),
  'npc-d43765a7cbbe':hours(8,18,'На крыльце'),
  // Eastmarch: do not infer shop hours from a merchant's wake-up time.
  'npc-d5cc1b9fddee':hours(8,0,'Работает во дворце'),
  'npc-8661386a938c':hours(9,0,'Бодрствует (примерно)'),
  'npc-43579749b25a':hours(8,0,'Бодрствует'),
  'npc-1a67b82e2bac':hours(8,0,'Бодрствует'),
  'npc-ef6f1f1a941f':hours(8,17,'Продаёт цветы'),
  'npc-bbfae198d83b':hours(7,15,'У надгробий'),
  'npc-021f8027ce97':hours(12,20,'Пишет книгу (примерно)'),
  'npc-7db281bde9f9':hours(8,22,'Бодрствует'),
  'npc-e93a089a738c':hours(0,0,'Бодрствует'),
  'npc-b794a1075db0':hours(8,2,'Бодрствует'),
  'npc-bca995a02d01':hours(5,22,'Бодрствует'),
  'npc-60654e51ef42':hours(8,22,'Бодрствует'),
  'npc-17992bdd5bdd':hours(9,14,'Работает на ферме'),
  'npc-36c994a37032':hours(7,0,'Бодрствует'),
  'npc-225ec4d75212':hours(9,19,'Работает в порту'),
  'npc-ab667202622e':hours(9,20,'Работает в порту'),
  'npc-9f94c2d21edd':hours(7,21,'Бодрствует'),
  'npc-0fd44449a341':hours(9,19,'Работает в конторе'),
  'npc-59a532e53fd7':hours(16,4,'Дежурит на корабле'),
  'npc-ffff4435718f':hours(7,15,'Работает в поле'),
  'npc-1f0f8c6620d5':hours(8,20,'Работает на ферме'),
  'npc-d1b00c10a5bd':hours(8,0,'Бодрствует'),
  'npc-f03d781f07d6':hours(8,20,'Работает за стойкой'),
  'npc-f1a6d4174269':split([[2,6],[7,10]],'Работает в шахте'),
  'npc-abf83b0a0822':hours(7,18,'Работает в шахте (примерно)'),
  'npc-47b5f86c0276':hours(8,17,'Работает в шахте'),
  'npc-64e8d73c60c3':hours(8,19,'Работает в шахте (примерно)'),
  'npc-1a7baa07adae':hours(8,16,'Работает (с перерывом)'),
  'npc-dba7cbe05a29':hours(11,16,'Работает в шахте'),
  // Hjaalmarch and the Pale. Do not infer Lami/Falion's opening time
  // from uncertain morning routines or activate Alva's quest-dependent path.
  'npc-cbc06045d410':hours(7,0,'Бодрствует'),
  'npc-56d59ecb3992':hours(6,18,'Охраняет ярла (примерно)'),
  'npc-ee9f20b9eb7d':hours(6,0,'Бодрствует'),
  'npc-d9c176720db7':hours(6,1,'Играет в общем зале'),
  'npc-4ceda15c68d3':hours(7,21,'Бодрствует'),
  'npc-908693a171ac':hours(8,23,'Бодрствует'),
  'npc-6013a2e812b1':hours(9,19,'Работает на лесопилке'),
  'npc-20011813d668':hours(8,0,'Принимает в Белом зале'),
  'npc-15c1ec703c04':hours(0,0,'В Белом зале'),
  'npc-c3dcd6593e11':hours(8,0,'Охраняет ярла (примерно)'),
  'npc-e5acadb78994':hours(8,0,'Бодрствует'),
  'npc-55269dd46047':hours(8,20,'Торгует'),
  'npc-0a815cdfddfe':hours(6,0,'Работает с перерывами (примерно)'),
  'npc-9bced81abebf':hours(8,0,'Бодрствует'),
  'npc-18d4ac2b4aed':hours(8,0,'Бодрствует'),
  'npc-b8aef4b014ad':hours(8,20,'Работает в шахте'),
  'npc-45f1051a7ff1':hours(6,23,'Бодрствует'),
  'npc-71cc67624668':hours(8,18,'Разносит еду шахтёрам'),
  'npc-0975caa1b7a8':hours(8,0,'У стойки (с перерывами)'),
  'npc-df4352130c22':hours(8,20,'Работает с перерывами (примерно)'),
  'npc-2c0d67509cdc':hours(8,20,'Работает в кузнице'),
  'npc-4c0b75cab53f':hours(7,19,'Работает у плавильни'),
  'npc-633b282f6442':hours(8,20,'Работает у плавильни'),
  'npc-c0626a18ba08':hours(7,20,'Бодрствует'),
  'npc-a3de75166a95':hours(8,19,'Работает в поле'),
  // Winterhold and Solstheim: project biographies specify ordinary daily
  // routines. Do not execute Miraak events or other quest-dependent states.
  'npc-719d13d35597':hours(0,0,'У стойки'),
  'npc-10ffd903096d':hours(10,2,'Бодрствует'),
  'npc-4037d5f8a005':hours(6,19,'Принимает (с перерывом)'),
  'npc-da3f677fb0e7':hours(20,0,'Ужинает в таверне'),
  'npc-1530c65b0557':hours(6,0,'Бодрствует (примерно)'),
  'npc-d1e20a1577b5':hours(6,0,'Бодрствует'),
  'npc-8c83c26d9332':hours(8,20,'На рынке (с перерывом, примерно)'),
  'npc-b12d039347df':hours(8,20,'Сопровождает Моргула (примерно)'),
  'npc-b863067cb49f':hours(8,20,'Торгует'),
  'npc-dd1a6786b2cd':hours(6,20,'Торгует (начало примерно)'),
  'npc-092fff42fa6a':hours(7,0,'В храме'),
  'npc-74c971bea08d':hours(6,0,'В храме'),
  'npc-2622b4470b5b':hours(8,20,'Торгует'),
  'npc-6ae33213e13c':hours(8,20,'Работает у кузницы'),
  'npc-a74b6f4b877b':hours(7,23,'Бодрствует'),
  'npc-481c8b24337a':hours(8,20,'Гуляет по деревне (примерно)'),
  'npc-a88d576b50d1':hours(8,20,'Работает у кузницы (примерно)'),
  'npc-63b91a439def':hours(8,0,'Бодрствует'),
  'npc-c7635ac53ab8':hours(8,22,'Бодрствует'),
  'npc-be2aa7c1b71d':hours(8,20,'Торгует'),
  'npc-c6bb8dead2ec':hours(6,20,'Дневные поручения (примерно)'),
  'npc-9e607eb19147':hours(6,22,'Готовит на кухне'),
  'npc-c85dc49928e9':hours(6,0,'Патрулирует (с перерывами)'),
  'npc-bb4ba93a1295':hours(6,0,'Бодрствует (вечернее место примерно)'),
  'npc-34ac4365da63':hours(8,20,'Помогает в кузнице (примерно)'),
  // 10.19: additional verified biography windows (see NPC_SCHEDULE_SOURCES.md).
  'npc-4af55ef891d5':hours(8,0,'Бодрствует'),
  'npc-1ba4acbec69f':hours(8,20,'Торгует за прилавком'),
  'npc-e59c060a29fd':hours(8,20,'Работает в Небесной кузнице (примерно)'),
  'npc-89e6c69f86eb':hours(0,0,'Работает за стойкой'),
  'npc-aef4c4048f06':hours(7,0,'Дневные дела (окончание примерно)'),
  'npc-40ea7711a34f':hours(0,0,'В Буйной фляге'),
  'npc-533341577c5e':hours(0,0,'На посту (с перерывами)'),
  'npc-93f5ad343fe1':hours(0,0,'Работает за стойкой'),
  'npc-3fc9c626b96f':hours(6,18,'Торгует на рынке (начало примерно)'),
  'npc-24fe330fc592':hours(8,22,'Работает на медоварне (начало примерно)'),
  'npc-c2d362207e50':hours(20,0,'Вечером в таверне (окончание примерно)'),
  'npc-462219d17fec':hours(7,15,'Работает в поле (примерно)'),
  'npc-eba00349c5af':hours(4,22,'Бодрствует'),
  'npc-363e8a7ea8fa':hours(6,0,'Бодрствует'),
  'npc-89febb850bd5':hours(4,22,'Учёба и вечерняя прогулка (окончание примерно)'),
  'npc-f36799ec4d82':hours(8,20,'Торгует (приход к открытию примерно)'),
  'npc-e2f823b721ba':hours(8,20,'Торгует (с перерывом)'),
  'npc-568d0a7569e4':hours(0,0,'Играет в таверне'),
  'npc-dfd6e14cb08d':hours(8,19,'Торгует на рынке (начало примерно)'),
  'npc-54a55fc086cd':hours(8+5/60,20,'Работает в конторе'),
  'npc-3bffa4caea53':hours(8,20,'Торгует на рынке (примерно)'),
  'npc-aeecd9c5bfe8':hours(8,20,'Работает в порту'),
  'npc-9577b3f43ad8':hours(7,20,'Работает в конторе и порту (окончание примерно)'),
  'npc-2ba683e3da61':hours(0,0,'На корабле (с перерывами)'),
  'npc-4fc29dc19893':hours(0,0,'На корабле'),
  'npc-52a65b7e1d4a':hours(0,0,'На корабле'),
  'npc-bf82fefcadbb':hours(0,0,'На корабле'),
  'npc-13dabe185d0b':hours(0,0,'Работает в шахте (почти круглосуточно)'),
  'npc-1def1bf8a9ec':hours(6,0,'В крепости'),
  'npc-e68a389799de':hours(8,0,'Бодрствует в таверне'),
  'npc-277767f2b387':hours(7,19,'Работает у плавильни'),
  'npc-0138143b3ca6':hours(8,20,'Работает в кузнице'),
  'npc-002e27583fd8':hours(8,20,'Работает в кузнице'),
  'npc-d646f2da9bf6':hours(8,20,'Охраняет вход'),
  'npc-084b55aa53ba':hours(4,22,'Работает в шахте'),
  'npc-eea708d7f18a':hours(8,20,'Выступает в таверне (начало примерно)'),
  'npc-62f499a178d1':hours(0,0,'В храме'),
  'npc-6921dfb9109c':hours(0,0,'В доме Непуса'),
  'npc-eb3b69cce465':hours(8,20,'Работает в поле'),
  'npc-86f5eb75bf06':hours(8,20,'Работает в поле'),
  'npc-e9a468b7b305':hours(0,0,'Работает в шахте'),
  'npc-237b808a29a5':hours(6,17,'Работает у плавильни (начало примерно)'),
  'npc-8ab58b75d00e':hours(8,20,'Работает у кузницы (начало примерно)'),
  'npc-83360d22928b':hours(8,20,'Торгует (примерно)'),
  'npc-a346d2dda767':hours(8,20,'Торгует (примерно)'),
  'npc-c2758c090905':hours(8,19,'Торгует (начало примерно)'),
  // 10.19: vanilla carriage stops, providers wait for travellers.
  'npc-bjorlam':hours(0,0,'Ожидает пассажиров у повозки'),
  'npc-12f6f117f718':hours(0,0,'Ожидает пассажиров у повозки'),
  'npc-d355e8b5fe6a':hours(0,0,'Ожидает пассажиров у повозки'),
  'npc-2f40d2d223e6':hours(0,0,'Ожидает пассажиров у повозки'),
  'npc-thaer':hours(0,0,'Ожидает пассажиров у повозки'),
  'npc-51582a478f57':hours(0,0,'Работает за стойкой')
 };
 // Only transitions explicitly named in the source; if a destination has no
 // map, retain the authored placement, never invent a building.
 const phase={
  'npc-5e1d99a6051b':[[20,0,'whiterun-city','residents']],
  'npc-f0682f06cb84':[[0,8,'whiterun-ysolda','entry'],[9,15,'whiterun-city','market'],[21,0,'whiterun-bannered-mare','hearth']],
  'npc-0bb5e975c1e7':[[6,18,'whiterun-city','forge']],
  'npc-cc5a713cb975':[[5,7,'whiterun-kynareth','entry'],[18,0,'whiterun-gray-mane','entry']],
  'npc-4305c1613c24':[[7,19,'riverwood-city','mill-yard'],[19,7,'riverwood-gerdur','entry']],
  'npc-7a72da15f381':[[7,19,'riverwood-city','mill-yard'],[19,7,'riverwood-gerdur','entry']],
  'npc-aa699c664579':[[21,0,'riverwood-sleeping-giant','hearth']],
  'npc-11a5c2f68360':[[20,0,'solitude-winking-skeever','bar']],
  'npc-00353f854ba2':[[20,23,'falkreath-dead-mans-drink','hearth']],
  'npc-363e8a7ea8fa':[[12,0,'falkreath-dead-mans-drink','hearth']],
  'npc-18ae89df98ef':[[7,12,'falkreath-city','dead-mans-drink'],[12,0,'falkreath-dead-mans-drink','hearth']],
  'npc-2cae4b63d192':[[12,18,'riften-bee-barb','hearth'],[20,3,'riften-bee-barb','hearth']],
  'npc-d90ae24e799d':[[9,17,'riften-elgrim','alchemy']],
  'npc-07ddf1c489fe':[[14,18,'riften-city','market'],[20,0,'riften-bee-barb','hearth']],
  'npc-05845840cda7':[[6,0,'riften-city','forge-yard']],
  'npc-0b346a7fcbae':[[8,20,'riften-city','forge-yard']],
  'npc-ec8cb6c79c85':[[20,6,'riften-haelga','entry'],[6,19,'riften-city','market']],
  'npc-5cd57bdda662':[[8,22,'solitude-city','forge-yard']],
  'npc-cb5b54948b28':[[8,20,'solitude-city','forge-yard']],
  'npc-7aa07cf210d6':[[6,9,'solitude-city','angeline'],[9,14,'solitude-temple','shrines'],[14,17,'solitude-city','market'],[17,0,'solitude-temple','shrines']],
  'npc-d8915ed4389f':[[8,20,'solitude-blue-palace','reception']],
  'npc-3a54703b2516':[[8,20,'solitude-city','castle-court']],
  'npc-6111775a8b7f':[[16,0,'solitude-winking-skeever','hearth']],
  'npc-c407d1a4ded8':[[20,22,'solitude-city','bards']],
  'npc-628d3c16da27':[[6,20,'solitude-city','market']],
  'npc-2952d0276ac5':[[6,20,'solitude-city','market']],
  'npc-5563cfbd485b':[[6,20,'solitude-city','market']],
  'npc-14dfc9b7f052':[[8,20,'solitude-harbor','east-empire']],
  'npc-78926246d5b6':[[8,20,'solitude-castle-dour','entry'],[20,0,'solitude-winking-skeever','bar']],
  'npc-ee66bfb1c57b':[[6,12,'solitude-temple','altar'],[12,18,'solitude-winking-skeever','hearth'],[18,2,'solitude-city','winking-skeever']],
  'npc-e39add7ef66b':[[8,20,'mor-khazgur-city','alchemy']],
  'npc-6c63c4af21e3':[[8,20,'mor-khazgur-city','forge']],
  'npc-f874f572ea4b':[[7,0,'old-hroldan-city','yard']],
  'npc-2c663c5e109a':[[6,9,'whiterun-bannered-mare','hearth'],[9,19,'whiterun-city','olava']],
  'npc-85611d5e5de3':[[9,13,'whiterun-city','residents'],[13,16,'whiterun-city','market'],[16,2,'whiterun-bannered-mare','bar']],
  'npc-1e5fa741777c':[[2,19,'whiterun-city','residents']],
  'npc-79d69fb64001':[[9,12,'whiterun-city','residents'],[15,19,'whiterun-city','residents']],
  'npc-8242326359ad':[[12,15,'whiterun-city','talos'],[15,18,'whiterun-city','market']],
  'npc-ed2292e426f4':[[8,20,'whiterun-city','tree'],[20,0,'whiterun-bannered-mare','hearth']],
  'npc-8c26ea6c6177':[[10,2,'riverwood-sleeping-giant','hearth']],
  'npc-2608ba074451':[[9,18,'riverwood-city','sven']],
  'npc-bc07f74dace3':[[7,19,'riverwood-city','sawmill']],
  'npc-87b59015e4ab':[[18,0,'riverwood-sleeping-giant','hearth']],
  'npc-c2667993e92a':[[16,20,'riverwood-city','forge']],
  'npc-87962a4ca158':[[6,18,'rorikstead-city','fields']],
  'npc-816150bac3b9':[[6,17,'rorikstead-city','cowflop-fields']],
  'npc-17eb21ff5949':[[8,20,'rorikstead-city','cowflop-fields']],
  'npc-d4cedd3b7cde':[[6,12,'rorikstead-city','fields'],[12,18,'rorikstead-frostfruit','hearth']],
  'npc-b49189cd2f7f':[[12,18,'rorikstead-city','fields']],
  'npc-b347c3aa5137':[[6,18,'rorikstead-city','lemkil-fields']],
  'npc-ab2d90e02b4e':[[18,20,'rorikstead-rorik','entry']],
  'npc-fa5a33a0e4f2':[[6,18,'rorikstead-city','lemkil-fields']],
  'npc-c2900139ef63':[[20,0,'riften-bee-barb','hearth']],
  'npc-d150fc67f5cc':[[8,18,'riften-city','market']],
  'npc-30f8207a6b8a':[[8,18,'ivarstead-city','farm']],
  'npc-b5a5fcca1027':[[8,18,'ivarstead-city','farm']],
  'npc-4211b5e0adbd':[[9,20,'ivarstead-city','narfi']],
  'npc-96d4438b4b35':[[6,16,'ivarstead-city','mill-yard']],
  'npc-362834662a74':[[0,6,'ivarstead-vilemyr','rooms'],[6,16,'ivarstead-city','mill-yard'],[16,17,'ivarstead-vilemyr','hearth'],[17,20,'ivarstead-city','mill-yard'],[20,0,'ivarstead-vilemyr','hearth']],
  'npc-ca3c797725a3':[[7,19,'shors-stone-city','forge']],
  'npc-d31b53509841':[[12,20,'falkreath-dead-mans-drink','hearth']],
  'npc-c0091e921115':[[8,20,'markarth-city','market']],
  'npc-f5d4b70fea58':[[8,20,'markarth-city','market'],[20,22,'markarth-silver-blood','hearth']],
  'npc-db7357fa6132':[[8,19,'markarth-city','smelter'],[19,22,'markarth-silver-blood','hearth']],
  'npc-2ddf7a29d489':[[7,9,'markarth-city','smelter'],[11,13,'markarth-city','smelter'],[15,17,'markarth-city','smelter']],
  'npc-def41e8199ab':[[8,20,'markarth-city','highside'],[20,23,'markarth-silver-blood','hearth']],
  'npc-7c8216ab74b5':[[8,20,'markarth-city','market'],[20,23,'markarth-silver-blood','hearth']],
  'npc-f1834058901d':[[6,19,'markarth-city','smelter']],
  'npc-7354fe622f7f':[[8,20,'markarth-city','highside']],
  'npc-eeacbfbbce0c':[[7,19,'markarth-city','treasury'],[19,22,'markarth-city','silver-blood']],
  'npc-d72881fee171':[[8,20,'markarth-approach','stables']],
  'npc-23e428500f7a':[[7,18,'left-hand-mine-city','skaggi']],
  'npc-c148b1695c4e':[[7,19,'karthwasten-city','hall']],
  'npc-47af5f38b029':[[8,20,'karthwasten-city','residents']],
  'npc-5d0aedf4802a':[[7,19,'karthwasten-city','enmon']],
  'npc-b85e0a735674':[[6,22,'solitude-blue-palace','throne'],[22,2,'solitude-blue-palace','reception']],
  'npc-44028e7c71ce':[[6,20,'solitude-blue-palace','kitchen']],
  'npc-ad25d78228e1':[[4,11,'solitude-bards','lecture'],[11,14,'solitude-city','bards']],
  'npc-6111775a8b7f':[[16,0,'solitude-winking-skeever','hearth']],
  'npc-2b1da5758c36':[[12,0,'solitude-blue-palace','reception']],
  'npc-897d6d16f824':[[1,4,'solitude-city','angeline'],[4,1,'solitude-city','radiant-raiment']],
  'npc-878a0a5561e7':[[6,18,'dragon-bridge-city','mill-yard'],[18,20,'dragon-bridge-city','lylveve']],
  'npc-d35909b1c34a':[[12,18,'dragon-bridge-city','lylveve']],
  'npc-2f42311a158e':[[6,18,'dragon-bridge-city','mill-yard'],[22,0,'dragon-bridge-four-shields','hearth']],
  'npc-d43765a7cbbe':[[8,18,'dragon-bridge-city','horgeir']],
  'npc-09529172baeb':[[8,18,'dragon-bridge-city','mill-yard']],
  // The atlas places both smiths at their outdoor forge. Daytime movement is approximate, not added shop hours.
  'npc-0138143b3ca6':[[8,20,'markarth-city','forge-yard']],
  'npc-002e27583fd8':[[8,20,'markarth-city','forge-yard']],
  'npc-a819bd222928':[[8,20,'windhelm-city','forge-yard']],
  'npc-5d992d92f732':[[8,20,'windhelm-city','forge-yard']],
  'npc-8661386a938c':[[11+1/6,16,'windhelm-city','market'],[16,20,'windhelm-candlehearth','hearth'],[20,0,'windhelm-candlehearth','bar']],
  'npc-43579749b25a':[[17,19,'windhelm-city','market'],[19,0,'windhelm-candlehearth','hearth']],
  'npc-ef6f1f1a941f':[[17,20,'windhelm-city','gnisis']],
  'npc-bbfae198d83b':[[7,15,'windhelm-city','hall-dead']],
  'npc-7db281bde9f9':[[8,10,'windhelm-city','market']],
  'npc-e93a089a738c':[[0,4,'windhelm-city','gray-quarter']],
  'npc-bca995a02d01':[[18,22,'windhelm-candlehearth','hearth']],
  'npc-17992bdd5bdd':[[9,14,'windhelm-docks','holly-farm'],[22,0,'windhelm-palace','throne']],
  'npc-225ec4d75212':[[9,19,'windhelm-docks','docks']],
  'npc-ab667202622e':[[9,20,'windhelm-docks','docks']],
  'npc-59a532e53fd7':[[4,16,'windhelm-candlehearth','hearth']],
  'npc-ffff4435718f':[[7,15,'windhelm-docks','brandy-farm']],
  'npc-1f0f8c6620d5':[[8,20,'windhelm-docks','hlaalu-farm']],
  'npc-f1a6d4174269':[[2,6,'dungeon-local-kynesgrove-city-steamscorch','works'],[7,10,'dungeon-local-kynesgrove-city-steamscorch','works']],
  'npc-abf83b0a0822':[[7,18,'dungeon-local-kynesgrove-city-steamscorch','works'],[19,0,'kynesgrove-city','steamscorch']],
  'npc-47b5f86c0276':[[8,17,'dungeon-local-kynesgrove-city-steamscorch','works']],
  'npc-64e8d73c60c3':[[19,0,'darkwater-city','goldenrock']],
  'npc-1a7baa07adae':[[8,16,'dungeon-local-darkwater-city-goldenrock','works']],
  'npc-dba7cbe05a29':[[11,16,'dungeon-local-darkwater-city-goldenrock','works']],
  'npc-cbc06045d410':[[19,23,'morthal-moorside','hearth']],
  'npc-56d59ecb3992':[[6,18,'morthal-highmoon','throne'],[18,21,'morthal-moorside','hearth']],
  'npc-ee9f20b9eb7d':[[6,10,'morthal-city','mill']],
  'npc-4ceda15c68d3':[[8,13,'morthal-city','falion']],
  'npc-6013a2e812b1':[[9,19,'morthal-city','mill']],
  'npc-20011813d668':[[8,0,'dawnstar-white-hall','throne']],
  'npc-c3dcd6593e11':[[8,0,'dawnstar-white-hall','throne']],
  'npc-55269dd46047':[[20,0,'dawnstar-windpeak','hearth']],
  'npc-0a815cdfddfe':[[6,0,'dawnstar-city','iron-breaker']],
  'npc-b8aef4b014ad':[[8,20,'dungeon-local-dawnstar-city-quicksilver','works'],[20,0,'dawnstar-windpeak','hearth']],
  'npc-71cc67624668':[[18,21,'dawnstar-city','windpeak']],
  'npc-2c0d67509cdc':[[8,20,'dawnstar-city','smithy']],
  'npc-4c0b75cab53f':[[7,19,'dawnstar-city','quicksilver']],
  'npc-633b282f6442':[[8,20,'dawnstar-city','iron-breaker']],
  'npc-10ffd903096d':[[12,0,'winterhold-frozen-hearth','hearth'],[0,2,'winterhold-city','frozen-hearth']],
  'npc-da3f677fb0e7':[[20,0,'raven-rock-retching-netch','hearth']],
  'npc-1530c65b0557':[[14,16,'raven-rock-retching-netch','hearth'],[20,0,'raven-rock-retching-netch','hearth']],
  'npc-d1e20a1577b5':[[11,16,'raven-rock-city','market']],
  'npc-8c83c26d9332':[[8,12,'raven-rock-city','market'],[12,14,'raven-rock-retching-netch','hearth'],[14,20,'raven-rock-city','market']],
  'npc-b12d039347df':[[8,12,'raven-rock-city','market'],[12,14,'raven-rock-retching-netch','hearth'],[14,20,'raven-rock-city','market']],
  'npc-b863067cb49f':[[8,20,'raven-rock-city','ienth'],[20,0,'raven-rock-retching-netch','hearth']],
  'npc-dd1a6786b2cd':[[6,20,'raven-rock-city','alchemist']],
  'npc-2622b4470b5b':[[8,20,'raven-rock-city','tanner'],[20,0,'raven-rock-retching-netch','hearth']],
  'npc-6ae33213e13c':[[8,20,'raven-rock-city','smithy'],[20,0,'raven-rock-retching-netch','hearth']],
  'npc-481c8b24337a':[[8,20,'skaal-city','great-hall']],
  'npc-a88d576b50d1':[[8,20,'skaal-city','forge']],
  'npc-63b91a439def':[[8,20,'skaal-city','deor']],
  'npc-c7635ac53ab8':[[10,13,'skaal-city','shaman']],
  // The source lists visit start hours, not lengths. One-hour visits are
  // explicitly approximate, with the steward's base home between them.
  'npc-c6bb8dead2ec':[[8,9,'tel-mithryn-apothecary','alchemy'],[9,10,'tel-mithryn-kitchen','interior-centre'],[11,12,'tel-mithryn-tower','throne'],[14,15,'tel-mithryn-apothecary','alchemy'],[15,16,'tel-mithryn-kitchen','interior-centre'],[17,18,'tel-mithryn-tower','throne'],[19,20,'tel-mithryn-apothecary','alchemy']],
  // The captain's specific patrol times are in holds-data. No automatic
  // story event; the shared clock selects the ordinary appointment.
  'npc-c85dc49928e9':[[6,8,'raven-rock-city','bulwark'],[8,10,'raven-rock-retching-netch','hearth'],[10,14,'raven-rock-city','market'],[14,18,'raven-rock-city','bulwark'],[18,20,'raven-rock-retching-netch','hearth'],[20,0,'raven-rock-city','bulwark']],
  'npc-bb4ba93a1295':[[8,10,'raven-rock-retching-netch','hearth'],[10,20,'raven-rock-city','market']],
  'npc-34ac4365da63':[[8,20,'skaal-city','forge']],
  // 10.19: source-supported destinations. Approximate evening endpoints
  // are documented; no automatic quest-dependent transitions.
  'npc-4af55ef891d5':[[8,18,'whiterun-city','belethor'],[20,0,'whiterun-bannered-mare','hearth']],
  'npc-1ba4acbec69f':[[20,23,'whiterun-bannered-mare','hearth']],
  'npc-e59c060a29fd':[[8,20,'whiterun-city','skyforge'],[20,8,'whiterun-gray-mane','entry']],
  'npc-aef4c4048f06':[[9,17,'riverwood-city','sleeping-giant']],
  'npc-3fc9c626b96f':[[6,18,'riften-city','market']],
  'npc-24fe330fc592':[[22,8,'riften-haelga','entry']],
  'npc-c2d362207e50':[[20,0,'riften-bee-barb','hearth']],
  'npc-462219d17fec':[[7,15,'ivarstead-city','farm']],
  'npc-eba00349c5af':[[8,20,'ivarstead-vilemyr','hearth']],
  'npc-89febb850bd5':[[18,22,'solitude-city','market']],
  'npc-f36799ec4d82':[[20,8,'morthal-jorgen-lami','entry']],
  'npc-e2f823b721ba':[[1,5,'morthal-city','marsh']],
  'npc-dfd6e14cb08d':[[8,19,'windhelm-city','market'],[19,0,'windhelm-city','gnisis']],
  'npc-54a55fc086cd':[[8+5/60,20,'windhelm-docks','shatter-office'],[20,0,'windhelm-gnisis','hearth']],
  'npc-3bffa4caea53':[[8,20,'windhelm-city','market']],
  'npc-aeecd9c5bfe8':[[8,20,'windhelm-docks','docks']],
  'npc-9577b3f43ad8':[[13,19,'windhelm-docks','docks']],
  'npc-277767f2b387':[[7,19,'markarth-city','smelter']],
  'npc-eea708d7f18a':[[8,20,'markarth-silver-blood','hearth']],
  'npc-eb3b69cce465':[[8,20,'markarth-approach','salvius']],
  'npc-86f5eb75bf06':[[8,20,'markarth-approach','salvius']],
  'npc-e9a468b7b305':[[0,0,'dungeon-local-karthwasten-city-left-hand','works']],
  'npc-237b808a29a5':[[6,17,'left-hand-mine-city','smelter']],
  'npc-8ab58b75d00e':[[8,20,'dawnstar-city','smithy']]
 };
 // Approximate daily routines are our game-world additions, NOT Skyrim's
 // original AI packages. Source-confirmed hours and destinations always win.
 const routines=new Map();let routinesReady=false;
 const hash=s=>Array.from(s).reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,2166136261);
 const roleText=n=>String(n.role||'').toLowerCase().replace(/ё/g,'е');
 const serviceRole=/продав|продов|торгов|барахоль|кузнец|куззнец|скупщик|алхимик|ювелир|конюх|конюш|возница|паром/;
 const innRole=/тавернщик|трактирщик|хозяин таверны|хозяйка таверны|бард|официант|прислужник|повар/;
 const courtRole=/ярл|хускарл|управител|управляющ|легат|начальник стражи|командир|капитан/;
 const laborRole=/фермер|работник|дровосек|шахтер|рыбак|конюх|слуг|помощник/;
 const clergyRole=/жрец|жриц|смотритель кладбища/;
 // Characters with unusual/story-dependent whereabouts stay under GM
 // control instead of being assigned a fictitious civilian itinerary.
 const storyLocked=new Set(['npc-777976c8b7e5','npc-818fa4c8cd2d','npc-a02d0bc8137f','npc-615c998abae5','npc-8f984920efab','npc-1c88505a589d','npc-aac345c48604','npc-559bad764993','npc-718b43412945','npc-0a0518c87543','npc-fca080991f60','npc-4032743447c2','npc-86f90e4912bb','npc-ede57c162bd8','npc-864186d110c8','npc-42dfb97bb00c']);
 const excluded=n=>!n.sceneId||n.defaultHidden||n.ghost||C().animal(n)||storyLocked.has(n.id)||/зек|заключен|бандит/.test(roleText(n));
 const restricted=n=>/гильдии воров|наемник/.test(roleText(n))||/dungeon-|red-wave|north-wind|north-maiden|penitus|castle-dour|abandoned/.test(n.sceneId);
 function classify(n,s){
  const role=roleText(n),id=n.sceneId;
  if(n.child)return 'child';
  // Several source-confirmed shop owners have an empty role field.
  // A published profession still needs working hours, not the generic
  // resident's waking hours (which would incorrectly allow late trade).
  const merchant=window.MareNpcServices?.profile(n);
  if(merchant&&!merchant.conditional)return merchant.type==='innkeeper'?'inn':merchant.type==='courtWizard'?'court':'merchant';
  if(innRole.test(role))return 'inn';
  if(courtRole.test(role)||/dragonsreach|blue-palace|mistveil|longhouse|highmoon|white-hall|understone|windhelm-palace|bulwark/.test(id))return 'court';
  if(clergyRole.test(role)||/temple|kynareth|hall-dead|dibella|mara$|talos$|shaman/.test(id))return 'clergy';
  if(serviceRole.test(role))return 'merchant';
  if(/orphanage|college|bards|tel-mithryn-tower/.test(id))return 'institution';
  if(laborRole.test(role)||/farm|mill|fishery|stables|meadery|treasury|miners/.test(id))return 'labor';
  if(n.outfit==='heavy')return 'guard';
  return 'resident';
 }
 function pointOf(s,ids){return ids.find(id=>s?.points?.some(p=>p.id===id));}
 function tavernTables(s){
  const features=s?.featureProps||[];
  const seats=features.filter(p=>/^(chair|bench)$/.test(p.type));
  return features.filter(p=>/^table-/.test(p.type)&&seats.some(q=>
   Math.max(0,p.x-q.x-q.w,q.x-p.x-p.w)<=1&&Math.max(0,p.y-q.y-q.h,q.y-p.y-p.h)<=1));
 }
 function tavernPoint(s,h){const tables=tavernTables(s);return tables.length?'social-table-'+h%tables.length:'hearth';}
 function approximateSchedule(n,k){
  const offset=(hash(n.id)%3)*.5;
  switch(k){
   case 'child':return hours(7+offset,20+offset,'Бодрствует (приблизительно)');
   case 'inn':return hours(9+offset,1,'В таверне (приблизительно)');
   case 'court':return hours(7+offset,20,'При дворе (приблизительно)');
   case 'clergy':return hours(6+offset,19,'При храме (приблизительно)');
   case 'merchant':return hours(8+offset,19+offset,'Торгует (приблизительно)');
   case 'labor':return hours(6+offset,18+offset,'Занят работой (приблизительно)');
   case 'guard':return hours(7+offset,20,'На службе (приблизительно)');
   case 'institution':return hours(8+offset,19,'Занят делами (приблизительно)');
   default:return hours(7+offset,22,'Бодрствует (приблизительно)');
  }
 }
 function initRoutines(){
  if(routinesReady)return;routinesReady=true;
  const maps=window.MareCityMaps;if(!maps)return;
  // Every resident used to repeat the same catalogue/service scans for
  // their settlement. Build these ordered static lists once per city;
  // exclude the particular resident's own building below as before.
  const publicRooms=new Map();
  function rooms(cityId){
   if(publicRooms.has(cityId))return publicRooms.get(cityId);
   const local=maps.scenes.filter(s=>s.cityId===cityId);
   const inns=local.filter(s=>pointOf(s,['bar'])&&pointOf(s,['hearth']));
   const shops=local.filter(s=>s.interior&&s.points.some(p=>p.id==='counter')&&C().forScene(s.id).some(q=>{
    const profile=window.MareNpcServices?.profile(q);
    if(profile?.conditional||(!serviceRole.test(roleText(q))&&!profile)||excluded(q))return false;
    const d=defaults[q.id];if(d&&!(d.intervals||[d]).some(i=>contains(720,i.from,i.to)))return false;
    return !phase[q.id]?.some(([a,b,id])=>contains(720,Math.round(a*60)%1440,Math.round(b*60)%1440)&&id!==s.id);
   }));
   const value={inns,shops};publicRooms.set(cityId,value);return value;
  }
  // Build real same-settlement destinations. Shopkeepers use their
  // original counters; visits only happen within a common daytime slot.
  for(const n of C().active){
   if(excluded(n))continue;
   if(restricted(n)){
    if(/cidna/.test(n.sceneId)||n.child)continue;
    const k=/mine|goldenrock|steamscorch|quicksilver|iron-breaker|sanuarach/.test(n.sceneId)?'labor':/castle-dour|penitus/.test(n.sceneId)?'guard':innRole.test(roleText(n))?'inn':serviceRole.test(roleText(n))?'merchant':'resident';
    routines.set(n.id,{schedule:defaults[n.id]||approximateSchedule(n,k),source:!!defaults[n.id],kind:k,extra:[]});continue;
   }
   const home=maps.get(n.sceneId),city=maps.cities.find(c=>c.id===home?.cityId),root=maps.get(city?.root);
   if(!home||!root)continue;
   const k=classify(n,home),h=hash(n.id),schedule=defaults[n.id]||approximateSchedule(n,k),source=!!defaults[n.id],extra=[];
   const add=(a,b,s,p,label,kind)=>{if(s&&p&&(s.points.some(x=>x.id===p)||/^social-table-\d+$/.test(p))&&!(s.id===n.sceneId&&p==='entry'))extra.push({a,b,id:s.id,point:p,label,kind});};
   const plaza=pointOf(root,['market','residents','well','tree','fields','mill-yard','dockside','harbor','great-hall','entry']);
   // Public rooms are identified by their actual map points, not by a
   // generated building name. Never enter somebody's unconnected home.
   // The dock residents of Windhelm remain in the docks/Argonian
   // Assemblage unless the GM overrides them; their documented work
   // phase must not lead to an invented visit inside the restricted city.
   const dockRestricted=n.sceneId==='windhelm-argonian';
   const inns=dockRestricted?[]:rooms(city.id).inns.filter(s=>s.id!==home.id);
   const inn=inns[h%Math.max(1,inns.length)];
   const shops=dockRestricted?[]:rooms(city.id).shops.filter(s=>s.id!==home.id);
   const shop=shops[h%Math.max(1,shops.length)],walk=10+(h%4)*.5,evening=19+(h%3)*.5;
   // For verified people only add social activity during a *gap* of
   // their documented itinerary; an actual source work/bed phase is
   // never displaced. Service staff stay at work during opening hours.
   const ordinary=k==='resident'||k==='labor';
   const canVisit=ordinary&&!dockRestricted&&!/stables|farm|mill|docks|harbor|fishery/.test(n.sceneId);
   if(k==='child'){
    if(!source&&!phase[n.id]&&!/orphanage|palace|dragonsreach|longhouse|mistveil|white-hall|highmoon|dibella|stables/.test(n.sceneId))add(walk,walk+1.5,root,plaza,'Играет на улице','play');
   }else if(canVisit){
    if(!source&&!phase[n.id]&&k==='resident')add(walk,walk+1.5,root,plaza,'Гуляет и встречает соседей','walk');
    if(shop&&h%3!==0)add(12,13,shop,'counter','Заходит за покупками','shop');
    if(inn&&h%3===0)add(evening,evening+2,inn,tavernPoint(inn,h),'Отдыхает в таверне','tavern');
   }else if(inn&&(k==='merchant'&&h%2===0||k==='labor'&&h%4===0)){
    add(evening+1,evening+2.5,inn,tavernPoint(inn,h),'Отдыхает после работы','tavern');
   }
   if(!source&&!phase[n.id]&&!extra.length){
    // Local role-specific animation/position, within the current
    // building. No inventing a home or sending a guard out of town.
    const dest=pointOf(home,k==='court'?['dining','reception','throne','interior-centre']:k==='clergy'?['altar','interior-centre']:k==='inn'?['hearth','bar','kitchen']:k==='institution'?['lecture','interior-centre']:k==='merchant'?['counter','forge','alchemy']:['interior-centre','entry']);
    if(dest&&dest!=='entry'&&!['merchant','inn','guard'].includes(k))add(walk,walk+1,home,dest,k==='court'?'Занимается делами при дворе':k==='clergy'?'Занимается делами храма':'Занимается повседневными делами','local');
   }
   routines.set(n.id,{schedule,source,kind:k,extra});
  }
 }
 const minuteOk=m=>Number.isInteger(m)&&m>=0&&m<1440;
 // Equal endpoints are explicitly 24h, including minutes before a.
 function contains(m,a,b){return minuteOk(m)&&minuteOk(a)&&minuteOk(b)&&(a===b||a<b&&m>=a&&m<b||a>b&&(m>=a||m<b));}
 const textTime=m=>minuteOk(m)?String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'):'—';
 const scene=id=>window.MareDungeonMaps?.get(id)||null;
 // Catalogue geometry is immutable; neither NPC movement nor live battle
 // terrain is written to these grids. Reuse it for each destination and
 // position validation instead of constructing it for every NPC.
 const phaseGeometry=new WeakMap();
 function geometry(s){let value=phaseGeometry.get(s);if(!value){value=window.MareSceneData.makeGrid(s);phaseGeometry.set(s,value);}return value;}
 function validPosition(pos){
  if(!pos||typeof pos.sceneId!=='string'||!Number.isInteger(pos.x)||!Number.isInteger(pos.y))return false;
  const s=scene(pos.sceneId);if(!s)return false;
  if(window.MareCityMaps?.get(s.id)&&pos.mapVersion!==window.MareCityMaps.sceneVersion(s.id))return false;
  return G().passable(geometry(s).grid,pos.x,pos.y);
 }
 function position(sceneId,x,y){const p={sceneId,x,y,mapVersion:window.MareCityMaps?.get(sceneId)?window.MareCityMaps.sceneVersion(sceneId):null};if(!validPosition(p))throw Error('Клетка для жителя недоступна.');return p;}
 const phaseCache=new Map(),phaseOccupied=new Map(),destinations=new Map(),allocated=new Set();let destinationsReady=false;
 // Allocate every scheduled destination in a stable order once, reserving
 // both existing living positions and earlier schedule destinations. This
 // avoids all market traders jumping into the same free cell at 06:00.
 function allocate(id,point,npcId){
  const key=id+'|'+point+'|'+npcId;if(phaseCache.has(key))return;
  const s=scene(id),table=/^social-table-(\d+)$/.exec(point),prop=table?tavernTables(s)[Number(table[1])]:null,p=s?.points?.find(x=>x.id===point)||(prop?{x:prop.x+Math.floor(prop.w/2),y:prop.y+Math.floor(prop.h/2)}:null)
   // Mine schedule records retain the original 'works' landmark ID.
   // Individually authored mine plans may call that same working area 'work'.
   // Only the explicit equivalent is accepted; never send a miner to an arbitrary point.
   ||(point==='works'&&s?.dungeon&&s.category==='Шахты'?s.points?.find(x=>x.id==='work'):null)
   ||(point==='entry'?s?.points?.find(x=>x.id===s.entry):null);
  if(!s||!p){phaseCache.set(key,null);return;}
  const {grid,entry}=geometry(s);
  let busy=phaseOccupied.get(id);
  if(!busy){
   busy=new Set([...(s.portals||[]).map(t=>G().key(t.x,t.y)),...C().forScene(id).map(n=>G().key(n.x,n.y))]);
   // Reserve one accessible player interaction cell for each physical
   // workstation across every automatic NPC phase. A single cell may
   // serve several adjacent stations, so compact smithies stay playable.
   const stations=window.MareStations?.list(id)||[],reserved=new Set();
   if(stations.length){
    const seen=G().reachable(grid,entry,null,grid.w*grid.h*5);
    for(const station of stations){
     const choices=new Map();
     for(const c of station.cells)for(let y=c.y-1;y<=c.y+1;y++)for(let x=c.x-1;x<=c.x+1;x++){
      const k=G().key(x,y);if(seen.has(k)&&!busy.has(k)&&window.MareStations.nearby(grid,{x,y},station))choices.set(k,{x,y});
     }
     const key=[...choices.keys()].find(k=>reserved.has(k))||choices.keys().next().value;
     if(key)reserved.add(key);
    }
    for(const k of reserved)busy.add(k);
   }
   phaseOccupied.set(id,busy);
  }
  let found=null;
  for(let r=1;r<=8&&!found;r++)for(let y=p.y-r;y<=p.y+r&&!found;y++)for(let x=p.x-r;x<=p.x+r;x++){
   if(Math.max(Math.abs(x-p.x),Math.abs(y-p.y))!==r||busy.has(G().key(x,y))||!G().passable(grid,x,y)||G().pathFeet(grid,entry,{x,y},null,grid.w*grid.h*5)==null)continue;
   found=position(id,x,y);busy.add(G().key(x,y));break;
  }phaseCache.set(key,found);
 }
 function indexDestinations(){
  if(destinationsReady)return;destinationsReady=true;initRoutines();
  const add=(id,point,npcId)=>{if(!destinations.has(id))destinations.set(id,{rows:[],npcs:new Set()});const d=destinations.get(id);d.rows.push([point,npcId]);d.npcs.add(npcId);};
  // Preserve the original ordering exactly: documented phases first,
  // then routine destinations. Reservations only interact within one map.
  for(const [npcId,intervals] of Object.entries(phase))for(const [, ,id,point] of intervals)add(id,point,npcId);
  for(const [npcId,r] of routines)for(const e of r.extra)add(e.id,e.point,npcId);
 }
 function near(id,point,npcId){
  indexDestinations();
  if(!allocated.has(id)){allocated.add(id);for(const [point,npcId] of destinations.get(id)?.rows||[])allocate(id,point,npcId);}
  return phaseCache.get(id+'|'+point+'|'+npcId)||null;
 }
 function sanitize(id,v){
  if(!C().get(id)||!v||typeof v!=='object')throw Error('Неизвестный житель.');
  const result={};if(typeof v.hidden==='boolean')result.hidden=v.hidden;
  if(v.position!=null){if(!validPosition(v.position))throw Error('Клетка для жителя недоступна или карта обновилась.');result.position=position(v.position.sceneId,v.position.x,v.position.y);}
  if(v.hours!=null){if(!minuteOk(v.hours.from)||!minuteOk(v.hours.to))throw Error('Неверные часы.');result.hours={from:v.hours.from,to:v.hours.to};}
  return result;
 }
 function read(doc){const original={},map={};for(const [id,v] of Object.entries(doc?.overrides||{})){if(!v||typeof v!=='object')continue;const copy={...v};if(copy.position&&!validPosition(copy.position))delete copy.position;try{original[id]=sanitize(id,copy);}catch{}}
  // Merge legacy values first, then current values, so no reset can bring
  // a hidden duplicate back and explicit canonical overrides win conflicts.
  for(const [id,v] of Object.entries(original))if(C().canonicalId(id)!==id)map[C().canonicalId(id)]={...map[C().canonicalId(id)],...v};
  for(const [id,v] of Object.entries(original))if(C().canonicalId(id)===id)map[id]={...map[id],...v};return map;}

 function effective(n,m,overrides={}){
  if(C().canonicalId(n.id)!==n.id)return {...n,hidden:true,available:false,activity:'Прежняя запись того же жителя',routineKind:null,scheduleSource:'alias',schedule:null,custom:false};
  // Use the canonical localized display name for physical records.
  if(n.id==='npc-thaer')n={...n,name:C().activeGet(n.id).name};
  initRoutines();const routine=routines.get(n.id),override=overrides[n.id]||{},base=defaults[n.id]||routine?.schedule,schedule=override.hours?{...override.hours,label:'По расписанию мастера'}:base;
  let p=n.sceneId?{sceneId:n.sceneId,x:n.x,y:n.y}:null,activity=null,kind=null,exact=false;
  if(minuteOk(m)&&!override.position&&phase[n.id])for(const [a,b,id,point] of phase[n.id])if(contains(m,Math.round(a*60)%1440,Math.round(b*60)%1440)){p=near(id,point,n.id)||p;exact=true;break;}
  let available=schedule&&minuteOk(m)?(schedule.intervals||[schedule]).some(h=>contains(m,h.from,h.to)):null;
  if(minuteOk(m)&&!exact&&!override.position&&!override.hours&&override.hidden!==true&&routine){
   for(const e of routine.extra)if(contains(m,Math.round(e.a*60)%1440,Math.round(e.b*60)%1440)){
    // Confirmed opening/working hours retain the source NPC's position.
    // Approximate shopkeepers likewise never abandon a working counter.
    if(available&&((routine.source&&!/^Бодрствует/.test(base?.label||''))||['merchant','inn','court','guard','clergy'].includes(routine.kind)))continue;
    const pos=near(e.id,e.point,n.id);if(!pos)continue;p=pos;activity=e.label+' (приблизительно)';kind=e.kind;break;
   }
  }
  if(override.position&&validPosition(override.position))p=override.position;
  return {...n,...(p||{sceneId:null}),hidden:typeof override.hidden==='boolean'?override.hidden:n.defaultHidden===true,available,schedule:schedule||null,
     activity:activity||(available==null?(schedule?'Общие часы не заданы':'Расписание не задано'):available?schedule.label:(override.hours?'Вне времени мастера':defaults[n.id]?'Вне указанного времени':'Вне приблизительного расписания')),routineKind:kind,scheduleSource:override.hours?'master':defaults[n.id]?'source':routine?'approximate':null,custom:!!Object.keys(override).length};
 }
 // Short, original and clock-deterministic chatter. No Firestore writes,
 // no quests, reputation or commerce. Require local proximity and LOS.
 function conversations(list,m,grid){
  if(!minuteOk(m)||!grid)return [];
  const slot=Math.floor(m/15),candidates=list.filter(n=>!n.hidden&&!n.ghost&&!C().animal(n)&&!excluded(n)&&(n.available!==false||n.routineKind==='tavern'||n.routineKind==='shop')).sort((a,b)=>a.id.localeCompare(b.id));
  const result=[],used=new Set(),spoken=new Set();
  for(const a of candidates){
   if(used.has(a.id)||hash(a.id+'|'+slot)%3!==0)continue;
   const b=candidates.find(b=>b.id!==a.id&&!used.has(b.id)&&G().feet(a,b)<=10&&G().losFigures(grid,a,b));if(!b)continue;
   const tavern=a.routineKind==='tavern'||b.routineKind==='tavern'||/hearth|inn|mare|skeever|bee-barb|drink|netch|silver-blood|four-shields|giant|vilemyr|frostfruit|moorside|windpeak|braidwood|gnisis/.test(a.sceneId);
   const shop=a.routineKind==='shop'||b.routineKind==='shop';
   const lines=a.child||b.child?['Пойдём посмотрим?','Как дела?','Встретимся позже!']:shop?['Есть что-нибудь свежее?','Что сегодня привезли?','Спасибо, загляну ещё.']:tavern?['Присядем у огня?','Как прошёл день?','Какие нынче новости?','Хорошо здесь после дороги.','Закажем что-нибудь к ужину?','Как давно мы не виделись!']:['Добрый день!','Как идут дела?','Слышал новости?','До встречи вечером!'];
   const start=hash(a.id+b.id+slot)%lines.length,text=lines.map((_,i)=>lines[(start+i)%lines.length]).find(t=>!spoken.has(t));if(!text)continue;spoken.add(text);result.push({speaker:a.id,listener:b.id,text});used.add(a.id);used.add(b.id);if(result.length>=3)break;
  }return result;
 }
 function routineAudit(){initRoutines();return [...routines].map(([id,r])=>({id,source:r.source,kind:r.kind,extra:r.extra.map(e=>({...e,position:near(e.id,e.point,id)}))}));}
 function forScene(id,m,overrides={}){
  indexDestinations();const visitors=destinations.get(id)?.npcs;
  // A resident can only arrive from their catalogue location, a known
  // phase/routine destination, or a master position override. Keep the
  // catalogue order and compute the same authoritative effective record;
  // unrelated settlements need no position allocation or pathfinding.
  return C().active.filter(n=>(n.sceneId||null)===id||visitors?.has(n.id)||overrides[n.id]?.position?.sceneId===id).map(n=>effective(n,m,overrides)).filter(n=>n.sceneId===id&&!n.hidden);
 }
 function auditDestinations(){const issues=[];for(const [npcId,intervals] of Object.entries(phase))for(const [, ,id,point] of intervals){const dest=near(id,point,npcId);if(!dest||!validPosition(dest))issues.push({npcId,sceneId:id,point});}return issues;}
 function format(s){return !s?'Не задано':s.intervals?s.intervals.map(h=>format(h)).join(', '):s.from===s.to?'Круглосуточно':textTime(s.from)+'–'+textTime(s.to);}
 window.MareNpcSchedule={defaults,contains,position,validPosition,sanitize,read,effective,forScene,textTime,format,auditDestinations,conversations,routineAudit};
})();
