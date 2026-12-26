export type SurfaceId =
  | 'asphalt_dry'
  | 'asphalt_wet'
  | 'concrete'
  | 'gravel'
  | 'dirt'
  | 'grass'
  | 'sand'
  | 'cobble'
  | 'ice_pad';

export interface SurfaceConfig {
  id: SurfaceId;
  name: string;
  muLong: number;
  muLat: number;
  rollingResistance: number;
  bumpiness: number;
  tireSqueal: number;
  skidColor: string;
  /** Следы рисуются только при торможении или вне обычного асфальта/грунта */
  isOffroadOrSpecial: boolean;
  baseColor: string;
  accentColor: string;
}

export type Drivetrain = 'RWD' | 'FWD' | 'AWD';
export type HandbrakeType = 'rear_cable' | 'hydro_rear' | 'weak_rear' | 'awd_center';
export type TireCompound = 'street' | 'drift' | 'semislick';
export type PaintFinish = 'gloss' | 'metallic' | 'matte' | 'pearl' | 'chrome';
export type RimStyle = 'steel_classic' | 'spoke_5' | 'mesh_vintage' | 'deep_dish';
export type AeroKit = 'stock' | 'street_lip' | 'gt_wing' | 'wide_rally';
export type HudTheme = 'retro_60s' | 'modern_sport';

export interface GearRatios {
  finalDrive: number;
  gears: number[]; // индексы 0 = 1-я передача, ...
  reverse: number;
}

export interface CarBaseSpecs {
  id: string;
  nation: 'japan';
  year: number;
  name: string;
  subtitle: string;
  tierLabel: string;
  hudTheme: HudTheme;
  drivetrain: Drivetrain;
  handbrakeType: HandbrakeType;
  handbrakeStrength: number; // множитель тормозного усилия задней оси
  horsepower: number; // сток л.с.
  torqueNm: number; // сток Н·м
  peakHpRpm: number;
  peakTorqueRpm: number;
  redlineRpm: number;
  idleRpm: number;
  massKg: number;
  wheelbaseM: number;
  trackWidthM: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  wheelRadiusM: number;
  wheelWidthM: number;
  cgHeightM: number;
  frontWeightDist: number; // 0..1
  dragCoeff: number;
  downforceBase: number;
  gears: GearRatios;
  defaultColor: string;
  defaultRimColor: string;
  bodyStyle:
    | 'sports800'
    | 'ke10'
    | 'datsun510'
    | 'datsun_120'
    | 'publica_p10'
    | 'honda_s600'
    | 'bluebird_310'
    | 'crown_rs'
    | 'bellett_gt'
    | 'skyline_s54'
    | 'cosmo_sport'
    | 'datsun_240z'
    | 'hilux_68'
    | 'hakosuka'
    | 'subaru_360'
    | 'toyota_2000gt'
    | 'civic_sb1'
    | 'mazda_rx3'
    | 'bluebird_610'
    | 'hilux_rn20'
    | 'celica_lb'
    | 'kenmeri_gtr'
    | 'city_turbo2'
    | 'rx7_fb'
    | 'chaser_gx61'
    | 'supra_a60'
    | 'skyline_dr30'
    | 'ae86_trueno'
    | 'rx7_fc'
    | 'silvia_s13'
    | 'galant_vr4'
    | 'skyline_r32_gtr'
    | 'civic_eg6'
    | 'rx7_fd'
    | 'impreza_gc8'
    | 'honda_nsx'
    | 'skyline_r33_gtr'
    | 'civic_ek9'
    | 'silvia_s15'
    | 'lancer_evo6'
    | 'honda_s2000'
    | 'skyline_r34_gtr';
  priceMoney: number; // цена выкупа в автосалоне (после исследования) или в магазине коллекционных
  researchXpCost: number; // цена исследования в дереве от предыдущей машины
  requiresCarId: string | null;
  requiresModuleId: string | null;
  isCollector?: boolean; // находится в отдельном магазине коллекционных
  collectorCategory?: 'rare' | 'classic' | 'utility';
  earningsMultiplier: number;
  stockZeroToHundredSec: number; // заводской разгон 0–100 км/ч
  stockTopSpeedKmh: number; // заводская максимальная скорость
}

export type ModuleBranch = 'engine' | 'transmission' | 'suspension' | 'tires' | 'body';

export interface TechModuleNode {
  id: string;
  branch: ModuleBranch;
  tier: number; // 1..4
  name: string;
  shortDesc: string;
  xpCost: number;
  requires: string[];
  col: number; // колонка в схеме дерева
  row: number; // строка (ветка)
  bonuses: {
    hpMul?: number;
    torqueMul?: number;
    massKgDelta?: number;
    redlineAdd?: number;
    gripMul?: number;
    brakeMul?: number;
    steerAngleAddDeg?: number;
    downforceAdd?: number;
    hasTurbo?: boolean;
    hasNos?: boolean;
    hasAeroOption?: boolean;
    tireCompoundUnlock?: TireCompound;
    bodyKitUnlock?: AeroKit;
  };
  unlocksSliders: TuningSliderKey[];
}

export type TuningSliderKey =
  | 'springStiffness'
  | 'damping'
  | 'rideHeight'
  | 'frontCamber'
  | 'rearCamber'
  | 'steerAngle'
  | 'brakeBalance'
  | 'finalDrive'
  | 'lsdLock'
  | 'tirePressure'
  | 'tireCompound'
  | 'turboBoost'
  | 'aeroEnabled'
  | 'downforceScale';

export interface TuningSettings {
  springStiffness: number; // 0.6..1.8
  damping: number; // 0.6..1.8
  rideHeight: number; // -0.10..+0.08 м
  frontCamber: number; // -8..0 град
  rearCamber: number; // -6..0 град
  steerAngle: number; // 30..58 град
  brakeBalance: number; // 0.4..0.8 (на перед)
  finalDrive: number; // 0.8..1.3 множитель
  lsdLock: number; // 0..1
  tirePressure: number; // 1.6..3.2 бар
  tireCompound: TireCompound;
  turboBoost: number; // 0..1.2 бар
  aeroEnabled: boolean; // по умолчанию ВЫКЛ
  downforceScale: number; // 0..1.5
}

export interface VinylLayer {
  id: string;
  shape: 'stripe_center' | 'stripe_side' | 'circle_num' | 'rising_sun' | 'diagonal' | 'checkers';
  color: string;
  x: number; // 0..1
  y: number; // 0..1
  scale: number; // 0.2..2
  rotation: number; // -180..180
  text?: string;
}

export interface VisualCustomization {
  primaryColor: string;
  secondaryColor: string;
  twoTone: boolean;
  paintFinish: PaintFinish;
  rimStyle: RimStyle;
  rimSize: number; // 0.85..1.2
  wheelOffset: number; // 0..0.10 м
  rimColor: string;
  windowTint: number; // 0.1..0.95
  aeroKit: AeroKit;
  neonEnabled: boolean;
  neonColor: string;
  headlightColor: string;
  smokeColor: string;
  vinyls: VinylLayer[];
}

export interface TuningPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  tuning: Partial<TuningSettings>;
}

export interface CarProgress {
  carId: string;
  researched: boolean;
  owned: boolean;
  xp: number;
  totalXpEarned: number;
  researchedModules: string[];
  tuning: TuningSettings;
  visual: VisualCustomization;
  customPresets: TuningPreset[];
  bestDriftCombo: number;
  topSpeedKmh: number;
  odometerKm: number;
}

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type TextureFilterMode = 'pixel_sharp' | 'pixel_mip' | 'smooth';
export type TimeOfDayMode = 'day' | 'sunset' | 'night';
export type WeatherMode = 'clear' | 'rain' | 'fog';
export type CameraMode = 'chase_drift' | 'chase_rigid' | 'hood' | 'bumper' | 'orbit';
export type CarRenderStyle = 'voxel' | 'voxel_hybrid' | 'current' | 'lowpoly';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  textureFilter: TextureFilterMode;
  renderScale: number; // 0.6..1.25
  drawDistance: number; // 250..1200
  shadowQuality: 'off' | 'low' | 'medium' | 'high' | 'ultra';
  foliageDensity: number; // 0.2..1.0
  reflections: 'studio' | 'dynamic_low' | 'dynamic_high';
  bloomEnabled: boolean;
  lodBias: number; // 0.5..1.5
  carStyle?: CarRenderStyle;
}

export interface AssistsSettings {
  abs: boolean;
  tcs: boolean;
  esp: boolean;
  autoCountersteer: boolean;
}

export interface AudioSettings {
  muted: boolean;
  master: number;
  engine: number;
  tires: number;
  effects: number;
}

export interface KeyBindings {
  throttle: string;
  brake: string;
  left: string;
  right: string;
  handbrake: string;
  reset: string;
  camera: string;
  tuning: string;
  techTree: string;
  lights: string;
  mute: string;
  nos: string;
  gearUp: string;
  gearDown: string;
}

export interface ActivityRecord {
  id: string;
  bestScore: number;
  completedCount: number;
  discovered?: boolean;
}

export interface SaveState {
  version: number;
  money: number;
  playerLevel: number;
  playerTotalXp: number;
  activeCarId: string;
  cars: Record<string, CarProgress>;
  activities: Record<string, ActivityRecord>;
  assists: AssistsSettings;
  graphics: GraphicsSettings;
  audio: AudioSettings;
  keyBindings: KeyBindings;
  timeOfDay: TimeOfDayMode;
  dayCycleAuto: boolean;
  weather: WeatherMode;
  gamepadManualTransmission: boolean;
  gamepadClutchAxis: number; // индекс оси стика для сцепления
  cameraMode: CameraMode;
}

export interface WorldZone {
  id: string;
  name: string;
  kind: 'garage' | 'dealership' | 'test_pad' | 'drag_strip' | 'skidpad' | 'touge' | 'drift_park' | 'city';
  x: number;
  z: number;
  radius: number;
  spawnYaw: number;
  description: string;
}

export interface WorldActivity {
  id: string;
  name: string;
  kind: 'speed_trap' | 'drift_zone' | 'jump' | 'secret';
  x: number;
  z: number;
  radius: number;
  targetValue: number;
  rewardMoney: number;
  rewardXp: number;
}

export interface WheelTelemetry {
  name: 'FL' | 'FR' | 'RL' | 'RR';
  grounded: boolean;
  surface: SurfaceId;
  slipAngleDeg: number;
  slipRatio: number;
  loadN: number;
  compression: number;
  rpm: number;
}

export interface VehicleTelemetry {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1=R, 0=N, 1..n
  gearLabel: string;
  throttle: number;
  brake: number;
  steer: number;
  clutch: number;
  handbrake: boolean;
  nosAmount: number;
  nosActive: boolean;
  manualActive: boolean;
  isDrifting: boolean;
  driftAngleDeg: number;
  driftBankMoney: number;
  driftBankXp: number;
  driftCombo: number;
  driftTimerRatio: number; // 0..1 до фиксации
  driftRisk: number; // 0..1 риск сгорания
  speedIncomeActive: boolean;
  absActive: boolean;
  tcsActive: boolean;
  espActive: boolean;
  nearBorderRatio: number;
  wheels: WheelTelemetry[];
  pos: [number, number, number];
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  hpCurrent: number;
  visualDamage: number; // 0..1 только визуально
  headlightsOn: boolean;
  aeroEnabled: boolean;
  downforceN: number;
  nearbyZone: WorldZone | null;
  lastCollisionForce: number;
  lastRewardText: string | null;
  lastRewardKind: 'drift' | 'burn' | 'activity' | 'speed' | null;
  lastRewardTs: number;
}

export interface PerfTelemetry {
  fps: number;
  frameTimeMs: number;
  physicsStepMs: number;
  longTaskCount: number;
  lastLongTaskMs: number;
  jsHeapMb: number | null;
  jsHeapLimitMb: number | null;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  physicsBodies: number;
  localStorageKb: number;
  isSoftwareGl: boolean;
  gamepadConnected: boolean;
  gamepadName: string;
  audioState: string;
  multiplayerStatus: string;
  errors: { time: string; message: string }[];
}

export interface EffectiveCarStats {
  hp: number;
  torqueNm: number;
  redlineRpm: number;
  massKg: number;
  gripMul: number;
  brakeMul: number;
  steerAngleDeg: number;
  downforceCoeff: number;
  hasTurbo: boolean;
  hasNos: boolean;
  hasAeroOption: boolean;
  unlockedSliders: Set<TuningSliderKey>;
  unlockedTires: TireCompound[];
  unlockedKits: AeroKit[];
  zeroToHundredSec: number;
  estTopSpeedKmh: number;
  dynoPoints: { rpm: number; hp: number; torque: number }[];
}

/** Контракт сериализации состояния машины для будущей фазы мультиплеера (Шаг 19) */
export interface NetworkCarSnapshot {
  id: string;
  carId: string;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  velocity: [number, number, number];
  steerAngle: number;
  rpm: number;
  isBraking: boolean;
  isDrifting: boolean;
  primaryColor: string;
}
