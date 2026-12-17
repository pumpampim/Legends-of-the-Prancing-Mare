// ============================================================================
// SKILL-BOOKS-DATA.JS — 90 книг умений Skyrim (по 5 на каждый из 18 реальных
// навыков — Кулинария не считается, у неё книг умений в ваниле нет). Названия и
// распределение по навыкам — с вики (UESP/Steam guide). Вес у всех книг = 1 (это
// подтверждённый факт из UESP). Цена — не найдена по каждой книге отдельно,
// поставлена единая 50 септимов (это подтверждённый вики-порог: "обычно 50 и выше",
// им как раз и отличают книгу умения от обычной книги в игре).
// Названия — по-русски (как в русской локализации, где помню её точно; часть — мой перевод); оригинал — в nameEn.
// ============================================================================
const skillBooksData = [
    { name: "Игра за ужином", nameEn: "A Game at Dinner", category: "Книга умения", weight: 1, price: 50, skill: "Алхимия" },
    { name: "De Rerum Dirennis", nameEn: "De Rerum Dirennis", category: "Книга умения", weight: 1, price: 50, skill: "Алхимия" },
    { name: "Руководство травника по Скайриму", nameEn: "Herbalist's Guide to Skyrim", category: "Книга умения", weight: 1, price: 50, skill: "Алхимия" },
    { name: "Маннимарко, король червей", nameEn: "Mannimarco, King of Worms", category: "Книга умения", weight: 1, price: 50, skill: "Алхимия" },
    { name: "Песнь алхимиков", nameEn: "Song of the Alchemists", category: "Книга умения", weight: 1, price: 50, skill: "Алхимия" },
    { name: "Дыхание под водой", nameEn: "Breathing Water", category: "Книга умения", weight: 1, price: 50, skill: "Изменение" },
    { name: "Дочь Нибена", nameEn: "Daughter of the Niben", category: "Книга умения", weight: 1, price: 50, skill: "Изменение" },
    { name: "Реальность и прочие заблуждения", nameEn: "Reality & Other Falsehoods", category: "Книга умения", weight: 1, price: 50, skill: "Изменение" },
    { name: "Ситис", nameEn: "Sithis", category: "Книга умения", weight: 1, price: 50, skill: "Изменение" },
    { name: "Лунный Лорхан", nameEn: "The Lunar Lorkhan", category: "Книга умения", weight: 1, price: 50, skill: "Изменение" },
    { name: "Отец Нибена", nameEn: "Father Of The Niben", category: "Книга умения", weight: 1, price: 50, skill: "Стрельба" },
    { name: "Чёрная стрела, т. 2", nameEn: "The Black Arrow, V2", category: "Книга умения", weight: 1, price: 50, skill: "Стрельба" },
    { name: "Золотая лента за заслуги", nameEn: "The Gold Ribbon of Merit", category: "Книга умения", weight: 1, price: 50, skill: "Стрельба" },
    { name: "Урок меткости", nameEn: "The Marksmanship Lesson", category: "Книга умения", weight: 1, price: 50, skill: "Стрельба" },
    { name: "Вернакк и Бурлор", nameEn: "Vernaccus and Bourlor", category: "Книга умения", weight: 1, price: 50, skill: "Стрельба" },
    { name: "Танец в огне, т. 2", nameEn: "A Dance In Fire, v2", category: "Книга умения", weight: 1, price: 50, skill: "Блокирование" },
    { name: "Битва у Красной горы", nameEn: "Battle of Red Mountain", category: "Книга умения", weight: 1, price: 50, skill: "Блокирование" },
    { name: "Смертельный удар Аберанита", nameEn: "Death Blow of Abernanit", category: "Книга умения", weight: 1, price: 50, skill: "Блокирование" },
    { name: "Зеркало", nameEn: "The Mirror", category: "Книга умения", weight: 1, price: 50, skill: "Блокирование" },
    { name: "Воин", nameEn: "Warrior", category: "Книга умения", weight: 1, price: 50, skill: "Блокирование" },
    { name: "2920, Начало морозов, т. 10", nameEn: "2920, Frostfall, v10", category: "Книга умения", weight: 1, price: 50, skill: "Колдовство" },
    { name: "2920, Огонь очага, т. 9", nameEn: "2920, Hearth Fire, v9", category: "Книга умения", weight: 1, price: 50, skill: "Колдовство" },
    { name: "Лиминальные мосты", nameEn: "Liminal Bridges", category: "Книга умения", weight: 1, price: 50, skill: "Колдовство" },
    { name: "Двери Обливиона", nameEn: "The Doors of Oblivion", category: "Книга умения", weight: 1, price: 50, skill: "Колдовство" },
    { name: "Атака воина", nameEn: "The Warrior's Charge", category: "Книга умения", weight: 1, price: 50, skill: "Колдовство" },
    { name: "Гипотетическое предательство", nameEn: "A Hypothetical Treachery", category: "Книга умения", weight: 1, price: 50, skill: "Разрушение" },
    { name: "Ужас замка Ксир", nameEn: "Horror of Castle Xyr", category: "Книга умения", weight: 1, price: 50, skill: "Разрушение" },
    { name: "Тайна Талары, т. 3", nameEn: "Mystery of Talara, v3", category: "Книга умения", weight: 1, price: 50, skill: "Разрушение" },
    { name: "Ответ на речь Беро", nameEn: "Response to bero's speech", category: "Книга умения", weight: 1, price: 50, skill: "Разрушение" },
    { name: "Искусство боевой магии", nameEn: "The Art of War Magic", category: "Книга умения", weight: 1, price: 50, skill: "Разрушение" },
    { name: "Трагедия в чёрном", nameEn: "A Tragedy in Black", category: "Книга умения", weight: 1, price: 50, skill: "Зачарование" },
    { name: "Каталог зачарований брони", nameEn: "Catalogue of Armor Enchantments", category: "Книга умения", weight: 1, price: 50, skill: "Зачарование" },
    { name: "Каталог зачарований оружия", nameEn: "Catalogue of Weapon Enchantments", category: "Книга умения", weight: 1, price: 50, skill: "Зачарование" },
    { name: "Учебник зачарователя", nameEn: "Enchanter's Primer", category: "Книга умения", weight: 1, price: 50, skill: "Зачарование" },
    { name: "Тайны близнецов", nameEn: "Twin Secrets", category: "Книга умения", weight: 1, price: 50, skill: "Зачарование" },
    { name: "2920, Середина года, т. 6", nameEn: "2920, MidYear, v6", category: "Книга умения", weight: 1, price: 50, skill: "Тяжелая броня" },
    { name: "Химарвамидиум", nameEn: "Chimarvamidium", category: "Книга умения", weight: 1, price: 50, skill: "Тяжелая броня" },
    { name: "Сказание Халлгерда", nameEn: "Hallgerd's Tale", category: "Книга умения", weight: 1, price: 50, skill: "Тяжелая броня" },
    { name: "Орсиниум и орки", nameEn: "Orsinium and the Orcs", category: "Книга умения", weight: 1, price: 50, skill: "Тяжелая броня" },
    { name: "Рыцари Девяти", nameEn: "The Knights of the Nine", category: "Книга умения", weight: 1, price: 50, skill: "Тяжелая броня" },
    { name: "2920, Рассвет, т. 2", nameEn: "2920, Sun's Dawn, v2", category: "Книга умения", weight: 1, price: 50, skill: "Иллюзия" },
    { name: "До эпохи людей", nameEn: "Before the Ages of Man", category: "Книга умения", weight: 1, price: 50, skill: "Иллюзия" },
    { name: "Случай в Некроме", nameEn: "Incident at Necrom", category: "Книга умения", weight: 1, price: 50, skill: "Иллюзия" },
    { name: "Тайна Талары, т. 4", nameEn: "Mystery of Talara, Part 4", category: "Книга умения", weight: 1, price: 50, skill: "Иллюзия" },
    { name: "Чёрная магия перед судом", nameEn: "The Black Arts On Trial", category: "Книга умения", weight: 1, price: 50, skill: "Иллюзия" },
    { name: "Лёд и хитин", nameEn: "Ice and Chitin", category: "Книга умения", weight: 1, price: 50, skill: "Легкая броня" },
    { name: "Последний танец Йорнибрета", nameEn: "Jornibret's Last Dance", category: "Книга умения", weight: 1, price: 50, skill: "Легкая броня" },
    { name: "Рислав Праведный", nameEn: "Rislav The Righteous", category: "Книга умения", weight: 1, price: 50, skill: "Легкая броня" },
    { name: "Арьергард", nameEn: "The Rear Guard", category: "Книга умения", weight: 1, price: 50, skill: "Легкая броня" },
    { name: "Беженцы", nameEn: "The Refugees", category: "Книга умения", weight: 1, price: 50, skill: "Легкая броня" },
    { name: "Успехи во взломе", nameEn: "Advances in Lockpicking", category: "Книга умения", weight: 1, price: 50, skill: "Взлом" },
    { name: "Правильное устройство замков", nameEn: "Proper Lock Design", category: "Книга умения", weight: 1, price: 50, skill: "Взлом" },
    { name: "Избыток воров", nameEn: "Surfeit of Thieves", category: "Книга умения", weight: 1, price: 50, skill: "Взлом" },
    { name: "Запертая комната", nameEn: "The Locked Room", category: "Книга умения", weight: 1, price: 50, skill: "Взлом" },
    { name: "Королева-волчица, т. 1", nameEn: "The Wolf Queen, v1", category: "Книга умения", weight: 1, price: 50, skill: "Взлом" },
    { name: "2920, Утренняя звезда, т. 1", nameEn: "2920, Morning Star, v1", category: "Книга умения", weight: 1, price: 50, skill: "Одноручное оружие" },
    { name: "Огонь и тьма", nameEn: "Fire and Darkness", category: "Книга умения", weight: 1, price: 50, skill: "Одноручное оружие" },
    { name: "Этикет булавы", nameEn: "Mace Etiquette", category: "Книга умения", weight: 1, price: 50, skill: "Одноручное оружие" },
    { name: "Ночь над Сентинелом", nameEn: "Night Falls on Sentinel", category: "Книга умения", weight: 1, price: 50, skill: "Одноручное оружие" },
    { name: "Важность места", nameEn: "The Importance of Where", category: "Книга умения", weight: 1, price: 50, skill: "Одноручное оружие" },
    { name: "Эйвар Поющий Камню", nameEn: "Aevar Stone-Singer", category: "Книга умения", weight: 1, price: 50, skill: "Карманные кражи" },
    { name: "Нищий", nameEn: "Beggar", category: "Книга умения", weight: 1, price: 50, skill: "Карманные кражи" },
    { name: "Как лучше воровать", nameEn: "Guide to Better Thieving", category: "Книга умения", weight: 1, price: 50, skill: "Карманные кражи" },
    { name: "Похищенные тени", nameEn: "Purloined Shadows", category: "Книга умения", weight: 1, price: 50, skill: "Карманные кражи" },
    { name: "Вор", nameEn: "Thief", category: "Книга умения", weight: 1, price: 50, skill: "Карманные кражи" },
    { name: "2920, Руки дождя, т. 4", nameEn: "2920, Rain's Hand, v4", category: "Книга умения", weight: 1, price: 50, skill: "Восстановление" },
    { name: "Тайна Талары, т. 2", nameEn: "Mystery of Talara, v 2", category: "Книга умения", weight: 1, price: 50, skill: "Восстановление" },
    { name: "Расовая филогения", nameEn: "Racial Phylogeny", category: "Книга умения", weight: 1, price: 50, skill: "Восстановление" },
    { name: "Исход", nameEn: "The Exodus", category: "Книга умения", weight: 1, price: 50, skill: "Восстановление" },
    { name: "Против солнца", nameEn: "Withershins", category: "Книга умения", weight: 1, price: 50, skill: "Восстановление" },
    { name: "Сердце Черима", nameEn: "Cherim's Heart", category: "Книга умения", weight: 1, price: 50, skill: "Кузнечное дело" },
    { name: "Ковка тяжёлой брони", nameEn: "Heavy Armor Forging", category: "Книга умения", weight: 1, price: 50, skill: "Кузнечное дело" },
    { name: "Последние ножны Акраша", nameEn: "Last Scabbard of Akrash", category: "Книга умения", weight: 1, price: 50, skill: "Кузнечное дело" },
    { name: "Ковка лёгкой брони", nameEn: "Light Armor Forging", category: "Книга умения", weight: 1, price: 50, skill: "Кузнечное дело" },
    { name: "Вызов бронника", nameEn: "The Armorer's Challenge", category: "Книга умения", weight: 1, price: 50, skill: "Кузнечное дело" },
    { name: "2920, Конец урожая, т. 8", nameEn: "2920, Last Seed, v8", category: "Книга умения", weight: 1, price: 50, skill: "Скрытность" },
    { name: "Легенда о доме Крейтли", nameEn: "Legend of Krately House", category: "Книга умения", weight: 1, price: 50, skill: "Скрытность" },
    { name: "Священный свидетель", nameEn: "Sacred Witness", category: "Книга умения", weight: 1, price: 50, skill: "Скрытность" },
    { name: "Красная кухонная книга", nameEn: "The Red Kitchen Reader", category: "Книга умения", weight: 1, price: 50, skill: "Скрытность" },
    { name: "Три вора", nameEn: "Three Thieves", category: "Книга умения", weight: 1, price: 50, skill: "Скрытность" },
    { name: "2920, Второе зерно, т. 5", nameEn: "2920, Second Seed, v5", category: "Книга умения", weight: 1, price: 50, skill: "Красноречие" },
    { name: "Танец в огне, т. 6", nameEn: "A Dance in Fire, v6", category: "Книга умения", weight: 1, price: 50, skill: "Красноречие" },
    { name: "Танец в огне, т. 7", nameEn: "A Dance in Fire, v7", category: "Книга умения", weight: 1, price: 50, skill: "Красноречие" },
    { name: "Биография королевы-волчицы", nameEn: "Biography of the Wolf Queen", category: "Книга умения", weight: 1, price: 50, skill: "Красноречие" },
    { name: "Игра в покупки", nameEn: "The Buying Game", category: "Книга умения", weight: 1, price: 50, skill: "Красноречие" },
    { name: "Битва у Санкр Тора", nameEn: "Battle of Sancre Tor", category: "Книга умения", weight: 1, price: 50, skill: "Двуручное оружие" },
    { name: "Король", nameEn: "King", category: "Книга умения", weight: 1, price: 50, skill: "Двуручное оружие" },
    { name: "Песнь Хрормира", nameEn: "Song Of Hrormir", category: "Книга умения", weight: 1, price: 50, skill: "Двуручное оружие" },
    { name: "Легендарный Санкр Тор", nameEn: "The Legendary Sancre Tor", category: "Книга умения", weight: 1, price: 50, skill: "Двуручное оружие" },
    { name: "Слова и философия", nameEn: "Words and Philosophy", category: "Книга умения", weight: 1, price: 50, skill: "Двуручное оружие" },
];
window.skillBooksData = skillBooksData;

// Старые сейвы и база могли хранить английское название: поиск книги по любому из двух имён.
window.skillBookByAnyName = function (n) { return (window.skillBooksData || []).find(b => b.name === n || b.nameEn === n) || null; };

// У старых стопок ключом служило название, иногда с суффиксом #stolen.
window.skillBookForItem = function (item) {
    if (!item || /^(Свит|Том заклинания|Книги заклинаний|Книги$|Книга$)/i.test(item.category || '')) return null;
    const keys = [item.itemId, item.id, item.name, item.nameEn];
    for (const key of keys) {
        if (!key) continue;
        const book = window.skillBookByAnyName(String(key).split('#')[0].trim());
        if (book) return book;
    }
    return item.category === 'Книга умения' && item.skill ? item : null;
};
