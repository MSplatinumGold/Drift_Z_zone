import {
  AeroKit,
  CarBaseSpecs,
  EffectiveCarStats,
  TechModuleNode,
  TireCompound,
  TuningPreset,
  TuningSettings,
  TuningSliderKey,
  VisualCustomization,
} from '../types/game';

/**
 * Индивидуальные деревья модулей строго по эпохе (1965–1968) для каждой машины:
 * у каждой машины своё число улучшений в ветках (0, 1, 2 или 3 ступени).
 * Для классики 60-х исключены турбо-наддув, закись азота (NOS) и современные GT-крылья.
 */
const CAR_TECH_TREES: Record<string, TechModuleNode[]> = {
  // 1955 Datsun 120 Pickup: 9 узлов (5 сток + 4 доработки эпохи)
  jp_datsun_120_1955: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток D10 0.86L', shortDesc: 'Карбюратор Hitachi, 25 л.с. на низах', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Блок 988cc C-серии', shortDesc: '+16% л.с., +15% момент, +400 об/мин', xpCost: 240, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.15, redlineAdd: 400 }, unlocksSliders: [] },

    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Грузовая главная пара 4.875', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Усил. сцепление и пара 4.38', shortDesc: 'Быстрее на прямой, открывает пару', xpCost: 190, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },

    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Рессоры стандарт', shortDesc: 'Мягкий ход по гравию и грунту', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Рессоры Heavy-Duty', shortDesc: 'Стабилизация кормы, +4° выворот', xpCost: 210, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 4 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },

    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Грузовая резина 14"', shortDesc: 'Барабанные тормоза вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Усил. тормозные барабаны', shortDesc: '+20% тормоза, +5% держак на грунте', xpCost: 180, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.2, gripMul: 1.05 }, unlocksSliders: ['brakeBalance', 'tirePressure'] },

    { id: 'body_1', branch: 'body', tier: 1, name: 'Бортовой кузов 120', shortDesc: '620 кг, стальная платформа', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
  ],

  // 1961 Toyota Publica P10: 10 узлов (5 сток + 5 доработок эпохи)
  jp_publica_p10_1961: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток оппозитник 0.7L', shortDesc: 'Карбюратор Aisan, 28 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Мотор 2U 800cc', shortDesc: '+18% л.с., +14% момент, +450 об/мин', xpCost: 220, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.14, redlineAdd: 450 }, unlocksSliders: [] },

    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Синхронизированные передачи', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.10', shortDesc: 'Живой разгон в городе, открывает пару', xpCost: 160, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },

    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Штатная торсионная', shortDesc: 'Комфортная мягкая настройка', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Усил. амортизаторы', shortDesc: 'Меньше раскачки, +4° выворот', xpCost: 180, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 4 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },

    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диагональные шины', shortDesc: 'Базовый держак для комфорта', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Спорт-диагоналки 12"', shortDesc: '+18% тормоза, +5% держак', xpCost: 150, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.18, gripMul: 1.05 }, unlocksSliders: ['brakeBalance', 'tirePressure'] },

    { id: 'body_1', branch: 'body', tier: 1, name: 'Стоковый кузов UP10', shortDesc: '580 кг, 2-дверный седан', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Разгруженный багажник', shortDesc: '-18 кг массы, передний фартук', xpCost: 160, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -18, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1965 Toyota Sports 800 (UP15): 10 узлов (5 сток + 5 реальных доработок эпохи)
  jp_sports800_1965: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток оппозитник 0.8L', shortDesc: 'Заводские 2U (45 л.с., 2 карбюратора)', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Жиклёры и выпуск 2-1', shortDesc: '+7% л.с., +6% момент, +200 об/мин', xpCost: 340, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.07, torqueMul: 1.06, redlineAdd: 200 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Гоночный распредвал и ГБЦ', shortDesc: '+13% л.с., +10% момент, +350 об/мин (атмо)', xpCost: 780, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.13, torqueMul: 1.10, redlineAdd: 350 }, unlocksSliders: [] },

    // В 1965 на UP15 не ставился спортивный редуктор / LSD — ветка без улучшений
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Открытый дифференциал (улучшений эпохи нет)', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },

    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Заводская торсионная', shortDesc: 'Штатная мягкая настройка', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Усиленные амортизаторы', shortDesc: 'Собраннее ход, +4° выворот', xpCost: 360, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 4 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },

    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диагональные шины 60-х', shortDesc: 'Барабанные тормоза вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Передние диски и радиалки', shortDesc: '+24% тормоза, +5% сцепление (Dunlop Racing)', xpCost: 380, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.24, gripMul: 1.05, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },

    { id: 'body_1', branch: 'body', tier: 1, name: 'Стоковый кузов с бамперами', shortDesc: '580 кг, стандартный обвес', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение и передняя губа', shortDesc: '-25 кг массы, алюминиевая губа', xpCost: 420, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -25, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1966 Toyota Corolla KE10: 12 узлов
  jp_corolla_ke10_1966: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток Type K 1.1L', shortDesc: 'Базовый нижневальный 60 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Сдвоенные Weber и паук 4-2-1', shortDesc: '+7% л.с., +6% момент, +220 об/мин', xpCost: 480, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.07, torqueMul: 1.06, redlineAdd: 220 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Облегчённый маховик и вал', shortDesc: '+14% л.с., +11% момент, +400 об/мин (атмо)', xpCost: 1120, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.14, torqueMul: 1.11, redlineAdd: 400 }, unlocksSliders: [] },

    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Главная пара 4.11, открытый дифф', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая главная пара 4.30', shortDesc: 'Более бодрый разгон, открывает пару', xpCost: 460, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },

    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Заводские стойки', shortDesc: 'Передний MacPherson, задние рессоры', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Спорт-пружины и амортизаторы', shortDesc: '+4° выворот, настройка клиренса', xpCost: 480, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 4 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'sus_3', branch: 'suspension', tier: 3, name: 'Доработка сошек и развал', shortDesc: '+10° выворот (реалистичный), развал', xpCost: 1080, requires: ['sus_2'], col: 2, row: 2, bonuses: { steerAngleAddDeg: 10 }, unlocksSliders: ['steerAngle', 'frontCamber', 'rearCamber'] },

    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Уличная резина 60-х', shortDesc: 'Стандартные барабанные тормоза', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Передние диски и радиалки', shortDesc: '+25% тормоза, +6% сцепление', xpCost: 490, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.25, gripMul: 1.06, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },

    { id: 'body_1', branch: 'body', tier: 1, name: 'Стоковый кузов седана', shortDesc: '700 кг, хром-бамперы', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение и передняя губа', shortDesc: '-28 кг массы, передний фартук', xpCost: 560, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -28, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1968 Datsun 510 (L16): 14 узлов (самый богатый раллийный потенциал эпохи)
  jp_datsun_510_1968: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток L16 1.6L', shortDesc: 'Рядная четвёрка SOHC (96 л.с.)', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Сдвоенные SU / Mikuni и выпуск', shortDesc: '+8% л.с., +7% момент, +250 об/мин', xpCost: 620, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.08, torqueMul: 1.07, redlineAdd: 250 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Расточка 1.8L и спорт-вал', shortDesc: '+16% л.с., +14% момент, +450 об/мин (атмо)', xpCost: 1480, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.14, redlineAdd: 450 }, unlocksSliders: [] },

    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Открытый редуктор R160', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.11 / 4.38', shortDesc: 'Открывает настройку главной пары', xpCost: 580, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Механический LSD (R160)', shortDesc: 'Открывает блокировку дифференциала', xpCost: 1320, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },

    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Заводская подвеска IRS', shortDesc: 'Независимая задняя подвеска', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Винтовые пружины и амортизаторы', shortDesc: '+4° выворот, пружины и клиренс', xpCost: 620, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 4 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'sus_3', branch: 'suspension', tier: 3, name: 'Раллийная геометрия и развал', shortDesc: '+12° выворот, развал перед/зад', xpCost: 1380, requires: ['sus_2'], col: 2, row: 2, bonuses: { steerAngleAddDeg: 12 }, unlocksSliders: ['steerAngle', 'frontCamber', 'rearCamber'] },

    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Уличная резина 60-х', shortDesc: 'Передние диски / задние барабаны', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Вентилируемые передние диски', shortDesc: '+28% эффективность тормозов', xpCost: 560, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.28, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'tir_3', branch: 'tires', tier: 3, name: 'Гоночные радиалки 60-х', shortDesc: '+9% сцепление (исторический S-состав)', xpCost: 1420, requires: ['tir_2'], col: 2, row: 3, bonuses: { gripMul: 1.09, brakeMul: 1.34, tireCompoundUnlock: 'semislick' }, unlocksSliders: [] },

    { id: 'body_1', branch: 'body', tier: 1, name: 'Стоковый кузов 510', shortDesc: '912 кг, классический седан', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Фендеры и утиный хвост', shortDesc: '-32 кг, исторический пакет BRE', xpCost: 1180, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -32, downforceAdd: 0.14, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1958 Subaru 360 (K111): 7 узлов
  jp_subaru_360_1958: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 356cc 2T', shortDesc: 'Заднемоторный 2-цилиндровый 25 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Портинг Young SS', shortDesc: '+24% л.с., +18% момент, +500 об/мин', xpCost: 240, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.24, torqueMul: 1.18, redlineAdd: 500 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Лёгкий задний редуктор', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Торсионная штатная', shortDesc: 'Мягкая подвеска для кей-кара', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Шины 10"', shortDesc: 'Узкие барабаны по кругу', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Стеклопластиковая крыша', shortDesc: '430 кг, ультралёгкий кузов', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Полировка ретро-хрома', shortDesc: '-14 кг, облегчённые бамперы', xpCost: 180, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -14, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1955 Toyota Crown RS: 9 узлов
  jp_toyota_crown_rs_1955: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток Type R 1.5L', shortDesc: 'Моментная нижневальная четвёрка 48 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Двойной карбюратор', shortDesc: '+15% л.с., +12% момент, +350 об/мин', xpCost: 340, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.15, torqueMul: 1.12, redlineAdd: 350 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 3-ст. / 4-ст. КПП', shortDesc: 'Усиленный задний мост', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.30', shortDesc: 'Улучшает динамику тяжёлого седана', xpCost: 220, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Комфортная подвеска', shortDesc: 'Мягкие пружины и рессоры', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Передний стабилизатор', shortDesc: 'Меньше кренов, +4° выворот', xpCost: 250, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 4 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Шины с белой полосой', shortDesc: 'Барабаны вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Усил. накладки тормозов', shortDesc: '+20% тормоза, +5% зацеп', xpCost: 210, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.2, gripMul: 1.05 }, unlocksSliders: ['brakeBalance', 'tirePressure'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Рамный кузов Crown RS', shortDesc: '1210 кг, классический седан', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
  ],

  // 1959 Datsun Bluebird 310: 9 узлов
  jp_datsun_bluebird_310_1959: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток E1 1.2L', shortDesc: 'Рядная четвёрка 48 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Выпускной паук 4-1', shortDesc: '+14% л.с., +11% момент, +350 об/мин', xpCost: 310, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.14, torqueMul: 1.11, redlineAdd: 350 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток КПП 4-ст.', shortDesc: 'Короткий городской ряд', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.11', shortDesc: 'Быстрее на трассе', xpCost: 210, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Пружины стандарт', shortDesc: 'Передняя независимая подвеска', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Пружины жёсткие', shortDesc: 'Собраннее дуги, +5° выворот', xpCost: 240, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 5 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Дорожные шины 13"', shortDesc: 'Штатная резина эпохи', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Радиалки 13"', shortDesc: '+18% тормоза, +6% держак', xpCost: 200, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.18, gripMul: 1.06 }, unlocksSliders: ['brakeBalance', 'tirePressure'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Bluebird P310', shortDesc: '880 кг, 4-дверный седан', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
  ],

  // 1964 Honda S600: 10 узлов
  jp_honda_s600_1964: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток DOHC 0.6L', shortDesc: '4 карбюратора Keihin, 8500 об/мин', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Впускные дудки RSC', shortDesc: '+14% л.с., +10% момент, +450 об/мин', xpCost: 360, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.14, torqueMul: 1.10, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Цепной привод КПП', shortDesc: '4-ст. сближенный ряд', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Усил. цепи редуктора', shortDesc: 'Надёжнее в жёстких перекладках', xpCost: 260, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Торсионы сток', shortDesc: 'Лёгкое родстерное шасси', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Торсионы Sport', shortDesc: 'Быстрый отклик, +6° выворот', xpCost: 290, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 6 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Спорт-диагоналки 13"', shortDesc: 'Базовый комплект', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Dunlop Racing 13"', shortDesc: '+22% тормоза, +6% держак', xpCost: 250, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.22, gripMul: 1.06, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Открытый кузов AS285', shortDesc: '715 кг, родстер', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Алюминиевый капот', shortDesc: '-24 кг с передней оси', xpCost: 280, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -24, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1964 Isuzu Bellett 1600 GT: 10 узлов
  jp_isuzu_bellett_gt_1964: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 1.6L Twin-Carb', shortDesc: 'Два карбюратора SU, 90 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Распредвал GT-R spec', shortDesc: '+15% л.с., +12% момент, +400 об/мин', xpCost: 460, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.15, torqueMul: 1.12, redlineAdd: 400 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '4-ст. КПП GT', shortDesc: 'Короткий ряд с напольной кулисой', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.10', shortDesc: 'Бодрый выход из заноса', xpCost: 340, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Независимая задняя ось', shortDesc: 'Штатная раллийная настройка', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Пружины Rally', shortDesc: '+7° выворот и клиренс', xpCost: 360, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 7 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диагоналки 13"', shortDesc: 'Передние дисковые тормоза', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Радиалки 1965', shortDesc: '+24% тормоза, +7% зацеп', xpCost: 320, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.24, gripMul: 1.07, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов купе PR90', shortDesc: '935 кг, чёрный капот', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение Rally', shortDesc: '-28 кг, передний фартук', xpCost: 340, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -28, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1965 Prince Skyline 2000GT-B (S54B): 10 узлов
  jp_prince_skyline_s54b_1965: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток G7 2.0L I6', shortDesc: '3×Weber 40DCOE, 125 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Поршни высокой степени', shortDesc: '+15% л.с., +12% момент, +450 об/мин', xpCost: 620, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.15, torqueMul: 1.12, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП GT-B', shortDesc: 'Растянутый ряд под 180 км/ч', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Дифференциал LSD', shortDesc: 'Уверенная тяга в скольжении', xpCost: 480, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Заводская подвеска GT', shortDesc: 'Удлинённый передок под I6', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Пружины Fuji GT', shortDesc: '+8° выворот и развал', xpCost: 460, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 8 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'frontCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Шины GT 13"', shortDesc: 'Передние диски Dunlop', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Радиалки Dunlop', shortDesc: '+25% тормоза, +7% держак', xpCost: 420, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.25, gripMul: 1.07, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Седан S54B', shortDesc: '1070 кг, длинный нос', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение салона GT', shortDesc: '-35 кг, передняя губа', xpCost: 410, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -35, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1967 Mazda Cosmo Sport (L10A): 10 узлов
  jp_mazda_cosmo_sport_1967: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток ротор 10A', shortDesc: 'Первый серийный 2-секционный 110 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: '10A Series II + портинг', shortDesc: '+16% л.с., +12% момент, +600 об/мин', xpCost: 740, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.12, redlineAdd: 600 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '4-ст. КПП Cosmo', shortDesc: 'Ритмичный ряд под ротор', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: '5-ст. КПП и LSD', shortDesc: 'Открывает пару и блокировку', xpCost: 620, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Де-Дион сзади', shortDesc: 'Точная устойчивость на дуге', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Винтовые стойки', shortDesc: '+10° выворот и развал', xpCost: 580, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 10 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Радиалки 14"', shortDesc: 'Передние диски в стоке', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Спортивные слики 60-х', shortDesc: '+28% тормоза, +9% зацеп', xpCost: 540, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.28, gripMul: 1.09, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов L10A', shortDesc: '940 кг, обтекаемое купе', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение Marathon', shortDesc: '-32 кг, передняя губа', xpCost: 520, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -32, downforceAdd: 0.1, hasAeroOption: true, bodyKitUnlock: 'street_lip' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1967 Toyota 2000GT (MF10): 10 узлов
  jp_toyota_2000gt_1967: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 3M 2.0L DOHC', shortDesc: '3×Mikuni Solex, 150 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Спецификация Yatabe', shortDesc: '+18% л.с., +14% момент, +500 об/мин', xpCost: 920, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.14, redlineAdd: 500 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП MF10', shortDesc: 'Спортивный LSD в базе', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.62', shortDesc: 'Регулировка пары и блокировки', xpCost: 760, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Двойные рычаги вкруг', shortDesc: 'Идеальная развесовка 49/51', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Шасси Speed Trial', shortDesc: '+10° выворот и развал', xpCost: 740, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 10 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Дисковые тормоза вкруг', shortDesc: 'Штатная резина GT 15"', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Гоночные радиалки 15"', shortDesc: '+30% тормоза, +10% держак', xpCost: 680, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.30, gripMul: 1.10, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Аэрокузов 2000GT', shortDesc: '1120 кг, низкий фастбек', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение Shelby GT', shortDesc: '-38 кг, аэропакет', xpCost: 680, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -38, downforceAdd: 0.14, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1968 Toyota Hilux RN10: 8 узлов
  jp_toyota_hilux_1968: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 2R 1.5L', shortDesc: 'Тяговитый пикап-мотор 70 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Свап блока 12R 1.6L', shortDesc: '+16% л.с., +15% момент, +400 об/мин', xpCost: 420, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.15, redlineAdd: 400 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Сток 4-ст. КПП', shortDesc: 'Надёжная пара 4.625', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Листовые рессоры', shortDesc: 'Мягкий ход по грунту', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Рессоры Baja', shortDesc: 'Меньше пробоев, +6° выворот', xpCost: 340, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 6 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Грузовые шины 14"', shortDesc: 'Барабаны вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Всесезонка M+S 14"', shortDesc: '+20% тормоза, +7% зацеп', xpCost: 280, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.20, gripMul: 1.07 }, unlocksSliders: ['brakeBalance', 'tirePressure'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Стальной кузов RN10', shortDesc: '1040 кг, бортовая платформа', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
  ],

  // 1969 Datsun 240Z (HS30): 11 узлов
  jp_datsun_240z_1969: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток L24 2.4L I6', shortDesc: 'Два Hitachi SU, 151 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Коллектор 6-2-1 + вал', shortDesc: '+16% л.с., +14% момент, +450 об/мин', xpCost: 890, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.14, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП S30', shortDesc: 'Длинные трассовые передачи', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Блокировка R180 LSD', shortDesc: 'Открывает пару и блокировку', xpCost: 680, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Независимая вкруг', shortDesc: 'Сбалансированное купе S30', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Винтовые койловеры ZG', shortDesc: '+10° выворот и клиренс', xpCost: 620, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 10 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Шины GT 14"', shortDesc: 'Передние диски в базе', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Спорт-радиалки S30', shortDesc: '+28% тормоза, +9% зацеп', xpCost: 590, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.28, gripMul: 1.09, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Fairlady 240Z', shortDesc: '1080 кг, длинный фастбек', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Фендеры ZG + передняя губа', shortDesc: '-36 кг, аэропакет 432', xpCost: 640, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -36, downforceAdd: 0.14, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1969 Nissan Skyline GT-R (PGC10 Hakosuka): 10 узлов
  jp_nissan_skyline_gtr_1969: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток S20 2.0L DOHC', shortDesc: '3×Mikuni PHH, 160 л.с. на 7000', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Гоночная настройка S20', shortDesc: '+18% л.с., +13% момент, +600 об/мин', xpCost: 980, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.13, redlineAdd: 600 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП + LSD', shortDesc: 'Заводской спортивный редуктор', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.63', shortDesc: 'Открывает главную пару и LSD', xpCost: 720, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Спортивная подвеска GT-R', shortDesc: 'Жёсткие пружины с завода', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Стойки Fuji Spec', shortDesc: '+12° выворот и развал', xpCost: 680, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 12 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диски + радиалки GT-R', shortDesc: 'Заводские 14" шины', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Гоночный состав Fuji', shortDesc: '+30% тормоза, +10% держак', xpCost: 640, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.30, gripMul: 1.10, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Hakosuka PGC10', shortDesc: '1120 кг, легендарный GT-R', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Расширители KPGC', shortDesc: '-40 кг, обвес GT-R', xpCost: 680, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -40, downforceAdd: 0.16, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // === ЭПОХА III (1972–1977): «Классика 70-х» ===

  // 1974 Honda Civic 1200 RS (SB1): 11 узлов
  jp_honda_civic_1974: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток EB1 1.2L Twin-Carb', shortDesc: 'Два Keihin CV, 76 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Впуск Mugen + паук 4-2-1', shortDesc: '+11% л.с., +9% момент, +350 об/мин', xpCost: 680, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.11, torqueMul: 1.09, redlineAdd: 350 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Вал 280° и кованые поршни', shortDesc: '+18% л.с., +13% момент, +550 об/мин', xpCost: 1320, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.13, redlineAdd: 550 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП Civic RS', shortDesc: 'Чёткий короткий ряд FWD', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Пара 4.50 + сцепление', shortDesc: 'Бодрый отклик на выходе', xpCost: 620, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Стойки MacPherson вкруг', shortDesc: 'Лёгкий и острый хэтчбек', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры и стабилизатор', shortDesc: '+8° выворот и развал', xpCost: 640, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 8 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'frontCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Уличные радиалки 12"', shortDesc: 'Передние диски в базе', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики Bridgestone 70-х', shortDesc: '+28% тормоза, +9% зацеп', xpCost: 600, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.28, gripMul: 1.09, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Хэтчбек SB1 RS', shortDesc: '685 кг, ультралёгкий кузов', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Фартук RS и капот стеклопластик', shortDesc: '-26 кг, передняя губа', xpCost: 640, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -26, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1972 Mazda Savanna RX-3 (S124A): 12 узлов
  jp_mazda_rx3_1972: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток ротор 12A', shortDesc: '2-секционный ротор, 120 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Портинг 12A + выпуск', shortDesc: '+15% л.с., +12% момент, +600 об/мин', xpCost: 840, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.15, torqueMul: 1.12, redlineAdd: 600 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Bridge-port + Weber 48IDA', shortDesc: '+22% л.с., +16% момент, +850 об/мин', xpCost: 1620, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.22, torqueMul: 1.16, redlineAdd: 850 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП Savanna GT', shortDesc: 'Спортивный ряд под ротор', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.10', shortDesc: 'Открывает главную пару', xpCost: 720, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Дифференциал 2-way LSD', shortDesc: 'Уверенный угол в перекладках', xpCost: 1280, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Заводское шасси S124A', shortDesc: 'MacPherson / листовые рессоры', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Racing Beat', shortDesc: '+11° выворот и развал', xpCost: 780, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 11 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Спорт-радиалки 13"', shortDesc: 'Передние дисковые тормоза', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Слики Katayama GT', shortDesc: '+30% тормоза, +10% держак', xpCost: 740, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.30, gripMul: 1.10, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов купе RX-3', shortDesc: '885 кг, лёгкая корма', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Фендеры IMSA + губа', shortDesc: '-35 кг, аэропакет', xpCost: 760, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -35, downforceAdd: 0.14, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1972 Datsun Bluebird-U 1800 SSS (P610, коллекционная): 11 узлов
  jp_datsun_bluebird_610_1972: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток L18 1.8L Twin-Carb', shortDesc: 'Два SU карбюратора, 115 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Расточка 2.0L L20B + выпуск', shortDesc: '+14% л.с., +13% момент, +450 об/мин', xpCost: 620, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.14, torqueMul: 1.13, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Сдвоенные Solex 44PHH', shortDesc: '+20% л.с., +15% момент, +600 об/мин', xpCost: 1120, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.20, torqueMul: 1.15, redlineAdd: 600 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП SSS', shortDesc: 'Спортивный ряд P610', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.11 + LSD', shortDesc: 'Тяга и контроль в заносе', xpCost: 560, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Независимая подвеска IRS', shortDesc: 'Наследие Datsun 510', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Пружины Safari Rally', shortDesc: '+10° выворот и развал', xpCost: 540, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 10 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Радиалки 14"', shortDesc: 'Передние дисковые тормоза', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Гоночные Dunlop 14"', shortDesc: '+29% тормоза, +9% зацеп', xpCost: 520, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.29, gripMul: 1.09, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Седан Bluebird-U P610', shortDesc: '1010 кг, жёсткий кузов', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение SSS + спойлер', shortDesc: '-36 кг, передний фартук', xpCost: 540, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -36, downforceAdd: 0.12, hasAeroOption: true, bodyKitUnlock: 'street_lip' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1973 Toyota Hilux RN20 (коллекционная): 10 узлов
  jp_toyota_hilux_rn20_1973: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 12R 1.6L', shortDesc: 'Тяговитая четвёрка 83 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Свап 18R 2.0L + паук', shortDesc: '+18% л.с., +16% момент, +450 об/мин', xpCost: 540, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.16, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '4-ст. усиленная КПП', shortDesc: 'Грузовая пара 4.375', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Дифференциал LSD + пара', shortDesc: 'Лучше старт и угол на грунте', xpCost: 460, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Листовые рессоры RN20', shortDesc: 'Энергоёмкий ход', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Амортизаторы Baja 70s', shortDesc: '+8° выворот и клиренс', xpCost: 440, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 8 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Грузовые радиалки 14"', shortDesc: 'Базовый комплект', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Диски спереди + A/T 14"', shortDesc: '+26% тормоза, +9% зацеп', xpCost: 420, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.26, gripMul: 1.09, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Стальной кузов RN20', shortDesc: '1085 кг, бортовая платформа', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчённые борта + губа', shortDesc: '-42 кг с задней оси', xpCost: 420, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -42, bodyKitUnlock: 'street_lip' }, unlocksSliders: [] },
  ],

  // 1973 Toyota Celica 2000GT LB (RA25): 12 узлов
  jp_toyota_celica_lb_1973: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 18R-G 2.0L DOHC', shortDesc: '2×Mikuni Solex, 145 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Валы TRD + выпуск 4-2-1', shortDesc: '+16% л.с., +13% момент, +550 об/мин', xpCost: 980, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.13, redlineAdd: 550 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Голова Yamaha 2.2L stroker', shortDesc: '+24% л.с., +18% момент, +700 об/мин', xpCost: 1840, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.24, torqueMul: 1.18, redlineAdd: 700 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП P51', shortDesc: 'Классический ряд GT', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.30', shortDesc: 'Быстрый выход из дуги', xpCost: 840, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Гоночный TRD LSD', shortDesc: 'Полный контроль задней оси', xpCost: 1460, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Подвеска GT Liftback', shortDesc: 'Устойчивость на высокой скорости', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Винтовые койловеры TRD', shortDesc: '+12° выворот и развал', xpCost: 920, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 12 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Шины GT 14"', shortDesc: 'Передние диски в базе', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики Bridgestone RA25', shortDesc: '+32% тормоза, +11% зацеп', xpCost: 880, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.32, gripMul: 1.11, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Лифтбек RA25', shortDesc: '1030 кг, фастбек', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Обвес TRD + дактейл', shortDesc: '-40 кг, аэропакет Gr.4', xpCost: 900, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -40, downforceAdd: 0.16, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1973 Nissan Skyline GT-R (Kenmeri KPGC110): 12 узлов
  jp_nissan_skyline_gtr_1973: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток S20 2.0L DOHC', shortDesc: '3×Mikuni PHH, 160 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Настройка S20 Spec-B', shortDesc: '+17% л.с., +14% момент, +600 об/мин', xpCost: 1080, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.17, torqueMul: 1.14, redlineAdd: 600 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Гоночная сборка Fuji 2.0', shortDesc: '+25% л.с., +19% момент, +750 об/мин', xpCost: 1980, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.25, torqueMul: 1.19, redlineAdd: 750 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП + LSD GT-R', shortDesc: 'Заводской спортивный редуктор', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Пара 4.63 + усил. сцепление', shortDesc: 'Быстрое раскручивание S20', xpCost: 920, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Блокировка 2-way Nismo', shortDesc: 'Чистое скольжение тяжёлой кормы', xpCost: 1580, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Широкое шасси KPGC110', shortDesc: 'Расширенная колея 1.40 м', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Racing Works', shortDesc: '+13° выворот и развал', xpCost: 980, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 13 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Дисковые тормоза вкруг', shortDesc: 'Штатная резина GT-R 14"', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Гоночные слики Dunlop GT-R', shortDesc: '+34% тормоза, +12% зацеп', xpCost: 920, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.34, gripMul: 1.12, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Kenmeri GT-R', shortDesc: '1145 кг, редкое купе KPGC110', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Фендеры Racing + спойлер', shortDesc: '-46 кг, аэропакет Gr.5', xpCost: 940, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -46, downforceAdd: 0.18, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // === ЭПОХА IV (1978–1983): «Турбо и клин 80-х» ===

  // 1983 Honda City Turbo II (AA): 12 узлов
  jp_honda_city_turbo2_1983: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток ER Turbo 1.2L', shortDesc: 'Интеркулер + PGM-FI, 110 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Чип PGM-FI и даунпайп', shortDesc: '+15% л.с., +14% момент, буст', xpCost: 1180, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.15, torqueMul: 1.14, redlineAdd: 400, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Турбина IHI RHB5 + фронтал', shortDesc: '+24% л.с., +22% момент, +600 об/мин', xpCost: 2240, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.24, torqueMul: 1.22, redlineAdd: 600, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП Bulldog', shortDesc: 'Усиленный ряд FWD', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.12', shortDesc: 'Быстрее выход с буста', xpCost: 980, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Винтовой LSD FWD', shortDesc: 'Зацеп на разгоне в повороте', xpCost: 1760, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Широкая колея Turbo II', shortDesc: 'Жёсткие стойки Bulldog', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Mugen', shortDesc: '+10° выворот и развал', xpCost: 1080, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 10 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'frontCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Радиалки 13" Turbo', shortDesc: 'Вентилируемые передние диски', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики Yokohama Advan', shortDesc: '+34% тормоза, +12% зацеп', xpCost: 1040, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.34, gripMul: 1.12, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Широкий кузов Bulldog', shortDesc: '735 кг, горб интеркулера', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Облегчение One-Make Cup', shortDesc: '-32 кг, обвес Turbo II', xpCost: 1020, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -32, downforceAdd: 0.14, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1978 Mazda Savanna RX-7 (SA22C / FB): 12 узлов
  jp_mazda_rx7_fb_1978: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток ротор 12A SA22C', shortDesc: '130 л.с., идеальная развесовка 50/50', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Street-port 12A + выхлоп', shortDesc: '+16% л.с., +13% момент, +650 об/мин', xpCost: 1380, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.13, redlineAdd: 650 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: '12A Turbo swap (1983 spec)', shortDesc: '+28% л.с., +22% момент, +850 об/мин', xpCost: 2560, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.28, torqueMul: 1.22, redlineAdd: 850, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП RX-7 FB', shortDesc: 'Спортивный ряд под 7800 об/мин', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.10 / 4.44', shortDesc: 'Настройка пары и отклик', xpCost: 1180, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Дифференциал 2-way LSD', shortDesc: 'Стабильный затяжной дрифт', xpCost: 2040, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Шасси SA22C (50/50)', shortDesc: 'Лёгкое сбалансированное купе', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Racing Beat FB', shortDesc: '+13° выворот и развал', xpCost: 1260, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 13 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диски вкруг + радиалки 14"', shortDesc: 'Отличный баланс торможения', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики Bridgestone Potenza', shortDesc: '+35% тормоза, +12% зацеп', xpCost: 1220, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.35, gripMul: 1.12, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Клиновидный кузов FB', shortDesc: '1005 кг, слепые фары', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Обвес Group B + спойлер', shortDesc: '-42 кг, аэропакет IMSA', xpCost: 1240, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -42, downforceAdd: 0.18, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1982 Toyota Chaser TwinCam 24 (GX61): 12 узлов
  jp_toyota_chaser_gx61_1982: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 1G-GEU 2.0L DOHC', shortDesc: '24 клапана, 160 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Выпуск 6-2-1 + валы TRD', shortDesc: '+16% л.с., +14% момент, +550 об/мин', xpCost: 1480, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.14, redlineAdd: 550 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Свап 1G-GTE Twin-Turbo', shortDesc: '+29% л.с., +24% момент, +700 об/мин', xpCost: 2740, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.29, torqueMul: 1.24, redlineAdd: 700, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП W55', shortDesc: 'Прочная коробка под дрифт', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.56', shortDesc: 'Агрессивный срыв в занос', xpCost: 1280, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Заварка / 2-way LSD', shortDesc: 'Предсказуемая дуга длинного седана', xpCost: 2180, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Независимая подвеска GX61', shortDesc: 'Комфорт и длинная база 2.65 м', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры и сошки Shakotan', shortDesc: '+14° выворот и развал', xpCost: 1360, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 14 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диски вкруг 14"', shortDesc: 'Двухцветный классический седан', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Шины Potenza RE86', shortDesc: '+34% тормоза, +12% зацеп', xpCost: 1300, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.34, gripMul: 1.12, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Седан Chaser GX61', shortDesc: '1145 кг, чистая геометрия 80-х', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Губа, пороги и дактейл', shortDesc: '-46 кг, уличный аэропакет', xpCost: 1340, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -46, downforceAdd: 0.16, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1981 Toyota Celica Supra (MA61 / A60): 12 узлов
  jp_toyota_supra_a60_1981: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 5M-GEU 2.8L DOHC', shortDesc: 'Большая шестёрка, 170 л.с., 235 Н·м', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Вал TRD + впуск 60 мм', shortDesc: '+17% л.с., +16% момент, +500 об/мин', xpCost: 1680, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.17, torqueMul: 1.16, redlineAdd: 500 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Турбо-кит HKS + интеркулер', shortDesc: '+30% л.с., +26% момент, +650 об/мин', xpCost: 3080, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.30, torqueMul: 1.26, redlineAdd: 650, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП W58', shortDesc: 'Надёжная коробка GT', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.10', shortDesc: 'Тяга 2.8L на каждой передаче', xpCost: 1460, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Усил. LSD MA61 2-way', shortDesc: 'Плавный дымный угол', xpCost: 2480, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Шасси Supra P-Type', shortDesc: 'Широкая колея 1.46 м, IRS', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры TRD A60', shortDesc: '+14° выворот и развал', xpCost: 1520, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 14 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Вентил. диски + 215 мм', shortDesc: 'Широкие шины GT в базе', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики Advan A008', shortDesc: '+36% тормоза, +13% зацеп', xpCost: 1480, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.36, gripMul: 1.13, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Широкий лифтбек MA61', shortDesc: '1235 кг, чёрные расширители', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Group A + жалюзи', shortDesc: '-54 кг, антикрыло и губа', xpCost: 1540, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -54, downforceAdd: 0.20, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1983 Nissan Skyline 2000RS-Turbo (DR30): 12 узлов
  jp_nissan_skyline_dr30_1983: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток FJ20ET 2.0L Turbo', shortDesc: 'DOHC 16V Turbo, 190 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Интеркулер Turbo-C (205 л.с.)', shortDesc: '+16% л.с., +15% момент, буст', xpCost: 1840, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.15, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Спецификация Gr.5 Silhouette', shortDesc: '+32% л.с., +26% момент, +700 об/мин', xpCost: 3420, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.32, torqueMul: 1.26, redlineAdd: 700, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП FS5W71C', shortDesc: 'Спортивный ряд RS-Turbo', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Пара 4.38 + керамика', shortDesc: 'Мгновенный раздув FJ20ET', xpCost: 1620, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Nismo 2-way LSD R200', shortDesc: 'Эталонный контроль в дрифте', xpCost: 2680, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Спорт-шасси R30 RS', shortDesc: 'Электронно-управляемые стойки', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Nismo DR30', shortDesc: '+15° выворот и развал', xpCost: 1680, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 15 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Вентил. диски вкруг 15"', shortDesc: 'Мощные тормоза RS-Turbo', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики Bridgestone RE71', shortDesc: '+38% тормоза, +14% зацеп', xpCost: 1640, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.38, gripMul: 1.14, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Tekkamen DR30', shortDesc: '1175 кг, красно-чёрный кузов', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Super Silhouette', shortDesc: '-58 кг, сплиттер и антикрыло', xpCost: 1720, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -58, downforceAdd: 0.22, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1984 Toyota Sprinter Trueno GT-Apex (AE86): 12 узлов
  jp_toyota_ae86_trueno_1984: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 4A-GEU 1.6L DOHC', shortDesc: '16 клапанов, 130 л.с. на 6600 об/мин', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Валы TRD + выпуск 4-2-1', shortDesc: '+15% л.с., +12% момент, +450 об/мин', xpCost: 1960, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.15, torqueMul: 1.12, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: '4-дроссельный впуск ITB (Gr.A)', shortDesc: '+32% л.с., +24% момент, 8600 об/мин', xpCost: 3680, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.32, torqueMul: 1.24, redlineAdd: 900 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП T50 + открытый дифф', shortDesc: 'Короткий заводской ряд 4.30', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.778 TRD', shortDesc: 'Молниеносный выход из поворотов', xpCost: 1820, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Блокировка TRD 2-Way LSD', shortDesc: 'Эталонный тогэ-дрифт AE86', xpCost: 2920, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Штатная подвеска GT-Apex', shortDesc: 'Лёгкий неразрезной мост сзади', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры TRD + тяга Панара', shortDesc: '+16° выворот и развал', xpCost: 1880, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 16 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Диски вкруг 14" (GT-Apex)', shortDesc: 'Лёгкие тормоза под 940 кг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Колодки Project Mu + Advan', shortDesc: '+34% тормоза, +12% зацеп', xpCost: 1790, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.34, gripMul: 1.12, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Panda Trueno (940 кг)', shortDesc: 'Слепые фары, хэтчбек-купе', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Карбоновый капот + обвес TRD', shortDesc: '-52 кг, губа и дактейл', xpCost: 1920, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -52, downforceAdd: 0.16, hasAeroOption: true, bodyKitUnlock: 'street_lip' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1985 Mazda Savanna RX-7 (FC3S): 12 узлов
  jp_mazda_rx7_fc_1985: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 13B-T 1.3L Rotary Turbo', shortDesc: 'Интеркулер, Twin-scroll, 185 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Буст-ап 0.8 бар + даунпайп', shortDesc: '+18% л.с., +16% момент, +450 об/мин', xpCost: 2240, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.16, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Street-port 13B + TD06 Turbo', shortDesc: '+38% л.с., +30% момент, 8300 об/мин', xpCost: 4180, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.38, torqueMul: 1.30, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП FC3S + виско-дифф', shortDesc: 'Развесовка 50/50', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.30', shortDesc: 'Мгновенный выход на буст', xpCost: 2040, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Mazdaspeed 2-Way LSD', shortDesc: 'Чистые перекладки в угле', xpCost: 3180, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Подвеска DTSS (FC3S)', shortDesc: 'Многорычажная задняя ось', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры RE-Amemiya', shortDesc: '+16° выворот и настройка развала', xpCost: 2120, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 16 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: '4-поршневые тормоза 15"', shortDesc: 'Заводские алюминиевые суппорты', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Полуслики RE71 + диски 16"', shortDesc: '+38% тормоза, +15% держак', xpCost: 2080, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.38, gripMul: 1.15, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов FC3S (1210 кг)', shortDesc: 'Ноздря интеркулера, слепые фары', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит GT-X + крыло', shortDesc: '-60 кг, прижим на скорости', xpCost: 2160, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -60, downforceAdd: 0.24, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1987 Mitsubishi Galant VR-4 (E39A): 12 узлов
  jp_mitsubishi_galant_vr4_1987: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 4G63T 2.0L Turbo', shortDesc: 'Легенда WRC, 205 л.с. / 294 Н·м', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Турбина TD05-16G + фронтальник', shortDesc: '+19% л.с., +18% момент, буст', xpCost: 2420, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.19, torqueMul: 1.18, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Спецификация WRC Group A', shortDesc: '+40% л.с., +34% момент, +700 об/мин', xpCost: 4460, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.40, torqueMul: 1.34, redlineAdd: 700, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Полный привод 4WD + 5-ст.', shortDesc: 'Межосевой дифференциал VC', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Усил. сцепление + ряд RS', shortDesc: 'Раллийный разгон с места', xpCost: 2180, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Раллийный центр + задний LSD', shortDesc: 'Уверенный скользящий выход на гравии', xpCost: 3420, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Штатные стойки E39A + 4WS', shortDesc: 'Подруливающая задняя ось', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Раллийные койловеры Ralliart', shortDesc: '+12° выворот и развал', xpCost: 2240, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 12 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Вентилируемые диски 15"', shortDesc: 'Гравийно-асфальтовая резина', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Тормоза Ralliart + полуслики', shortDesc: '+40% тормоза, +16% держак', xpCost: 2210, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.40, gripMul: 1.16, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов VR-4 (1340 кг)', shortDesc: 'Жёлтые туманки и интеркулер', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Обвес Ralliart Wide Rally', shortDesc: '-64 кг, прижим и брызговики', xpCost: 2320, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -64, downforceAdd: 0.24, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1988 Nissan Silvia K's (S13): 12 узлов
  jp_nissan_silvia_s13_1988: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток CA18DET 1.8L Turbo', shortDesc: '16V Turbo, 175 л.с. / 225 Н·м', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Интеркулер + выхлоп HKS 76mm', shortDesc: '+19% л.с., +18% момент, буст', xpCost: 2640, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.19, torqueMul: 1.18, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Турбина GT28 + форсунки 550cc', shortDesc: '+42% л.с., +35% момент, 8000 об/мин', xpCost: 4820, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.42, torqueMul: 1.35, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП FS5W71C', shortDesc: 'Лёгкая дрифт-компоновка RWD', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.36 + OS Giken', shortDesc: 'Мгновенный срыв кормы газом', xpCost: 2380, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Nismo GT Pro 2-Way LSD', shortDesc: 'Эталонный угол и скорость перекладок', xpCost: 3680, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Многорычажка S13 K’s', shortDesc: 'Революционное заднее шасси 88 года', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры + сошки выворота', shortDesc: '+19° выворот и полный развал', xpCost: 2440, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 19 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Дисковые тормоза вкруг 15"', shortDesc: 'Баланс под лёгкое купе 1140 кг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Тормоза Z32 + полуслики', shortDesc: '+42% тормоза, +16% держак', xpCost: 2410, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.42, gripMul: 1.16, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов S13 (1140 кг)', shortDesc: 'Узкие проекторные фары', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Aero K’s + GT-крыло', shortDesc: '-58 кг, прижим и жёсткость', xpCost: 2520, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -58, downforceAdd: 0.25, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1989 Nissan Skyline GT-R (BNR32): 12 узлов
  jp_nissan_skyline_r32_gtr_1989: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток RB26DETT 2.6L Twin-Turbo', shortDesc: 'Шесть цилиндров, 280 л.с. / 353 Н·м', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Снятие рестриктора + выхлоп Nismo', shortDesc: '+20% л.с., +18% момент, 1.0 бар', xpCost: 2920, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.20, torqueMul: 1.18, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Спецификация Group A (550+ л.с. потенциал)', shortDesc: '+44% л.с., +36% момент, 8800 об/мин', xpCost: 5200, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.44, torqueMul: 1.36, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'ATTESA E-TS AWD + 5-ст. КПП', shortDesc: 'Умный полный привод Godzilla', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Керамика Nismo + пара 4.11', shortDesc: 'Сверхбыстрый старт с места', xpCost: 2680, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Nismo GT 1.5-Way + контроллер E-TS', shortDesc: 'Регулировка баланса момента', xpCost: 3960, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Многорычажка BNR32 + HICAS', shortDesc: 'Трек-шасси, разрывшее Group A', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Ohlins + откл. HICAS', shortDesc: '+15° выворот и прецизионный развал', xpCost: 2740, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 15 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: '4-поршневые Sumitomo 16"', shortDesc: 'Шины 225/50 R16 вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Тормоза Brembo F50 + полуслики', shortDesc: '+45% тормоза, +18% зацеп', xpCost: 2690, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.45, gripMul: 1.18, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов BNR32 GT-R (1430 кг)', shortDesc: 'Широкие крылья и 4 круглых фонаря', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Пакет Nismo N1 Aero', shortDesc: '-72 кг, передние воздуховоды и крыло', xpCost: 2860, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -72, downforceAdd: 0.30, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // === ЭПОХА VI (1990–1995): «Золотой JDM» ===

  // 1992 Honda Civic SiR-II (EG6): 12 узлов
  jp_honda_civic_eg6_1992: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток B16A 1.6L DOHC VTEC', shortDesc: '170 л.с. @ 7800 об/мин, резкий VTEC', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Впуск Spoon + выпуск 4-2-1', shortDesc: '+16% л.с., +12% момент, +400 об/мин', xpCost: 3150, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.12, redlineAdd: 400 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Валы Toda Spec-C + ITB 9000 rpm', shortDesc: '+34% л.с., +24% момент, 9200 об/мин', xpCost: 5650, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.34, torqueMul: 1.24, redlineAdd: 800 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП Y21', shortDesc: 'Короткий ряд под VTEC 4.40', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: [] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Пара 4.785 Spoon + сцепление', shortDesc: 'Не выпускает мотор из VTEC', xpCost: 2880, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Helical LSD Type-R (S80)', shortDesc: 'Мёртвый зацеп на выходе FWD', xpCost: 4220, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Двойные рычаги вкруг (EG6)', shortDesc: 'Эталонная острота хэтчбека', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Tein + распорки', shortDesc: '+13° выворот и точный развал', xpCost: 2940, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 13 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Дисковые тормоза 15" SiR-II', shortDesc: '195/55 R15 на лёгких дисках', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Суппорты Spoon + полуслики', shortDesc: '+44% тормоза, +17% зацеп', xpCost: 2860, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.44, gripMul: 1.17, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Хэтчбек EG6 (1040 кг)', shortDesc: 'Компактный кузов для тогэ', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Пакет Spoon (капот + губа)', shortDesc: '-62 кг, чистый прижим FWD', xpCost: 3020, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -62, downforceAdd: 0.22, hasAeroOption: true, bodyKitUnlock: 'street_lip' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1991 Mazda Efini RX-7 (FD3S): 12 узлов
  jp_mazda_rx7_fd_1991: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 13B-REW Sequential TT', shortDesc: 'Двойной последовательный наддув, 255 л.с.', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Даунпайп + буст 0.9 бар + PowerFC', shortDesc: '+20% л.с., +18% момент, +450 об/мин', xpCost: 3580, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.20, torqueMul: 1.18, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Single-Turbo GT35 + Street-port', shortDesc: '+46% л.с., +38% момент, 8800 об/мин', xpCost: 6280, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.46, torqueMul: 1.38, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП FD3S + Torsen LSD', shortDesc: 'Идеальная развесовка 50/50', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.30 + керамика', shortDesc: 'Мгновенный отклик на дуге', xpCost: 3260, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'RE-Amemiya 2-Way LSD', shortDesc: 'Эталонный баланс для тогэ-дрифта', xpCost: 4720, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Алюминиевые рычаги FD3S', shortDesc: 'Ультранизкий центр масс 0.34 м', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Ohlins DFV', shortDesc: '+17° выворот и полный развал', xpCost: 3340, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 17 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: '4-поршневые 16" (225 мм)', shortDesc: 'Сбалансированное шасси GT', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Тормоза RZ + полуслики Advan', shortDesc: '+46% тормоза, +19% зацеп', xpCost: 3240, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.46, gripMul: 1.19, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Efini FD3S (1260 кг)', shortDesc: 'Cd 0.29, арочное крыло', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Spirit-R / GT-Wing', shortDesc: '-76 кг, прижим для скоростных дуг', xpCost: 3480, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -76, downforceAdd: 0.34, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1992 Subaru Impreza WRX (GC8): 12 узлов
  jp_subaru_impreza_gc8_1992: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток EJ20G 2.0L Boxer Turbo', shortDesc: 'Оппозитный турбо, 240 л.с. / 304 Н·м', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Турбина TD05-16G + STI выхлоп', shortDesc: '+20% л.с., +19% момент, буст', xpCost: 3740, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.20, torqueMul: 1.19, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Сборка WRC Group A (22B spec)', shortDesc: '+44% л.с., +38% момент, 8000 об/мин', xpCost: 6520, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.44, torqueMul: 1.38, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'Symmetrical AWD + 5-ст. КПП', shortDesc: 'Низкий оппозитный баланс', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткий ряд RA 4.44', shortDesc: 'Взрывной раллийный разгон', xpCost: 3420, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Контроллер DCCD + Cusco LSD', shortDesc: 'Регулировка межосевого блока', xpCost: 4880, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Раллийные стойки GC8 WRX', shortDesc: 'Энергоёмкое шасси под грунт/асфальт', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Prodrive Tarmac', shortDesc: '+14° выворот и развал', xpCost: 3520, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 14 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Дисковые 16" + раллийный профиль', shortDesc: 'Держак на всех 9 покрытиях', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: '4-pot STI + полуслики RE01', shortDesc: '+46% тормоза, +19% зацеп', xpCost: 3460, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.46, gripMul: 1.19, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Седан GC8 (1220 кг)', shortDesc: 'Лёгкий AWD-кузов с ноздрёй', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Обвес STI Wide Rally', shortDesc: '-72 кг, высокое раллийное крыло', xpCost: 3640, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -72, downforceAdd: 0.30, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1990 Honda NSX (NA1): 12 узлов
  jp_honda_nsx_1990: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток C30A 3.0L V6 VTEC', shortDesc: 'Среднемоторный 280 л.с. / 8000 об/мин', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Выпуск Fujitsubo + чип Type-R', shortDesc: '+18% л.с., +15% момент, +450 об/мин', xpCost: 4220, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.15, redlineAdd: 450 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Строкер 3.5L + Twin-Turbo Kit', shortDesc: '+46% л.с., +38% момент, 8700 об/мин', xpCost: 7180, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.46, torqueMul: 1.38, redlineAdd: 700, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. КПП NA1 + LSD', shortDesc: 'Среднемоторная развесовка 42/58', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Короткая пара 4.23 NSX-R', shortDesc: 'Молниеносный разгон MR-компоновки', xpCost: 3820, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'OS Giken Super Lock LSD', shortDesc: 'Хирургическая точность на входе', xpCost: 5340, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Алюминиевый монокок NA1', shortDesc: 'Двойные рычаги, настройка Сенны', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Aragosta NSX-R', shortDesc: '+15° выворот и прецизионный развал', xpCost: 3940, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 15 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Разноширокие шины 15"/16"', shortDesc: 'Высокое сцепление задней оси', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Моноблоки Brembo + полуслики', shortDesc: '+48% тормоза, +20% зацеп', xpCost: 3880, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.48, gripMul: 1.20, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Купе NSX (1350 кг)', shortDesc: 'Чёрный фонарь кабины, 1.17 м высоты', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Пакет NSX-R GT Aero', shortDesc: '-90 кг, карбоновое крыло и сплиттер', xpCost: 4160, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -90, downforceAdd: 0.38, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1995 Nissan Skyline GT-R (BCNR33): 12 узлов
  jp_nissan_skyline_r33_gtr_1995: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток RB26DETT (BCNR33)', shortDesc: '280 л.с. / 368 Н·м, усиленный момент', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Интеркулер HKS + буст 1.1 бар', shortDesc: '+22% л.с., +20% момент, 8450 об/мин', xpCost: 4480, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.22, torqueMul: 1.20, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Спецификация Nismo 400R / LM', shortDesc: '+50% л.с., +42% момент, 8800 об/мин', xpCost: 7650, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.50, torqueMul: 1.42, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: 'ATTESA E-TS Pro + 5-ст. КПП', shortDesc: 'Умный полный привод с A-LSD', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Двухдисковая керамика Nismo', shortDesc: 'Мощный старт и короткая пара', xpCost: 4060, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Nismo GT 1.5-Way + контроллер Pro', shortDesc: 'Точная тяга на выходе с буста', xpCost: 5620, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Широкое шасси BCNR33', shortDesc: 'Длинная база 2.72 м, Super-HICAS', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Nismo S-Tune', shortDesc: '+16° выворот и стабильность 250+', xpCost: 4180, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 16 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Заводские Brembo 4-pot 17"', shortDesc: 'Широкие 245/45 R17 вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Brembo 6-pot + полуслики RE55S', shortDesc: '+50% тормоза, +21% зацеп', xpCost: 4120, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.50, gripMul: 1.21, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Midnight Purple (1530 кг)', shortDesc: 'Пакет V-Spec, высокое крыло', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Nismo LM (GT-Wing)', shortDesc: '-96 кг, максимальный прижим', xpCost: 4380, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -96, downforceAdd: 0.36, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1997 Honda Civic Type R (EK9): 12 узлов
  jp_honda_civic_ek9_1997: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток B16B Type R', shortDesc: '185 л.с. / 160 Н·м, ручная сборка', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Впуск Mugen + выпуск Toda', shortDesc: '+16% л.с., +13% момент, 9200 об/мин', xpCost: 4850, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.16, torqueMul: 1.13, redlineAdd: 300 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Строкер B18C / ITB Spoon', shortDesc: '+34% л.с., +28% момент, 9500 об/мин', xpCost: 7900, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.34, torqueMul: 1.28, redlineAdd: 600 }, unlocksSliders: [] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. S4C + Helical LSD', shortDesc: 'Короткий заводской ряд Type R', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.78 + керамика', shortDesc: 'Взрывной выход из поворотов', xpCost: 4400, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Блокировка 1.5-Way ATS', shortDesc: 'Цепкий передний привод под газом', xpCost: 5900, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Усиленный кузов EK9', shortDesc: 'Двойные рычаги, распорки с завода', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Spoon / Showa Spec', shortDesc: '+14° выворот и трековая точность', xpCost: 4550, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 14 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Заводские 5-болтовые тормоза', shortDesc: 'Шины 195/55 R15 Potenza', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: '4-pot Spoon + полуслики AD07', shortDesc: '+44% тормоза, +20% зацеп', xpCost: 4500, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.44, gripMul: 1.20, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Championship White (1070 кг)', shortDesc: 'Облегчённая шумоизоляция Type R', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Капот/крыло карбон Spoon', shortDesc: '-78 кг и трековый прижим', xpCost: 4700, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -78, downforceAdd: 0.28, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1999 Nissan Silvia Spec-R (S15): 12 узлов
  jp_nissan_silvia_s15_1999: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток SR20DET (Spec-R)', shortDesc: '250 л.с. / 275 Н·м, шарикоподшипник', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Интеркулер GReddy + буст 1.1 бар', shortDesc: '+22% л.с., +20% момент, 7900 об/мин', xpCost: 5200, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.22, torqueMul: 1.20, redlineAdd: 400, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Турбина GT2871R + ковка Tomei', shortDesc: '+48% л.с., +42% момент, 8200 об/мин', xpCost: 8400, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.48, torqueMul: 1.42, redlineAdd: 700, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '6-ст. КПП + Helical LSD', shortDesc: 'Точный заднеприводный баланс', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Керамическое сцепление + пара 4.1', shortDesc: 'Мгновенный отрыв в дрифт', xpCost: 4800, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'LSD Kaaz 2-Way (Spec-D)', shortDesc: 'Ровная тяга на углах 35–55°', xpCost: 6300, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Многорычажка S15 (жёстче S14)', shortDesc: 'Близка к 50/50 развесовке', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Выворот D-Max + койловеры', shortDesc: '+20° угол, идеален для перекладок', xpCost: 4950, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 20 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: '4-pot Nissan 16" в стоке', shortDesc: 'Спортивная резина 205/55 R16', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Brembo Z32 + дрифт/полуслики', shortDesc: '+46% тормоза, +20% зацеп', xpCost: 4900, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.46, gripMul: 1.20, tireCompoundUnlock: 'drift' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Кузов Aero Spec-R (1240 кг)', shortDesc: 'Сглаженная аэродинамика и спойлер', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Широкий обвес Vertex + GT-Wing', shortDesc: '-84 кг, прижим на скорости', xpCost: 5100, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -84, downforceAdd: 0.34, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1999 Mitsubishi Lancer Evolution VI (CP9A): 12 узлов
  jp_mitsubishi_lancer_evo6_1999: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток 4G63T (CP9A)', shortDesc: '280 л.с. / 373 Н·м, ранний спул', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Даунпайп Ralliart + буст 1.2 бар', shortDesc: '+22% л.с., +22% момент, 7950 об/мин', xpCost: 5600, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.22, torqueMul: 1.22, redlineAdd: 450, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'GT30 + ковка HKS 2.2L', shortDesc: '+50% л.с., +44% момент, 8300 об/мин', xpCost: 8900, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.50, torqueMul: 1.44, redlineAdd: 800, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '5-ст. AWD + Active Yaw Control', shortDesc: 'Распределение момента по задним колёсам', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Усиленная раздатка + пара 4.8', shortDesc: 'Зверский старт 0–100', xpCost: 5100, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Контроллер AYC Gr.N + блокировка', shortDesc: 'Стремительный выход из шпилек', xpCost: 6750, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Алюминиевые рычаги Evo VI', shortDesc: 'Широкая колея 1.51 м', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Ohlins WRC Tarmac', shortDesc: '+16° выворот и стабильность на кочках', xpCost: 5250, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 16 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Заводские Brembo 4-pot', shortDesc: 'Диски 17" OZ F1 Racing', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Brembo 6-pot + полуслики A048', shortDesc: '+50% тормоза, +22% зацеп', xpCost: 5200, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.50, gripMul: 1.22, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Scotia White CP9A (1360 кг)', shortDesc: 'Обновлённое охлаждение и биплан', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Makinen / WRC', shortDesc: '-92 кг, максимальный прижим', xpCost: 5450, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -92, downforceAdd: 0.40, hasAeroOption: true, bodyKitUnlock: 'wide_rally' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1999 Honda S2000 (AP1): 12 узлов
  jp_honda_s2000_1999: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток F20C (9000 об/мин)', shortDesc: '250 л.с. / 218 Н·м, атмосферный эталон', xpCost: 0, requires: [], col: 0, row: 0, bonuses: {}, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'ITB + титановый выпуск J’s Racing', shortDesc: '+18% л.с., +15% момент, 9350 об/мин', xpCost: 5900, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.18, torqueMul: 1.15, redlineAdd: 350 }, unlocksSliders: [] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Компрессор / Строкер F22C Turbo', shortDesc: '+44% л.с., +40% момент, 9600 об/мин', xpCost: 9200, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.44, torqueMul: 1.40, redlineAdd: 600, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '6-ст. ультракороткая + Torsen', shortDesc: 'Моментальные переключения', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Главная пара 4.77 + маховик', shortDesc: 'Двигатель мгновенно уходит в отсечку', xpCost: 5400, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'LSD OS Giken 1.5-Way', shortDesc: 'Контроль острого короткого шасси', xpCost: 7050, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'X-Bone рама + база 2.40 м', shortDesc: 'Идеальная развесовка 50/50', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Aragosta + рейка', shortDesc: '+19° выворот и молниеносный отклик', xpCost: 5550, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 19 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Спорт-тормоза S2000 16"', shortDesc: 'Разноширокие Potenza S-02', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Brembo GT + полуслики RE-71', shortDesc: '+48% тормоза, +22% зацеп', xpCost: 5500, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.48, gripMul: 1.22, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Родстер AP1 (1240 кг)', shortDesc: 'Открытый верх, низкий ЦТ', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит CR / Voltex GT-Wing', shortDesc: '-88 кг и прижим на задней оси', xpCost: 5750, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -88, downforceAdd: 0.36, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],

  // 1999 Nissan Skyline GT-R (BNR34): 12 узлов
  jp_nissan_skyline_r34_gtr_1999: [
    { id: 'eng_1', branch: 'engine', tier: 1, name: 'Сток RB26DETT (BNR34)', shortDesc: '280 л.с. / 392 Н·м, керамические турбины', xpCost: 0, requires: [], col: 0, row: 0, bonuses: { hasTurbo: true }, unlocksSliders: [] },
    { id: 'eng_2', branch: 'engine', tier: 2, name: 'Буст-ап Nismo + интеркулер ARC', shortDesc: '+24% л.с., +22% момент, 8500 об/мин', xpCost: 6200, requires: ['eng_1'], col: 1, row: 0, bonuses: { hpMul: 1.24, torqueMul: 1.22, redlineAdd: 500, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'eng_3', branch: 'engine', tier: 3, name: 'Спецификация Z-Tune 2.8L TT', shortDesc: '+56% л.с., +48% момент, 9000 об/мин', xpCost: 9800, requires: ['eng_2'], col: 2, row: 0, bonuses: { hpMul: 1.56, torqueMul: 1.48, redlineAdd: 1000, hasTurbo: true }, unlocksSliders: ['turboBoost'] },
    { id: 'tr_1', branch: 'transmission', tier: 1, name: '6-ст. Getrag V160 + ATTESA Pro', shortDesc: 'Эталон прочности и сцепления', xpCost: 0, requires: [], col: 0, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'tr_2', branch: 'transmission', tier: 2, name: 'Трёхдисковое сцепление + пара 3.9', shortDesc: 'Взрывной лаунч с 4 колёс', xpCost: 5800, requires: ['tr_1'], col: 1, row: 1, bonuses: {}, unlocksSliders: ['finalDrive', 'lsdLock'] },
    { id: 'tr_3', branch: 'transmission', tier: 3, name: 'Nismo GT Pro 1.5-Way + A-LSD', shortDesc: 'Точный выход под полным бустом', xpCost: 7500, requires: ['tr_2'], col: 2, row: 1, bonuses: {}, unlocksSliders: ['lsdLock'] },
    { id: 'sus_1', branch: 'suspension', tier: 1, name: 'Шасси BNR34 (укороченное от R33)', shortDesc: 'Повышенная жёсткость и Super-HICAS', xpCost: 0, requires: [], col: 0, row: 2, bonuses: {}, unlocksSliders: [] },
    { id: 'sus_2', branch: 'suspension', tier: 2, name: 'Койловеры Nismo S-Tune / Ohlins', shortDesc: '+17° выворот и стабильность 260+', xpCost: 5950, requires: ['sus_1'], col: 1, row: 2, bonuses: { steerAngleAddDeg: 17 }, unlocksSliders: ['springStiffness', 'damping', 'rideHeight', 'steerAngle', 'frontCamber', 'rearCamber'] },
    { id: 'tir_1', branch: 'tires', tier: 1, name: 'Заводские золотые Brembo 4-pot', shortDesc: 'Широкие 245/40 R18 вкруг', xpCost: 0, requires: [], col: 0, row: 3, bonuses: {}, unlocksSliders: [] },
    { id: 'tir_2', branch: 'tires', tier: 2, name: 'Brembo 6-pot + полуслики RE55S', shortDesc: '+54% тормоза, +24% зацеп', xpCost: 5900, requires: ['tir_1'], col: 1, row: 3, bonuses: { brakeMul: 1.54, gripMul: 1.24, tireCompoundUnlock: 'semislick' }, unlocksSliders: ['brakeBalance', 'tirePressure', 'tireCompound'] },
    { id: 'body_1', branch: 'body', tier: 1, name: 'Bayside Blue V-Spec (1540 кг)', shortDesc: 'Диффузор, крыло и расширенные арки', xpCost: 0, requires: [], col: 0, row: 4, bonuses: {}, unlocksSliders: [] },
    { id: 'body_2', branch: 'body', tier: 2, name: 'Аэрокит Nismo Z-Tune (карбон)', shortDesc: '-105 кг, максимальный прижим', xpCost: 6200, requires: ['body_1'], col: 1, row: 4, bonuses: { massKgDelta: -105, downforceAdd: 0.44, hasAeroOption: true, bodyKitUnlock: 'gt_wing' }, unlocksSliders: ['aeroEnabled', 'downforceScale'] },
  ],
};

export const DEFAULT_MODULE_IDS = ['eng_1', 'tr_1', 'sus_1', 'tir_1', 'body_1'];

export function getTechTreeForCar(car: CarBaseSpecs): TechModuleNode[] {
  return CAR_TECH_TREES[car.id] ?? CAR_TECH_TREES.jp_sports800_1965;
}

export function getCarResearchProgress(
  car: CarBaseSpecs,
  researchedIds: string[],
): { done: number; total: number } {
  const nodes = getTechTreeForCar(car);
  const owned = new Set(researchedIds);
  const done = nodes.filter((n) => owned.has(n.id)).length;
  return { done, total: nodes.length };
}

export function isCarFullyResearched(car: CarBaseSpecs, researchedIds: string[]): boolean {
  const nodes = getTechTreeForCar(car);
  const owned = new Set(researchedIds);
  return nodes.every((n) => owned.has(n.id));
}

export const SLIDER_META: Record<
  TuningSliderKey,
  { label: string; unit: string; min: number; max: number; step: number }
> = {
  springStiffness: { label: 'Жёсткость пружин', unit: 'x', min: 0.65, max: 1.8, step: 0.05 },
  damping: { label: 'Амортизаторы', unit: 'x', min: 0.65, max: 1.8, step: 0.05 },
  rideHeight: { label: 'Клиренс', unit: 'м', min: -0.09, max: 0.07, step: 0.005 },
  frontCamber: { label: 'Развал перед', unit: '°', min: -8, max: 0, step: 0.5 },
  rearCamber: { label: 'Развал зад', unit: '°', min: -6, max: 0, step: 0.5 },
  steerAngle: { label: 'Угол выворота', unit: '°', min: 30, max: 56, step: 1 },
  brakeBalance: { label: 'Баланс тормозов (перед)', unit: '%', min: 0.4, max: 0.8, step: 0.02 },
  finalDrive: { label: 'Главная пара', unit: 'x', min: 0.8, max: 1.3, step: 0.02 },
  lsdLock: { label: 'Блокировка диффа (LSD)', unit: '%', min: 0, max: 1, step: 0.05 },
  tirePressure: { label: 'Давление шин', unit: 'бар', min: 1.6, max: 3.2, step: 0.1 },
  tireCompound: { label: 'Состав резины', unit: '', min: 0, max: 2, step: 1 },
  turboBoost: { label: 'Давление турбины', unit: 'бар', min: 0, max: 1.2, step: 0.05 },
  aeroEnabled: { label: 'Аэродинамика', unit: '', min: 0, max: 1, step: 1 },
  downforceScale: { label: 'Прижимная сила', unit: 'x', min: 0, max: 1.5, step: 0.05 },
};

export const BUILTIN_TUNING_PRESETS: TuningPreset[] = [
  {
    id: 'preset_stock',
    name: 'Заводской баланс',
    builtIn: true,
    tuning: {
      springStiffness: 1.0,
      damping: 1.0,
      rideHeight: 0,
      frontCamber: -0.5,
      rearCamber: 0,
      steerAngle: 34,
      brakeBalance: 0.62,
      finalDrive: 1.0,
      lsdLock: 0.25,
      tirePressure: 2.2,
      tireCompound: 'street',
      turboBoost: 0.3,
      aeroEnabled: false,
      downforceScale: 0.5,
    },
  },
  {
    id: 'preset_street_drift',
    name: 'Уличный дрифт',
    builtIn: true,
    tuning: {
      springStiffness: 1.25,
      damping: 1.15,
      rideHeight: -0.05,
      frontCamber: -4.5,
      rearCamber: -1.5,
      steerAngle: 52,
      brakeBalance: 0.58,
      finalDrive: 1.14,
      lsdLock: 0.85,
      tirePressure: 2.6,
      tireCompound: 'drift',
      turboBoost: 0.85,
      aeroEnabled: false,
      downforceScale: 0.3,
    },
  },
  {
    id: 'preset_grip',
    name: 'Грип / Скорость',
    builtIn: true,
    tuning: {
      springStiffness: 1.45,
      damping: 1.35,
      rideHeight: -0.04,
      frontCamber: -2.5,
      rearCamber: -1.8,
      steerAngle: 36,
      brakeBalance: 0.66,
      finalDrive: 0.92,
      lsdLock: 0.45,
      tirePressure: 2.0,
      tireCompound: 'semislick',
      turboBoost: 1.1,
      aeroEnabled: true,
      downforceScale: 1.2,
    },
  },
  {
    id: 'preset_wet_rally',
    name: 'Грунт / Мокрый',
    builtIn: true,
    tuning: {
      springStiffness: 0.8,
      damping: 0.85,
      rideHeight: 0.05,
      frontCamber: -1.5,
      rearCamber: -1.0,
      steerAngle: 42,
      brakeBalance: 0.54,
      finalDrive: 1.18,
      lsdLock: 0.6,
      tirePressure: 1.8,
      tireCompound: 'street',
      turboBoost: 0.5,
      aeroEnabled: false,
      downforceScale: 0.2,
    },
  },
];

export function createDefaultTuning(): TuningSettings {
  return {
    springStiffness: 1.0,
    damping: 1.0,
    rideHeight: 0,
    frontCamber: -0.5,
    rearCamber: 0,
    steerAngle: 35,
    brakeBalance: 0.62,
    finalDrive: 1.0,
    lsdLock: 0.15,
    tirePressure: 2.2,
    tireCompound: 'street',
    turboBoost: 0,
    aeroEnabled: false, // строго выключена по умолчанию
    downforceScale: 0.5,
  };
}

export function createDefaultVisual(car: CarBaseSpecs): VisualCustomization {
  return {
    primaryColor: car.defaultColor,
    secondaryColor: '#f2ece1',
    twoTone: false,
    paintFinish: 'gloss',
    rimStyle: 'steel_classic',
    rimSize: 1.0,
    wheelOffset: 0.0,
    rimColor: car.defaultRimColor,
    windowTint: 0.35,
    aeroKit: 'stock',
    neonEnabled: false,
    neonColor: '#ff7b3b',
    headlightColor: '#fff3cf',
    smokeColor: '#eceff3',
    vinyls: [],
  };
}

/** Кривая крутящего момента (0..1) по нормализованным оборотам */
export function torqueCurveFactor(rpm: number, peakTorqueRpm: number, redlineRpm: number): number {
  const norm = Math.max(0, Math.min(1.05, rpm / redlineRpm));
  const peakNorm = peakTorqueRpm / redlineRpm;
  if (norm <= peakNorm) {
    const t = norm / Math.max(0.2, peakNorm);
    return 0.62 + 0.38 * Math.sin(t * Math.PI * 0.5);
  }
  const t = (norm - peakNorm) / Math.max(0.2, 1 - peakNorm);
  return Math.max(0.58, 1.0 - 0.36 * t * t);
}

/** Находит модуль дерева, открывающий указанный ползунок настройки */
export function getModuleUnlockingSlider(car: CarBaseSpecs, key: TuningSliderKey): TechModuleNode | null {
  const nodes = getTechTreeForCar(car);
  return nodes.find((n) => n.unlocksSliders.includes(key)) ?? null;
}

/** Принудительно сбрасывает заблокированные ползунки, резину и аэродинамику в заводские значения */
export function sanitizeTuningForCar(
  car: CarBaseSpecs,
  researchedIds: string[],
  tuning: TuningSettings,
): TuningSettings {
  const defaults = createDefaultTuning();
  const nodes = getTechTreeForCar(car);
  const ownedSet = new Set(researchedIds);
  const unlockedSliders = new Set<TuningSliderKey>();
  const unlockedTires = new Set<TireCompound>(['street']);
  let hasAeroOption = false;

  for (const n of nodes) {
    if (!ownedSet.has(n.id)) continue;
    if (n.bonuses.hasAeroOption) hasAeroOption = true;
    if (n.bonuses.tireCompoundUnlock) unlockedTires.add(n.bonuses.tireCompoundUnlock);
    for (const s of n.unlocksSliders) unlockedSliders.add(s);
  }

  return {
    springStiffness: unlockedSliders.has('springStiffness') ? tuning.springStiffness : defaults.springStiffness,
    damping: unlockedSliders.has('damping') ? tuning.damping : defaults.damping,
    rideHeight: unlockedSliders.has('rideHeight') ? tuning.rideHeight : defaults.rideHeight,
    frontCamber: unlockedSliders.has('frontCamber') ? tuning.frontCamber : defaults.frontCamber,
    rearCamber: unlockedSliders.has('rearCamber') ? tuning.rearCamber : defaults.rearCamber,
    steerAngle: unlockedSliders.has('steerAngle') ? tuning.steerAngle : defaults.steerAngle,
    brakeBalance: unlockedSliders.has('brakeBalance') ? tuning.brakeBalance : defaults.brakeBalance,
    finalDrive: unlockedSliders.has('finalDrive') ? tuning.finalDrive : defaults.finalDrive,
    lsdLock: unlockedSliders.has('lsdLock') ? tuning.lsdLock : defaults.lsdLock,
    tirePressure: unlockedSliders.has('tirePressure') ? tuning.tirePressure : defaults.tirePressure,
    tireCompound: unlockedTires.has(tuning.tireCompound) ? tuning.tireCompound : 'street',
    turboBoost: unlockedSliders.has('turboBoost') ? tuning.turboBoost : defaults.turboBoost,
    aeroEnabled: hasAeroOption ? tuning.aeroEnabled : false,
    downforceScale: unlockedSliders.has('downforceScale') ? tuning.downforceScale : defaults.downforceScale,
  };
}

/** Расчёт реальных характеристик и кривой дино-стенда с учётом изученных модулей и ползунков */
export function computeEffectiveCarStats(
  car: CarBaseSpecs,
  researchedIds: string[],
  tuning: TuningSettings,
): EffectiveCarStats {
  const nodes = getTechTreeForCar(car);
  const ownedSet = new Set(researchedIds);

  let hpMul = 1.0;
  let torqueMul = 1.0;
  let massDelta = 0;
  let redlineAdd = 0;
  let gripMul = 1.0;
  let brakeMul = 1.0;
  let steerAngleAddDeg = 0;
  let downforceAdd = 0;
  let hasTurbo = false;
  let hasNos = false;
  let hasAeroOption = false;

  const unlockedSliders = new Set<TuningSliderKey>();
  const unlockedTires = new Set<TireCompound>(['street']);
  const unlockedKits = new Set<AeroKit>(['stock']);

  for (const n of nodes) {
    if (!ownedSet.has(n.id)) continue;
    const b = n.bonuses;
    if (b.hpMul && b.hpMul > hpMul) hpMul = b.hpMul;
    if (b.torqueMul && b.torqueMul > torqueMul) torqueMul = b.torqueMul;
    if (b.massKgDelta && b.massKgDelta < massDelta) massDelta = b.massKgDelta;
    if (b.redlineAdd && b.redlineAdd > redlineAdd) redlineAdd = b.redlineAdd;
    if (b.gripMul && b.gripMul > gripMul) gripMul = b.gripMul;
    if (b.brakeMul && b.brakeMul > brakeMul) brakeMul = b.brakeMul;
    if (b.steerAngleAddDeg) steerAngleAddDeg = Math.max(steerAngleAddDeg, b.steerAngleAddDeg);
    if (b.downforceAdd) downforceAdd += b.downforceAdd;
    if (b.hasTurbo) hasTurbo = true;
    if (b.hasNos) hasNos = true;
    if (b.hasAeroOption) hasAeroOption = true;
    if (b.tireCompoundUnlock) unlockedTires.add(b.tireCompoundUnlock);
    if (b.bodyKitUnlock) {
      unlockedKits.add(b.bodyKitUnlock);
      if (b.bodyKitUnlock === 'wide_rally') {
        unlockedKits.add('street_lip');
        unlockedKits.add('gt_wing');
      } else if (b.bodyKitUnlock === 'gt_wing') {
        unlockedKits.add('wide_rally');
      }
    }
    for (const s of n.unlocksSliders) unlockedSliders.add(s);
  }

  const effPressure = unlockedSliders.has('tirePressure') ? tuning.tirePressure : 2.2;
  const effFinalDrive = unlockedSliders.has('finalDrive') ? tuning.finalDrive : 1.0;
  const effDownforceScale = unlockedSliders.has('downforceScale') ? tuning.downforceScale : 0.5;
  const effAero = hasAeroOption && tuning.aeroEnabled;
  const effBoost = hasTurbo && unlockedSliders.has('turboBoost') ? Math.max(0, tuning.turboBoost) : 0;

  // Умеренный прирост от турбобуста (до +12%), чтобы следующая стоковая машина была ощутимо сильнее
  const boostFactor = hasTurbo ? 1 + Math.min(1.2, effBoost) * 0.10 : 1.0;
  const hp = Math.round(car.horsepower * hpMul * boostFactor);
  const torqueNm = Math.round(car.torqueNm * torqueMul * boostFactor);
  const redlineRpm = car.redlineRpm + redlineAdd;
  const massKg = Math.max(480, car.massKg + massDelta);

  let compoundMul = 1.0;
  if (tuning.tireCompound === 'drift' && unlockedTires.has('drift')) compoundMul = 0.92;
  if (tuning.tireCompound === 'semislick' && unlockedTires.has('semislick')) compoundMul = 1.12;

  const pressureBonus = 1 - Math.abs(effPressure - 2.1) * 0.04;
  const finalGrip = gripMul * compoundMul * pressureBonus;
  const maxSteer = unlockedSliders.has('steerAngle')
    ? tuning.steerAngle
    : 34 + steerAngleAddDeg;

  const downforceCoeff = effAero
    ? (car.downforceBase + downforceAdd) * Math.max(0.2, effDownforceScale)
    : 0;

  const dynoPoints: { rpm: number; hp: number; torque: number }[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const rpm = Math.round(car.idleRpm + ((redlineRpm - car.idleRpm) * i) / steps);
    const tFactor = torqueCurveFactor(rpm, car.peakTorqueRpm, redlineRpm);
    const curTorque = Math.round(torqueNm * tFactor);
    const curHp = Math.round((curTorque * rpm) / 7121);
    dynoPoints.push({ rpm, hp: curHp, torque: curTorque });
  }

  const stockPw = car.horsepower / (car.massKg / 1000);
  const curPw = hp / (massKg / 1000);
  const zeroToHundredSec = Math.max(
    3.5,
    Math.min(26, Number((car.stockZeroToHundredSec * Math.pow(stockPw / Math.max(30, curPw), 0.78) * (1 / Math.max(0.85, effFinalDrive))).toFixed(1))),
  );
  const estTopSpeedKmh = Math.round(
    Math.min(
      260,
      car.stockTopSpeedKmh * Math.cbrt(hp / Math.max(10, car.horsepower)) * (1 / Math.pow(Math.max(0.82, effFinalDrive), 0.25)),
    ),
  );

  return {
    hp,
    torqueNm,
    redlineRpm,
    massKg,
    gripMul: finalGrip,
    brakeMul,
    steerAngleDeg: maxSteer,
    downforceCoeff,
    hasTurbo,
    hasNos,
    hasAeroOption,
    unlockedSliders,
    unlockedTires: Array.from(unlockedTires),
    unlockedKits: Array.from(unlockedKits),
    zeroToHundredSec,
    estTopSpeedKmh,
    dynoPoints,
  };
}
