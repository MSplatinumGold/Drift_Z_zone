import { CAR_MAP, JAPAN_CARS } from '../data/cars/japan';
import {
  DEFAULT_MODULE_IDS,
  createDefaultTuning,
  createDefaultVisual,
  getTechTreeForCar,
  sanitizeTuningForCar,
} from '../data/techTree';
import {
  CarProgress,
  GraphicsPreset,
  GraphicsSettings,
  KeyBindings,
  SaveState,
} from '../types/game';

const STORAGE_KEY = 'drift_tech_jp_save_v1';

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  throttle: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  handbrake: 'Space',
  reset: 'KeyR',
  camera: 'KeyC',
  tuning: 'KeyT',
  techTree: 'KeyG',
  lights: 'KeyF',
  mute: 'KeyM',
  nos: 'ShiftLeft',
  gearUp: 'KeyE',
  gearDown: 'KeyQ',
};

export function getGraphicsPresetConfig(preset: GraphicsPreset): GraphicsSettings {
  switch (preset) {
    case 'low':
      return {
        preset: 'low',
        textureFilter: 'pixel_sharp',
        renderScale: 0.75,
        drawDistance: 320,
        shadowQuality: 'off',
        foliageDensity: 0.3,
        reflections: 'studio',
        bloomEnabled: false,
        lodBias: 0.6,
        carStyle: 'voxel',
      };
    case 'medium':
      return {
        preset: 'medium',
        textureFilter: 'smooth',
        renderScale: 1.0,
        drawDistance: 560,
        shadowQuality: 'medium',
        foliageDensity: 0.6,
        reflections: 'studio',
        bloomEnabled: false,
        lodBias: 0.95,
        carStyle: 'voxel',
      };
    case 'high':
      return {
        preset: 'high',
        textureFilter: 'smooth',
        renderScale: 1.0,
        drawDistance: 840,
        shadowQuality: 'high',
        foliageDensity: 0.85,
        reflections: 'dynamic_low',
        bloomEnabled: true,
        lodBias: 1.2,
        carStyle: 'voxel',
      };
    case 'ultra':
      return {
        preset: 'ultra',
        textureFilter: 'smooth',
        renderScale: 1.0,
        drawDistance: 1120,
        shadowQuality: 'ultra',
        foliageDensity: 1.0,
        reflections: 'dynamic_high',
        bloomEnabled: true,
        lodBias: 1.45,
        carStyle: 'voxel',
      };
  }
}

export function createInitialSave(): SaveState {
  const cars: Record<string, CarProgress> = {};
  const starterId = 'jp_publica_p10_1961';
  const legacyOwnedIds = new Set(['jp_publica_p10_1961', 'jp_datsun_120_1955', 'jp_sports800_1965']);
  JAPAN_CARS.forEach((car) => {
    const ownedByDefault = legacyOwnedIds.has(car.id);
    const researchedByDefault = ownedByDefault || Boolean(car.isCollector);
    cars[car.id] = {
      carId: car.id,
      researched: researchedByDefault,
      owned: ownedByDefault,
      xp: car.id === starterId ? 150 : 0,
      totalXpEarned: car.id === starterId ? 150 : 0,
      researchedModules: [...DEFAULT_MODULE_IDS],
      tuning: createDefaultTuning(),
      visual: createDefaultVisual(car),
      customPresets: [],
      bestDriftCombo: 0,
      topSpeedKmh: 0,
      odometerKm: 0,
    };
  });

  return {
    version: 1,
    money: 2500,
    playerLevel: 1,
    playerTotalXp: 0,
    activeCarId: starterId,
    cars,
    activities: {},
    assists: {
      abs: true,
      tcs: false,
      esp: false,
      autoCountersteer: true,
    },
    graphics: getGraphicsPresetConfig('high'),
    audio: {
      muted: false,
      master: 0.7,
      engine: 0.75,
      tires: 0.65,
      effects: 0.7,
    },
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
    timeOfDay: 'day',
    dayCycleAuto: false,
    weather: 'clear',
    gamepadManualTransmission: false,
    gamepadClutchAxis: 3,
    cameraMode: 'chase_drift',
  };
}

export function loadSave(): SaveState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const base = createInitialSave();
    const mergedCars: Record<string, CarProgress> = { ...base.cars };
    if (parsed.cars && typeof parsed.cars === 'object') {
      for (const car of JAPAN_CARS) {
        const inc = parsed.cars[car.id];
        if (!inc) continue;
        const validIds = new Set(getTechTreeForCar(car).map((n) => n.id));
        const rawMods = Array.isArray(inc.researchedModules) ? inc.researchedModules : [];
        const researchedModules = Array.from(
          new Set([...DEFAULT_MODULE_IDS.filter((id) => validIds.has(id)), ...rawMods.filter((id) => validIds.has(id))]),
        );
        const rawTuning = { ...base.cars[car.id].tuning, ...(inc.tuning ?? {}) };
        const mergedVisual = {
          ...base.cars[car.id].visual,
          ...(inc.visual ?? {}),
          vinyls: Array.isArray(inc.visual?.vinyls) ? inc.visual.vinyls : [],
        };
        if (car.hudTheme === 'retro_60s') mergedVisual.neonEnabled = false;
        mergedCars[car.id] = {
          ...base.cars[car.id],
          ...inc,
          researched: car.isCollector ? true : inc.researched,
          researchedModules,
          tuning: sanitizeTuningForCar(car, researchedModules, rawTuning),
          visual: mergedVisual,
          customPresets: Array.isArray(inc.customPresets) ? inc.customPresets : [],
        };
      }
    }
    const activeCarId =
      parsed.activeCarId && CAR_MAP[parsed.activeCarId] && mergedCars[parsed.activeCarId]?.owned
        ? parsed.activeCarId
        : base.activeCarId;

    // Автоматический переход со старого пиксельного дефолта на сглаженные PBR-текстуры;
    // в игре активны воксельные стили (старый и гибридный прототип для AE86/R32); код прошлых 3D-моделей сохранён в carBuilder.ts.
    const loadedGraphics = { ...base.graphics, ...(parsed.graphics ?? {}) };
    if (loadedGraphics.textureFilter === 'pixel_mip') {
      loadedGraphics.textureFilter = 'smooth';
    }
    loadedGraphics.carStyle = loadedGraphics.carStyle === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel';

    return {
      ...base,
      ...parsed,
      activeCarId,
      cars: mergedCars,
      activities: parsed.activities && typeof parsed.activities === 'object' ? parsed.activities : {},
      assists: { ...base.assists, ...(parsed.assists ?? {}) },
      graphics: loadedGraphics,
      audio: { ...base.audio, ...(parsed.audio ?? {}) },
      keyBindings: { ...base.keyBindings, ...(parsed.keyBindings ?? {}) },
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSave(save: SaveState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Превышение квоты или запрет storage в приватном режиме
  }
}

export function clearSave(): SaveState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // игнорируем
  }
  return createInitialSave();
}

export function getLocalStorageSizeKb(): number {
  try {
    let bytes = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) ?? '';
      bytes += (k.length + v.length) * 2;
    }
    return Number((bytes / 1024).toFixed(2));
  } catch {
    return 0;
  }
}

export function exportSaveJson(save: SaveState): string {
  return JSON.stringify(save, null, 2);
}

export function importSaveJson(raw: string): SaveState {
  const parsed = JSON.parse(raw) as Partial<SaveState>;
  if (!parsed || typeof parsed !== 'object' || !parsed.cars) {
    throw new Error('Некорректный формат файла сохранения');
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  return loadSave();
}

export function computePlayerLevel(totalXp: number): number {
  // Плавный рост уровня игрока: 1 -> 20+
  return Math.max(1, Math.floor(1 + Math.sqrt(Math.max(0, totalXp) / 380)));
}
