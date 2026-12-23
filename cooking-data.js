// ============================================================================
// COOKING-DATA.JS — ингредиенты и рецепты (из листа «Кулинария и еда»)
// ============================================================================

const cookingIngredients = {
    "Куриная грудка": { price: 3, weight: 0.2, category: "Еда (сырое)" },
    "Мясо устрицы": { price: 1, weight: 0.1, category: "Еда (сырое)" },
    "Собачатина": { price: 3, weight: 0.2, category: "Еда (сырое)" },
    "Мясо хоркера": { price: 3, weight: 1.0, category: "Еда (сырое)" },
    "Конина": { price: 3, weight: 2.0, category: "Еда (сырое)" },
    "Козий окорок": { price: 3, weight: 1.0, category: "Еда (сырое)" },
    "Хобот мамонта": { price: 6, weight: 3.0, category: "Еда (сырое)" },
    "Фазанья грудка": { price: 3, weight: 0.2, category: "Еда (сырое)" },
    "Сырая говядина": { price: 4, weight: 0.2, category: "Еда (сырое)" },
    "Сырая кроличья ножка": { price: 2, weight: 0.1, category: "Еда (сырое)" },
    "Лососина": { price: 3, weight: 0.1, category: "Еда (сырое)" },
    "Оленина": { price: 4, weight: 2.0, category: "Еда (сырое)" },
    "Капуста": { price: 2, weight: 0.25, category: "Еда (сырое)" },
    "Морковь": { price: 1, weight: 0.1, category: "Еда (сырое)" },
    "Тыква": { price: 1, weight: 0.2, category: "Еда (сырое)" },
    "Зелёное яблоко": { price: 3, weight: 0.1, category: "Еда (сырое)" },
    "Лук-порей": { price: 1, weight: 0.1, category: "Еда (сырое)" },
    "Картофель": { price: 1, weight: 0.1, category: "Еда (сырое)" },
    "Красное яблоко": { price: 3, weight: 0.1, category: "Еда (сырое)" },
    "Помидор": { price: 4, weight: 0.1, category: "Еда (сырое)" },
    "Мясо кабана": { price: 2, weight: 1.0, category: "Еда (сырое)" },
    "Мясо пепельного прыгуна": { price: 2, weight: 0.5, category: "Еда (сырое)" },
    "Нога пепельного прыгуна": { price: 2, weight: 1.0, category: "Еда (сырое)" },
    "Пепельный батат": { price: 1, weight: 0.1, category: "Еда (сырое)" },
    "Яблочный пирог": { price: 5, weight: 0.5, category: "Готовый продукт" },
    "Печёный картофель": { price: 2, weight: 0.1, category: "Готовый продукт" },
    "Пирожное с заварным кремом": { price: 4, weight: 0.5, category: "Готовый продукт" },
    "Хлеб": { price: 2, weight: 0.2, category: "Готовый продукт" },
    "Капустный суп": { price: 5, weight: 0.5, category: "Готовый продукт" },
    "Кусок эйдарского сыра": { price: 5, weight: 0.25, category: "Готовый продукт" },
    "Круг эйдарского сыра": { price: 13, weight: 2.0, category: "Готовый продукт" },
    "Кусок козьего сыра": { price: 5, weight: 0.25, category: "Готовый продукт" },
    "Круг козьего сыра": { price: 10, weight: 2.0, category: "Готовый продукт" },
    "Жареный лук-порей": { price: 2, weight: 0.1, category: "Готовый продукт" },
    "Орехи в меду": { price: 2, weight: 0.1, category: "Готовый продукт" },
    "Жареная рыба-убийца": { price: 5, weight: 0.1, category: "Готовый продукт" },
    "Початый круг эйдарского сыра": { price: 10, weight: 2.0, category: "Готовый продукт" },
    "Початый круг козьего сыра": { price: 8, weight: 2.0, category: "Готовый продукт" },
    "Сладкий рулет": { price: 2, weight: 0.1, category: "Готовый продукт" },
    "Вареное мясо кабана": { price: 15, weight: 1, category: "Готовый продукт" },
    "Черновересковый мёд": { price: 25, weight: 0.2, category: "Напиток" },
    "Мёд Хоннинга": { price: 20, weight: 0.5, category: "Напиток" },
    "Вино «Алто»": { price: 12, weight: 0.5, category: "Напиток" },
    "Нордский мёд": { price: 5, weight: 0.5, category: "Напиток" },
    "Коловианский бренди": { price: 100, weight: 0.5, category: "Напиток" },
    "Огненное вино": { price: 137, weight: 0.5, category: "Напиток" },
    "Вино": { price: 7, weight: 0.5, category: "Напиток" },
    "Пряное вино": { price: 7, weight: 0.5, category: "Напиток" },
    "Строс М'Кайский ром": { price: 12, weight: 0.5, category: "Напиток" },
    "Черновересковый мёд отборный": { price: 100, weight: 0.5, category: "Напиток" },
    "Мед с можжевеловыми ягодами": { price: 5, weight: 0.5, category: "Напиток" },
    "Аргонианский эль": { price: 5, weight: 0.5, category: "Напиток" },
    "Вино Джесики": { price: 12, weight: 0.5, category: "Напиток" },
    "Зольный мед (алко)": { price: 50, weight: 0.5, category: "Напиток" },
    "Мацт": { price: 5, weight: 0.5, category: "Напиток" },
    "Суджамма": { price: 10, weight: 0.5, category: "Напиток" },
    "Угольное вино": { price: 15, weight: 0.5, category: "Напиток" },
    "Флин": { price: 15, weight: 0.5, category: "Напиток" },
    "Шейн": { price: 10, weight: 0.5, category: "Напиток" },
    "Красноводная скума": { price: 75, weight: 0.5, category: "Напиток" },
    "Зелье крови": { price: 100, weight: 0.5, category: "Напиток" },
    "Кувшин молока": { price: 2, weight: 1.0, category: "Напиток" },
    "Белянка": { price: 2, weight: 0.333, category: "Алхимия (для готовки)" },
    "Лаванда": { price: 2, weight: 0.1, category: "Алхимия (для готовки)" },
    "Лунный сахар": { price: 50, weight: 0.333, category: "Алхимия (для готовки)" },
    "Лютый гриб": { price: 12, weight: 0.2, category: "Алхимия (для готовки)" },
    "Мора тапинелла": { price: 4, weight: 0.333, category: "Алхимия (для готовки)" },
    "Чеснок": { price: 1, weight: 0.333, category: "Алхимия (для готовки)" },
    "Соль": { price: 2.0, weight: 0.2, category: "Бытовое (для готовки)" },
    "Мешок муки": { price: 1.0, weight: 0.5, category: "Бытовое (для готовки)" },
    "Виноград джазби": { price: 2, weight: 0.2, category: "Алхимия (для готовки)" },
    "Снежные ягоды": { price: 4, weight: 0.1, category: "Алхимия (для готовки)" },
    "Ягоды можжевельника": { price: 1, weight: 0.1, category: "Алхимия (для готовки)" },
    "Масло": { price: 2, weight: 0.2, category: "Бытовое (для готовки)" },
};

const recipes = [
    {
        name: "Капустный суп с картошкой",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 2 }, { name: "Картофель", qty: 3 }, { name: "Лук-порей", qty: 2 }, { name: "Капуста", qty: 2 }],
        effect: "+20 хп на 75 ходов"
    },
    {
        name: "Томатный суп",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 2 }, { name: "Помидор", qty: 3 }, { name: "Чеснок", qty: 1 }, { name: "Лук-порей", qty: 2 }],
        effect: "+10 урона заклинаний на 75 ходов"
    },
    {
        name: "Похлёбка из капусты и яблок",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 1 }, { name: "Красное яблоко", qty: 3 }, { name: "Капуста", qty: 2 }],
        effect: "+10 урона для атак ближнего боя на 75 ходов"
    },
    {
        name: "Говяжья похлёбка",
        weight: 0.5,
        price: 28,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 2 }, { name: "Сырая говядина", qty: 1 }, { name: "Морковь", qty: 2 }, { name: "Чеснок", qty: 1 }],
        effect: "+20 хп на 75 ходов"
    },
    {
        name: "Овощной суп",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Капуста", qty: 2 }, { name: "Картофель", qty: 3 }, { name: "Лук-порей", qty: 2 }, { name: "Помидор", qty: 2 }],
        effect: "+10% к сопротивлению ядам на 75 ходов"
    },
    {
        name: "Похлёбка из оленины",
        weight: 0.5,
        price: 28,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 2 }, { name: "Оленина", qty: 1 }, { name: "Картофель", qty: 3 }, { name: "Лук-порей", qty: 2 }],
        effect: "+5 к скорости на 75 ходов"
    },
    {
        name: "Похлёбка из хоркера",
        weight: 0.5,
        price: 28,
        needsWater: true,
        ingredients: [{ name: "Лаванда", qty: 1 }, { name: "Помидор", qty: 3 }, { name: "Чеснок", qty: 1 }, { name: "Мясо хоркера", qty: 1 }],
        effect: "+20 к брони на 75 ходов"
    },
    {
        name: "Эльсвейрское фондю",
        weight: 0.5,
        price: 25,
        needsWater: false,
        ingredients: [{ name: "Круг эйдарского сыра", qty: 2 }, { name: "Лунный сахар", qty: 1 }, { name: "Аргонианский эль", qty: 1 }], // эль — по таблице; в игре он один
        effect: "Запас магии увеличен на 25 на 75 ходов"
    },
    {
        name: "Суп из молюсков",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Картофель", qty: 2 }, { name: "Мясо устрицы", qty: 3 }, { name: "Соль", qty: 1 }],
        effect: "шанс 10 % поглотить заклинания на 75 ходов"
    },
    {
        name: "Чесночный хлеб",
        weight: 0.5,
        price: 25,
        needsWater: false,
        ingredients: [{ name: "Хлеб", qty: 1 }, { name: "Чеснок", qty: 1 }, { name: "Масло", qty: 1 }],
        effect: "+25% сопротивления к болезням на 75 ходов"
    },
    {
        name: "Булка плетенка",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Мешок муки", qty: 2 }, { name: "Соль", qty: 1 }],
        effect: "+20 переносимого веса на 75 ходов"
    },
    {
        name: "Картофельный хлеб",
        weight: 0.5,
        price: 25,
        needsWater: false,
        ingredients: [{ name: "Хлеб", qty: 1 }, { name: "Картофель", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Соль", qty: 1 }],
        effect: "+20% сопротивления к ядам на 75 ходов"
    },
    {
        name: "Слойка с яблоками",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Зелёное яблоко", qty: 2 }, { name: "Красное яблоко", qty: 2 }],
        effect: "+10 к урону через броню на 75 ходов"
    },
    {
        name: "Слойка с ланвандой",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Лунный сахар", qty: 2 }, { name: "Лаванда", qty: 2 }],
        effect: "+10% сопротивления к магии на 75 ходов"
    },
    {
        name: "Слойка с курцей",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Куриная грудка", qty: 2 }, { name: "Лук-порей", qty: 2 }, { name: "Чеснок", qty: 1 }, { name: "Соль", qty: 1 }],
        effect: "+5% к физическому урону на 75 ходов"
    },
    {
        name: "Пирог с виноградом",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Виноград джазби", qty: 5 }],
        effect: "+10% сопротивления к огню на 75 ходов"
    },
    {
        name: "Пирог с снежными ягодами",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Снежные ягоды", qty: 5 }],
        effect: "+10% сопротивления к холоду на 75 ходов"
    },
    {
        name: "Пирог с можевельником",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Ягоды можжевельника", qty: 5 }],
        effect: "+10% сопротивления к электричеству на 75 ходов"
    },
    {
        name: "Похлёбка из лютого гриба",
        weight: 0.5,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Лютый гриб", qty: 1 }, { name: "Чеснок", qty: 1 }, { name: "Кувшин молока", qty: 1 }],
        effect: "+20 хп на 75 ходов"
    },
    {
        name: "Похлёбка из белянки",
        weight: 0.5,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Белянка", qty: 1 }, { name: "Чеснок", qty: 1 }, { name: "Кувшин молока", qty: 1 }],
        effect: "+30 мп на 75 ходов"
    },
    {
        name: "Похлёбка из мора тапинеллы",
        weight: 0.5,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мора тапинелла", qty: 1 }, { name: "Чеснок", qty: 1 }, { name: "Кувшин молока", qty: 1 }],
        effect: "+5 к скорости на 75 ходов"
    },
    // ---- Новые рецепты (23): рыба Anniversary Edition + выпечка и мясные блюда. Названия рыб — официальные русские. ----
    {
        name: "Рыбный пирог с хисткарпом",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Хисткарп", qty: 3 }, { name: "Куриное яйцо", qty: 2 }],
        effect: "Запас магии увеличен на 20 на 75 ходов"
    },
    {
        name: "Слойка с бойцовой рыбкой",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Бойцовая рыбка", qty: 2 }, { name: "Лук-порей", qty: 2 }, { name: "Соль", qty: 1 }],
        effect: "+20 переносимого веса на 75 ходов"
    },
    {
        name: "Уха из сиродильского лопатохвоста",
        weight: 0.5,
        price: 25,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 2 }, { name: "Сиродильский лопатохвост", qty: 2 }, { name: "Картофель", qty: 3 }, { name: "Чеснок", qty: 1 }],
        effect: "+15% к сопротивлению ядам на 75 ходов"
    },
    {
        name: "Запечённый серебристый окунь",
        weight: 0.5,
        price: 30,
        needsWater: false,
        ingredients: [{ name: "Серебристый окунь", qty: 2 }, { name: "Масло", qty: 1 }, { name: "Соль", qty: 1 }, { name: "Помидор", qty: 2 }],
        effect: "+10% сопротивления к холоду на 75 ходов"
    },
    {
        name: "Пряный суп с абесинским окунем",
        weight: 0.5,
        price: 28,
        needsWater: true,
        ingredients: [{ name: "Соль", qty: 1 }, { name: "Абесинский окунь", qty: 2 }, { name: "Кувшин молока", qty: 1 }, { name: "Лунный сахар", qty: 1 }],
        effect: "+10 урона заклинаний на 75 ходов"
    },
    {
        name: "Лавандовый кекс",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 2 }, { name: "Масло", qty: 1 }, { name: "Лаванда", qty: 3 }, { name: "Кувшин молока", qty: 1 }],
        effect: "+15% к сопротивлению магии на 75 ходов"
    },
    {
        name: "Морковный пирог с глазурью",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Морковь", qty: 4 }, { name: "Кувшин молока", qty: 1 }],
        effect: "Запас магии увеличен на 20 на 75 ходов"
    },
    {
        name: "Чесночное пюре",
        weight: 0.5,
        price: 25,
        needsWater: false,
        ingredients: [{ name: "Картофель", qty: 4 }, { name: "Чеснок", qty: 2 }, { name: "Масло", qty: 1 }, { name: "Соль", qty: 1 }],
        effect: "+20 к броне на 75 ходов"
    },
    {
        name: "Праздничный ягодный пудинг",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Снежные ягоды", qty: 3 }, { name: "Ягоды можжевельника", qty: 3 }, { name: "Кувшин молока", qty: 1 }, { name: "Масло", qty: 1 }],
        effect: "+10% к сопротивлению огню и холоду на 75 ходов"
    },
    {
        name: "Запечённая тыква с травами",
        weight: 0.5,
        price: 25,
        needsWater: false,
        ingredients: [{ name: "Тыква", qty: 1 }, { name: "Лаванда", qty: 2 }, { name: "Соль", qty: 1 }, { name: "Чеснок", qty: 1 }],
        effect: "+25% к сопротивлению болезням на 75 ходов"
    },
    {
        name: "Заливное из золотой рыбки",
        weight: 0.5,
        price: 35,
        needsWater: true,
        ingredients: [{ name: "Золотая рыбка", qty: 2 }, { name: "Соль", qty: 1 }, { name: "Морковь", qty: 2 }, { name: "Чеснок", qty: 1 }],
        effect: "+1 к броскам Красноречия на 75 ходов"
    },
    {
        name: "Пирог с карпом",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Карп", qty: 2 }, { name: "Лук-порей", qty: 2 }, { name: "Соль", qty: 1 }],
        effect: "+30 переносимого веса на 75 ходов"
    },
    {
        name: "Похлёбка из сома",
        weight: 0.5,
        price: 28,
        needsWater: true,
        ingredients: [{ name: "Сом", qty: 1 }, { name: "Картофель", qty: 3 }, { name: "Лук-порей", qty: 2 }, { name: "Соль", qty: 2 }],
        effect: "+20 хп на 75 ходов"
    },
    {
        name: "Прозрачное суфле из стеклянного окуня",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Стеклянный окунь", qty: 2 }, { name: "Кувшин молока", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Чеснок", qty: 1 }],
        effect: "+2 к кубам на Скрытность на 75 ходов"
    },
    {
        name: "Слойка с полярным гольцом",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Полярный голец", qty: 2 }, { name: "Снежные ягоды", qty: 3 }, { name: "Соль", qty: 1 }],
        effect: "+15% к сопротивлению холоду на 75 ходов"
    },
    {
        name: "Имперский мясной рулет",
        weight: 1,
        price: 45,
        needsWater: false,
        ingredients: [{ name: "Сырая говядина", qty: 2 }, { name: "Мешок муки", qty: 1 }, { name: "Чеснок", qty: 1 }, { name: "Куриное яйцо", qty: 2 }],
        effect: "+20 к урону для атак ближнего боя на 75 ходов"
    },
    {
        name: "Запеканка трех сыров",
        weight: 1,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Круг козьего сыра", qty: 1 }, { name: "Круг эйдарского сыра", qty: 1 }, { name: "Кувшин молока", qty: 1 }, { name: "Картофель", qty: 2 }],
        effect: "Запас здоровья увеличен на 25 на 75 ходов"
    },
    {
        name: "Охотничье рагу с можжевельником",
        weight: 0.5,
        price: 30,
        needsWater: true,
        ingredients: [{ name: "Оленина", qty: 1 }, { name: "Ягоды можжевельника", qty: 3 }, { name: "Морковь", qty: 2 }, { name: "Соль", qty: 1 }],
        effect: "+5% к физическому урону на 75 ходов"
    },
    {
        name: "Яблочно-лавандовый тарт",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Зелёное яблоко", qty: 2 }, { name: "Красное яблоко", qty: 2 }, { name: "Мешок муки", qty: 1 }, { name: "Лаванда", qty: 2 }],
        effect: "Запас магии увеличен на 25 на 75 ходов"
    },
    {
        name: "Суп из стража-рыбы",
        weight: 0.5,
        price: 28,
        needsWater: true,
        ingredients: [{ name: "Страж-рыба", qty: 2 }, { name: "Капуста", qty: 2 }, { name: "Лук-порей", qty: 2 }, { name: "Соль", qty: 1 }],
        effect: "+25% к сопротивлению ядам на 75 ходов"
    },
    {
        name: "Слойка с нежным лирохвостым окунем",
        weight: 0.5,
        price: 35,
        needsWater: false,
        ingredients: [{ name: "Мешок муки", qty: 1 }, { name: "Масло", qty: 1 }, { name: "Лирохвостый окунь", qty: 2 }, { name: "Снежные ягоды", qty: 3 }],
        effect: "+15% к сопротивлению магии на 75 ходов"
    },
    {
        name: "Жаркое из мелководного окуня",
        weight: 0.5,
        price: 30,
        needsWater: false,
        ingredients: [{ name: "Мелководный окунь", qty: 2 }, { name: "Картофель", qty: 3 }, { name: "Масло", qty: 1 }, { name: "Чеснок", qty: 1 }],
        effect: "+25 к броне на 75 ходов"
    },
    {
        name: "Пряное филе рыбы-ангела",
        weight: 0.5,
        price: 40,
        needsWater: false,
        ingredients: [{ name: "Рыба-ангел", qty: 2 }, { name: "Лунный сахар", qty: 1 }, { name: "Кувшин молока", qty: 1 }, { name: "Соль", qty: 1 }],
        effect: "+1 к броскам Иллюзии и Восстановления на 75 ходов"
    }
];

// Блюдо, которое получится, если игрок готовит без рецепта / не угадал состав.
// Источник: свод правил, раздел "Кулинария и еда".
const failedDish = { name: "Похлёбка", weight: 0.5, price: 10, effect: "+10 хп на 75 ходов" };

// ---------------------------------------------------------------------------
// Блюдо без рецепта («импровизация»). Сила считается от ЦЕНЫ ингредиентов:
//  • овощи/фрукты, готовые продукты, бытовое (соль, мука, масло) → бафф макс. ХП;
//  • алхимия для готовки (травы, грибы, ягоды) и напитки → бафф макс. МП;
//  • сырое мясо/рыба/яйца → тоже бафф ХП (в котле они идут на пользу). А вот съесть их СЫРЫМИ, без котла, — минус ХП (eatAnyFood).
// Потолок блюда (hpCap/mpCap) слабее лучших рецептов (+20 хп / +30 мп на 75 ходов), короче по времени (50), до 9 единиц в котле;
// пока навык Кулинария < minSkill, блюдо без рецепта вообще не даёт эффекта —
// чтобы достичь потолка, нужны дорогие продукты. Все числа — в COOK_IMPROV, подкручивай тут.
// ---------------------------------------------------------------------------
// 2026-10-30 (просьба Никиты): базовые свойства продуктов в КУЛИНАРИИ +20% (propBoost; алхимия не затронута — у неё своя таблица свойств),
// потолок блюда без рецепта поднят в ту же меру (15 → 18, иначе прибавка упиралась бы в потолок); готовые блюда по рецепту сильнее на dishBoost (+20%).
const COOK_IMPROV = { maxUnits: 9, duration: 50, minSkill: 20, hpCap: 18, mpCap: 18, eatRawLoss: 10, propBoost: 1.2, dishBoost: 0.2 };
const COOK_VEG = ["Капуста", "Морковь", "Тыква", "Зелёное яблоко", "Лук-порей", "Картофель", "Красное яблоко", "Помидор", "Пепельный батат"];
function improvisedDish(potMap) {
    const CK = window.cookingIngredients || {};
    let hp = 0, mp = 0, price = 0, units = 0;
    Object.keys(potMap || {}).forEach(name => {
        const q = potMap[name] || 0, ing = CK[name];
        if (!ing || q <= 0) return;
        const pr = ing.price || 0, cat = ing.category || '';
        units += q; price += pr * q;
        let h = 0, m = 0;
        if (cat === 'Еда (сырое)') { if (COOK_VEG.includes(name)) h = Math.max(1, Math.round(pr)); else h = Math.max(1, Math.round(pr)); }
        else if (cat === 'Готовый продукт') h = Math.max(1, Math.round(pr * 0.8));
        else if (cat === 'Бытовое (для готовки)') h = Math.max(1, Math.round(pr * 0.5));
        else if (cat.indexOf('Алхимия') === 0) m = Math.max(1, Math.round(pr * 0.6));
        else if (cat === 'Напиток') m = Math.max(1, Math.round(pr * 0.2));
        hp += h * q; mp += m * q;
    });
    hp = Math.round(hp * COOK_IMPROV.propBoost); mp = Math.round(mp * COOK_IMPROV.propBoost);
    return {
        hp: Math.min(COOK_IMPROV.hpCap, hp), mp: Math.min(COOK_IMPROV.mpCap, mp),
        price: Math.max(1, Math.round(price)), units
    };
}
// Сырое мясо/рыба/яйцо (не овощ и не фрукт): в котле — плюс к ХП, просто съеденное — минус.
function isRawMeat(name) { name = String(name || "").replace(/#stolen$/, ""); const ing = (window.cookingIngredients || {})[name]; return !!ing && ing.category === 'Еда (сырое)' && !COOK_VEG.includes(name); }
window.isRawMeat = isRawMeat;
window.COOK_IMPROV = COOK_IMPROV;
window.improvisedDish = improvisedDish;

window.cookingIngredients = cookingIngredients;
window.recipes = recipes;
window.failedDish = failedDish;

// Узкий разбор именно пищевого эффекта, включая сохранённые блюда со старым текстом.
// Не передаём описания рыбы/ингредиентов в общий парсер заклинаний.
function cookEffectFields(text) {
    const t = String(text || '').split(/\s+\+\s+/)[0].trim();
    const d = t.match(/(\d+)\s*ход/i);
    if (!d && !/^\+\s*\d+\s*(?:хп|мп)$/i.test(t)) return null;
    const value = Number((t.match(/\d+/) || [])[0]);
    if (!(value > 0) || !(Number(d?.[1] || 75) > 0)) return null;
    const fields = {};
    if (/\bхп\b/i.test(t) || /запас здоровья/i.test(t) || /(?:^|\s)хп(?:\s|$)/i.test(t)) fields.hp = value;
    else if (/запас магии|(?:^|\s)мп(?:\s|$)/i.test(t)) fields.mp = value;
    else if (/к скорости/i.test(t)) fields.speed = value;
    else if (/к брон[ие]/i.test(t)) fields.armor = value;
    else if (/переносимого веса/i.test(t)) fields.weight = value;
    else if (/урона? заклинаний/i.test(t)) fields.foodSpellFlat = value;
    else if (/урона? (?:для )?атак ближнего боя|к урону для атак ближнего боя/i.test(t)) fields.foodMeleeFlat = value;
    else if (/урону через броню/i.test(t)) fields.foodTrueDmg = value;
    else if (/физическому урону/i.test(t)) fields.percentEffects = [{type:'weaponDamagePercent',value}];
    else if (/поглотить заклинани/i.test(t)) fields.foodAbsorb = value;
    else if (/сопротивлени/i.test(t)) {
        const types = [];
        for (const [pattern,key] of [[/огн/i,'fire'],[/холод/i,'frost'],[/электрич/i,'shock'],[/яд/i,'poison'],[/болезн/i,'disease'],[/магии/i,'magic'],[/стрел и болтов/i,'arrow']]) if (pattern.test(t)) types.push(key);
        if (!types.length) return null;
        fields.res = Object.fromEntries(types.map(k => [k,value]));
    } else if (/к (?:броскам|кубам)/i.test(t)) {
        const skills = [];
        for (const [pattern,name] of [[/Краснореч/i,'Красноречие'],[/Скрытност/i,'Скрытность'],[/Иллюзи/i,'Иллюзия'],[/Восстановлен/i,'Восстановление']]) if (pattern.test(t)) skills.push(name);
        if (!skills.length) return null;
        fields.foodSkillRolls = skills.map(skill => ({skill,value}));
    } else return null;
    return {turnsRemaining:Number(d?.[1] || 75), ...fields};
}
window.cookEffectFields = cookEffectFields;
