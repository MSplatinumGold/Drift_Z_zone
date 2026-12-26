import { SurfaceId, WorldActivity, WorldZone } from '../types/game';

/** Граница открытого мира (квадрат от -HALF до +HALF) */
export const WORLD_HALF_SIZE = 700; // 1.4 x 1.4 км
export const BORDER_WARNING_DIST = 55; // за 55 м до края проявляются красные полосы

export interface TestLane {
  surface: SurfaceId;
  x: number;
  width: number;
  zStart: number;
  zEnd: number;
}

/** 9 параллельных тестовых полос покрытий рядом со спавном */
export const TEST_SURFACE_LANES: TestLane[] = [
  { surface: 'asphalt_dry', x: -56, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'asphalt_wet', x: -42, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'concrete', x: -28, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'gravel', x: -14, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'dirt', x: 0, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'grass', x: 14, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'sand', x: 28, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'cobble', x: 42, width: 12, zStart: -220, zEnd: 140 },
  { surface: 'ice_pad', x: 56, width: 12, zStart: -220, zEnd: 140 },
];

export const WORLD_ZONES: WorldZone[] = [
  {
    id: 'test_pad',
    name: 'Полигон (9 покрытий)',
    kind: 'test_pad',
    x: -56,
    z: 80,
    radius: 28,
    spawnYaw: Math.PI,
    description: '9 полос покрытий, разметка и старт',
  },
  {
    id: 'garage_main',
    name: 'Гараж №1 (Полигон)',
    kind: 'garage',
    x: -102,
    z: 45,
    radius: 14,
    spawnYaw: Math.PI * 0.5,
    description: 'Студийный бокс тюнинга и дино-стенд',
  },
  {
    id: 'dealership',
    name: 'Автосалон «Япония»',
    kind: 'dealership',
    x: 108,
    z: 45,
    radius: 16,
    spawnYaw: -Math.PI * 0.5,
    description: 'Выкуп исследованных автомобилей',
  },
  {
    id: 'skidpad',
    name: 'Круг Skidpad',
    kind: 'skidpad',
    x: 0,
    z: -330,
    radius: 62,
    spawnYaw: 0,
    description: 'Тест бокового сцепления и затяжных углов',
  },
  {
    id: 'drag_strip',
    name: 'Прямая разгона 600м',
    kind: 'drag_strip',
    x: -240,
    z: 0,
    radius: 24,
    spawnYaw: Math.PI,
    description: 'Замер 0–100 км/ч и максимальной скорости',
  },
  {
    id: 'drift_park',
    name: 'Дрифт-парк «Промзона»',
    kind: 'drift_park',
    x: 280,
    z: -160,
    radius: 68,
    spawnYaw: Math.PI * 0.25,
    description: 'Контейнеры, развороты и связки',
  },
  {
    id: 'city_square',
    name: 'Городской квартал',
    kind: 'city',
    x: 290,
    z: 220,
    radius: 56,
    spawnYaw: Math.PI,
    description: 'Широкие проспекты и перекрёстки',
  },
  {
    id: 'garage_city',
    name: 'Гараж №2 (Город)',
    kind: 'garage',
    x: 210,
    z: 245,
    radius: 14,
    spawnYaw: 0,
    description: 'Городской бокс тюнинга',
  },
  {
    id: 'touge_hill',
    name: 'Серпантин (холм)',
    kind: 'touge',
    x: -360,
    z: -310,
    radius: 50,
    spawnYaw: Math.PI * 0.65,
    description: 'Подъём, уклон и перекладки',
  },
];

export const WORLD_ACTIVITIES: WorldActivity[] = [
  {
    id: 'radar_drag',
    name: 'Радар: Прямая',
    kind: 'speed_trap',
    x: -240,
    z: -190,
    radius: 14,
    targetValue: 110,
    rewardMoney: 900,
    rewardXp: 160,
  },
  {
    id: 'radar_highway',
    name: 'Радар: Восточный проспект',
    kind: 'speed_trap',
    x: 285,
    z: 40,
    radius: 15,
    targetValue: 105,
    rewardMoney: 850,
    rewardXp: 150,
  },
  {
    id: 'drift_skidpad',
    name: 'Дрифт-зона: Skidpad',
    kind: 'drift_zone',
    x: 0,
    z: -330,
    radius: 52,
    targetValue: 450,
    rewardMoney: 1400,
    rewardXp: 240,
  },
  {
    id: 'drift_industrial',
    name: 'Дрифт-зона: Доки',
    kind: 'drift_zone',
    x: 280,
    z: -160,
    radius: 58,
    targetValue: 600,
    rewardMoney: 1750,
    rewardXp: 290,
  },
  {
    id: 'jump_test',
    name: 'Трамплин: Тест-парк',
    kind: 'jump',
    x: -140,
    z: -80,
    radius: 12,
    targetValue: 12,
    rewardMoney: 1100,
    rewardXp: 180,
  },
  {
    id: 'secret_torii',
    name: 'Секрет: Ворота на холме',
    kind: 'secret',
    x: -440,
    z: -410,
    radius: 14,
    targetValue: 1,
    rewardMoney: 3000,
    rewardXp: 450,
  },
  {
    id: 'secret_pier',
    name: 'Секрет: Старый павильон',
    kind: 'secret',
    x: 520,
    z: 480,
    radius: 14,
    targetValue: 1,
    rewardMoney: 2500,
    rewardXp: 380,
  },
];
