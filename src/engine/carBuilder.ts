import * as THREE from 'three';
import { CarBaseSpecs, CarRenderStyle, VisualCustomization } from '../types/game';
import { TextureBundle, buildCarPaintTexture } from './proceduralTextures';
import { buildHakosukaLowPoly } from './hakosukaStylePrototypes';
import { buildVoxelCarMesh } from './voxelCarBuilder';
import {
  buildHybridVoxelCarMesh,
  ERA6_HYBRID_ONLY_STYLES,
  ERA7_HYBRID_ONLY_STYLES,
  HYBRID_VOXEL_STYLES,
} from './hybridVoxelCarBuilder';

export type { CarRenderStyle };

export interface CarMeshRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelPivots: THREE.Group[];
  wheelSpins: THREE.Group[];
  strutMeshes: THREE.Group[];
  armMeshes: THREE.Group[];
  brakeLightsMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightSpotL: THREE.SpotLight;
  headlightSpotR: THREE.SpotLight;
  neonLight: THREE.PointLight;
  neonBarMat: THREE.MeshBasicMaterial;
  paintMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  paintCanvas: HTMLCanvasElement;
  paintTexture: THREE.CanvasTexture;
  kitGroups: {
    street_lip: THREE.Group;
    gt_wing: THREE.Group;
    wide_rally: THREE.Group;
  };
  triangleCount: number;
  applyVisual: (visual: VisualCustomization, rideHeight: number, frontCamber: number, rearCamber: number) => void;
  updateSuspensionVisuals: (wheelOffsetsY: number[], steerRad: number, wheelRots: number[]) => void;
  updateFeatures?: (dt: number, headlightsOn: boolean, isRaining: boolean, speedKmh: number) => void;
  setEnvMap: (env: THREE.Texture | null) => void;
  setVisualDamage: (amount: number) => void;
  dispose: () => void;
}

/** Чертёжные пропорции и индивидуальная скульптура каждого автомобиля (world Z: -halfL = перед, +halfL = зад) */
interface CarBlueprint {
  id: CarBaseSpecs['bodyStyle'];
  halfW: number;
  halfL: number;
  halfWB: number;
  H: number;
  rW: number;
  archR: number;
  archCenterY: number;
  sillY: number;
  /** Профиль боковины [zn (-1..1), yRatio (0..1)] от носа к корме */
  deckPts: [number, number][];
  frontLowerY: number;
  rearLowerY: number;
  /** Резкость граней кузова */
  bevelSize: number;
  bevelThick: number;
  /** Сужение в плане (вид сверху) у носа/кормы и поджатие порога снизу */
  noseTaperX: number;
  tailTaperX: number;
  rockerTuck: number;
  shoulderRoll: number;
  /** Сдвиг передней верхней брови вперед («акулий нос» Datsun 510) */
  frontBrowRake: number;
  /** Ширина основания и верха кабины (доля от halfW) */
  cabinBaseWidthRatio: number;
  cabinTopWidthRatio: number;
  /** Чертёж теплицы кабины (zn, y) */
  cabFrontBaseZn: number;
  cabFrontTopZn: number;
  cabRearTopZn: number;
  cabRearBaseZn: number;
  cabBaseY: number;
  cabRoofY: number;
  roofCrown: number;
  /** Толщина стоек A, B, C (м) */
  pillarA: number;
  pillarB: number;
  pillarC: number;
  hasVentDivider: boolean;
  /** Линии дверей и ручка */
  doorFrontZn: number;
  doorRearZn: number;
  handleZn: number;
  /** Высота бамперов */
  bumperFrontY: number;
  bumperRearY: number;
  /** Молдинги борта */
  moldingStartZn: number;
  moldingEndZn: number;
  moldingOffsetBelowBelt: number;
  mirrorZn: number;
  /** Специфика моделей */
  isPickup?: boolean;
  bedFrontZn?: number;
  bedFloorY?: number;
  isTarga?: boolean;
  isRoadster?: boolean;
  headlightStyle: 'single' | 'quad' | 'nacelle';
  headlightRadius: number;
  taillightStyle:
    | 'round_publica'
    | 'round_sports'
    | 'rect_ke10'
    | 'rect_510'
    | 'pickup_round'
    | 'quad_round'
    | 'tall_310'
    | 'twin_cosmo'
    | 'rect_240z'
    | 'rect_hakosuka'
    | 'tiny_360'
    | 'triple_celica'
    | 'quad_kenmeri'
    | 'tall_city'
    | 'band_80s'
    | 'band_supra'
    | 'band_s13';
  grilleStyle:
    | 'vertical_120'
    | 'slats_3'
    | 'oval_sports'
    | 'full_ke10'
    | 'quad_510'
    | 'oval_s600'
    | 'bars_310'
    | 'smile_crown'
    | 'quad_bellett'
    | 'quad_s54'
    | 'shark_cosmo'
    | 'long_240z'
    | 'quad_hilux'
    | 'mesh_hakosuka'
    | 'tiny_360'
    | 'teardrop_2000gt'
    | 'civic_sb1'
    | 'quad_rx3'
    | 'quad_bluebird610'
    | 'quad_celica_lb'
    | 'mesh_kenmeri'
    | 'city_turbo2'
    | 'popup_wedge'
    | 'rect_80s'
    | 'tekkamen_dr30'
    | 'silvia_s13'
    | 'galant_vr4'
    | 'r32_gtr';
  hoodBulgeH: number;
  hoodBulgeW: number;
}

function getCarBlueprint(car: CarBaseSpecs): CarBlueprint {
  const halfW = car.widthM * 0.5;
  const halfL = car.lengthM * 0.5;
  const halfWB = car.wheelbaseM * 0.5;
  const H = car.heightM;
  const rW = car.wheelRadiusM;
  const archR = rW * 1.13;
  const archCenterY = rW * 0.96;
  const sillY = rW * 0.58;

  if (car.bodyStyle === 'datsun_120') {
    // 1955 Datsun 120 Pickup: высокий узкий «горбатый» капот, пухлые понтонные крылья,
    // почти вертикальная кабина 50-х, подножки, отдельный открытый бортовой кузов с рёбрами жёсткости.
    return {
      id: 'datsun_120',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.16,
      archCenterY: rW * 0.98,
      sillY: rW * 0.72,
      deckPts: [
        [-1.0, 0.44],
        [-0.96, 0.535],
        [-0.86, 0.575],
        [-0.62, 0.60],
        [-0.36, 0.61],
        [0.11, 0.605],
        [0.14, 0.54],
        [0.98, 0.54],
        [1.0, 0.50],
      ],
      frontLowerY: rW * 0.78,
      rearLowerY: rW * 0.84,
      bevelSize: 0.032,
      bevelThick: 0.044,
      noseTaperX: 0.84,
      tailTaperX: 0.98,
      rockerTuck: 0.035,
      shoulderRoll: 0.065,
      frontBrowRake: 0,
      cabinBaseWidthRatio: 0.86,
      cabinTopWidthRatio: 0.77,
      cabFrontBaseZn: -0.34,
      cabFrontTopZn: -0.22,
      cabRearTopZn: 0.08,
      cabRearBaseZn: 0.11,
      cabBaseY: H * 0.605,
      cabRoofY: H * 0.955,
      roofCrown: 0.068,
      pillarA: 0.040,
      pillarB: 0.042,
      pillarC: 0.065,
      hasVentDivider: true,
      doorFrontZn: -0.34,
      doorRearZn: 0.09,
      handleZn: -0.02,
      bumperFrontY: rW * 0.96,
      bumperRearY: rW * 1.04,
      moldingStartZn: -0.82,
      moldingEndZn: 0.08,
      moldingOffsetBelowBelt: 0.082,
      mirrorZn: -0.60,
      isPickup: true,
      bedFrontZn: 0.16,
      bedFloorY: rW * 1.66,
      headlightStyle: 'single',
      headlightRadius: 0.092,
      taillightStyle: 'pickup_round',
      grilleStyle: 'vertical_120',
      hoodBulgeH: 0.085,
      hoodBulgeW: 0.48,
    };
  }

  if (car.bodyStyle === 'publica_p10') {
    // 1961 Toyota Publica P10: очень короткий, узкий, высокий «воздушный» седан ранних 60-х,
    // мягкие округлые обводы, выпуклая крыша, тонкие стойки, улыбающаяся решётка, намёк на хвостовые плавнички.
    return {
      id: 'publica_p10',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.12,
      archCenterY,
      sillY: rW * 0.60,
      deckPts: [
        [-1.0, 0.43],
        [-0.94, 0.525],
        [-0.80, 0.575],
        [-0.44, 0.595],
        [0.40, 0.60],
        [0.84, 0.585],
        [0.97, 0.545],
        [1.0, 0.47],
      ],
      frontLowerY: rW * 0.68,
      rearLowerY: rW * 0.74,
      bevelSize: 0.036,
      bevelThick: 0.056,
      noseTaperX: 0.88,
      tailTaperX: 0.87,
      rockerTuck: 0.052,
      shoulderRoll: 0.072,
      frontBrowRake: -0.025,
      cabinBaseWidthRatio: 0.89,
      cabinTopWidthRatio: 0.75,
      cabFrontBaseZn: -0.39,
      cabFrontTopZn: -0.17,
      cabRearTopZn: 0.34,
      cabRearBaseZn: 0.57,
      cabBaseY: H * 0.595,
      cabRoofY: H * 0.955,
      roofCrown: 0.064,
      pillarA: 0.028,
      pillarB: 0.030,
      pillarC: 0.068,
      hasVentDivider: true,
      doorFrontZn: -0.38,
      doorRearZn: 0.16,
      handleZn: 0.04,
      bumperFrontY: rW * 0.96,
      bumperRearY: rW * 1.04,
      moldingStartZn: -0.86,
      moldingEndZn: 0.88,
      moldingOffsetBelowBelt: 0.064,
      mirrorZn: -0.66,
      headlightStyle: 'single',
      headlightRadius: 0.088,
      taillightStyle: 'round_publica',
      grilleStyle: 'slats_3',
      hoodBulgeH: 0.026,
      hoodBulgeW: 0.56,
    };
  }

  if (car.bodyStyle === 'sports800') {
    // 1965 Toyota Sports 800 (UP15): ультранизкое обтекаемое купе-тарга («капля»),
    // длинный зауженный нос с выступающими гондолами фар, алюминиевая крыша тарга и покатый fastback до самой кормы.
    return {
      id: 'sports800',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.11,
      archCenterY: rW * 0.95,
      sillY: rW * 0.50,
      deckPts: [
        [-1.0, 0.36],
        [-0.94, 0.48],
        [-0.80, 0.575],
        [-0.50, 0.62],
        [-0.24, 0.62],
        [0.42, 0.60],
        [0.74, 0.555],
        [0.95, 0.49],
        [1.0, 0.40],
      ],
      frontLowerY: rW * 0.58,
      rearLowerY: rW * 0.64,
      bevelSize: 0.040,
      bevelThick: 0.060,
      noseTaperX: 0.78,
      tailTaperX: 0.76,
      rockerTuck: 0.068,
      shoulderRoll: 0.088,
      frontBrowRake: -0.045,
      cabinBaseWidthRatio: 0.84,
      cabinTopWidthRatio: 0.67,
      cabFrontBaseZn: -0.22,
      cabFrontTopZn: 0.02,
      cabRearTopZn: 0.25,
      cabRearBaseZn: 0.74,
      cabBaseY: H * 0.60,
      cabRoofY: H * 0.945,
      roofCrown: 0.052,
      pillarA: 0.026,
      pillarB: 0.042,
      pillarC: 0.036,
      hasVentDivider: true,
      doorFrontZn: -0.25,
      doorRearZn: 0.28,
      handleZn: 0.14,
      bumperFrontY: rW * 0.86,
      bumperRearY: rW * 0.94,
      moldingStartZn: -0.28,
      moldingEndZn: 0.30,
      moldingOffsetBelowBelt: 0.058,
      mirrorZn: -0.58,
      isTarga: true,
      headlightStyle: 'nacelle',
      headlightRadius: 0.088,
      taillightStyle: 'round_sports',
      grilleStyle: 'oval_sports',
      hoodBulgeH: 0.020,
      hoodBulgeW: 0.50,
    };
  }

  if (car.bodyStyle === 'ke10') {
    // 1966 Toyota Corolla KE10: чистый компактный трёхобъёмный седан, полная прямоугольная решётка
    // с одной жирной горизонтальной хром-перекладиной и фарами в хромированных квадратных рамках.
    return {
      id: 'ke10',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.13,
      archCenterY,
      sillY,
      deckPts: [
        [-1.0, 0.49],
        [-0.98, 0.565],
        [-0.92, 0.592],
        [-0.38, 0.605],
        [0.52, 0.608],
        [0.94, 0.58],
        [0.99, 0.545],
        [1.0, 0.47],
      ],
      frontLowerY: rW * 0.64,
      rearLowerY: rW * 0.69,
      bevelSize: 0.022,
      bevelThick: 0.032,
      noseTaperX: 0.94,
      tailTaperX: 0.94,
      rockerTuck: 0.032,
      shoulderRoll: 0.032,
      frontBrowRake: 0.015,
      cabinBaseWidthRatio: 0.91,
      cabinTopWidthRatio: 0.78,
      cabFrontBaseZn: -0.41,
      cabFrontTopZn: -0.20,
      cabRearTopZn: 0.34,
      cabRearBaseZn: 0.58,
      cabBaseY: H * 0.60,
      cabRoofY: H * 0.968,
      roofCrown: 0.038,
      pillarA: 0.030,
      pillarB: 0.034,
      pillarC: 0.088,
      hasVentDivider: true,
      doorFrontZn: -0.41,
      doorRearZn: 0.14,
      handleZn: 0.03,
      bumperFrontY: rW * 0.96,
      bumperRearY: rW * 1.03,
      moldingStartZn: -0.94,
      moldingEndZn: 0.94,
      moldingOffsetBelowBelt: 0.072,
      mirrorZn: -0.68,
      headlightStyle: 'single',
      headlightRadius: 0.090,
      taillightStyle: 'rect_ke10',
      grilleStyle: 'full_ke10',
      hoodBulgeH: 0.012,
      hoodBulgeW: 0.64,
    };
  }

  if (car.bodyStyle === 'subaru_360') {
    // 1958 Subaru 360 (K111): крошечная округлая «божья коровка» кей-кар, заднемоторная (RR)
    return {
      id: 'subaru_360',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.15,
      archCenterY: rW * 0.96,
      sillY: rW * 0.56,
      deckPts: [
        [-1.0, 0.36],
        [-0.90, 0.49],
        [-0.72, 0.54],
        [-0.36, 0.56],
        [0.42, 0.56],
        [0.78, 0.52],
        [0.94, 0.45],
        [1.0, 0.36],
      ],
      frontLowerY: rW * 0.66,
      rearLowerY: rW * 0.68,
      bevelSize: 0.044,
      bevelThick: 0.068,
      noseTaperX: 0.72,
      tailTaperX: 0.74,
      rockerTuck: 0.075,
      shoulderRoll: 0.11,
      frontBrowRake: -0.055,
      cabinBaseWidthRatio: 0.88,
      cabinTopWidthRatio: 0.70,
      cabFrontBaseZn: -0.44,
      cabFrontTopZn: -0.18,
      cabRearTopZn: 0.24,
      cabRearBaseZn: 0.58,
      cabBaseY: H * 0.54,
      cabRoofY: H * 0.93,
      roofCrown: 0.088,
      pillarA: 0.026,
      pillarB: 0.026,
      pillarC: 0.044,
      hasVentDivider: false,
      doorFrontZn: -0.32,
      doorRearZn: 0.26,
      handleZn: -0.20,
      bumperFrontY: rW * 0.96,
      bumperRearY: rW * 1.00,
      moldingStartZn: -0.78,
      moldingEndZn: 0.78,
      moldingOffsetBelowBelt: 0.056,
      mirrorZn: -0.68,
      headlightStyle: 'single',
      headlightRadius: 0.080,
      taillightStyle: 'tiny_360',
      grilleStyle: 'tiny_360',
      hoodBulgeH: 0.016,
      hoodBulgeW: 0.52,
    };
  }

  if (car.bodyStyle === 'crown_rs') {
    // 1955 Toyota Crown RS: солидный рамный седан 50-х с высоким салоном и широкой хром-решёткой
    return {
      id: 'crown_rs',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.13,
      archCenterY: rW * 0.97,
      sillY: rW * 0.62,
      deckPts: [
        [-1.0, 0.45],
        [-0.95, 0.535],
        [-0.84, 0.565],
        [-0.36, 0.58],
        [0.52, 0.58],
        [0.86, 0.56],
        [0.98, 0.52],
        [1.0, 0.45],
      ],
      frontLowerY: rW * 0.68,
      rearLowerY: rW * 0.72,
      bevelSize: 0.032,
      bevelThick: 0.048,
      noseTaperX: 0.89,
      tailTaperX: 0.90,
      rockerTuck: 0.042,
      shoulderRoll: 0.068,
      frontBrowRake: -0.02,
      cabinBaseWidthRatio: 0.89,
      cabinTopWidthRatio: 0.76,
      cabFrontBaseZn: -0.35,
      cabFrontTopZn: -0.18,
      cabRearTopZn: 0.36,
      cabRearBaseZn: 0.58,
      cabBaseY: H * 0.575,
      cabRoofY: H * 0.955,
      roofCrown: 0.062,
      pillarA: 0.034,
      pillarB: 0.036,
      pillarC: 0.095,
      hasVentDivider: true,
      doorFrontZn: -0.36,
      doorRearZn: 0.14,
      handleZn: 0.02,
      bumperFrontY: rW * 0.95,
      bumperRearY: rW * 1.02,
      moldingStartZn: -0.92,
      moldingEndZn: 0.92,
      moldingOffsetBelowBelt: 0.072,
      mirrorZn: -0.68,
      headlightStyle: 'single',
      headlightRadius: 0.095,
      taillightStyle: 'round_publica',
      grilleStyle: 'smile_crown',
      hoodBulgeH: 0.032,
      hoodBulgeW: 0.58,
    };
  }

  if (car.bodyStyle === 'bluebird_310') {
    // 1959 Datsun Bluebird 310: классический округлый седан, предок серии 510
    return {
      id: 'bluebird_310',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.13,
      archCenterY,
      sillY: rW * 0.60,
      deckPts: [
        [-1.0, 0.45],
        [-0.95, 0.54],
        [-0.86, 0.575],
        [-0.40, 0.588],
        [0.50, 0.588],
        [0.88, 0.568],
        [0.98, 0.52],
        [1.0, 0.45],
      ],
      frontLowerY: rW * 0.66,
      rearLowerY: rW * 0.70,
      bevelSize: 0.028,
      bevelThick: 0.042,
      noseTaperX: 0.90,
      tailTaperX: 0.90,
      rockerTuck: 0.042,
      shoulderRoll: 0.056,
      frontBrowRake: -0.015,
      cabinBaseWidthRatio: 0.89,
      cabinTopWidthRatio: 0.76,
      cabFrontBaseZn: -0.36,
      cabFrontTopZn: -0.17,
      cabRearTopZn: 0.35,
      cabRearBaseZn: 0.57,
      cabBaseY: H * 0.582,
      cabRoofY: H * 0.958,
      roofCrown: 0.054,
      pillarA: 0.030,
      pillarB: 0.034,
      pillarC: 0.088,
      hasVentDivider: true,
      doorFrontZn: -0.37,
      doorRearZn: 0.12,
      handleZn: 0.02,
      bumperFrontY: rW * 0.94,
      bumperRearY: rW * 1.02,
      moldingStartZn: -0.92,
      moldingEndZn: 0.92,
      moldingOffsetBelowBelt: 0.068,
      mirrorZn: -0.68,
      headlightStyle: 'single',
      headlightRadius: 0.088,
      taillightStyle: 'tall_310',
      grilleStyle: 'bars_310',
      hoodBulgeH: 0.020,
      hoodBulgeW: 0.60,
    };
  }

  if (car.bodyStyle === 'honda_s600') {
    // 1964 Honda S600: лёгкий открытый родстер с длинным капотом и низким ветровым стеклом
    return {
      id: 'honda_s600',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.12,
      archCenterY: rW * 0.96,
      sillY: rW * 0.52,
      deckPts: [
        [-1.0, 0.44],
        [-0.95, 0.56],
        [-0.80, 0.625],
        [-0.25, 0.65],
        [0.40, 0.635],
        [0.86, 0.60],
        [0.98, 0.55],
        [1.0, 0.46],
      ],
      frontLowerY: rW * 0.60,
      rearLowerY: rW * 0.66,
      bevelSize: 0.032,
      bevelThick: 0.048,
      noseTaperX: 0.86,
      tailTaperX: 0.86,
      rockerTuck: 0.056,
      shoulderRoll: 0.068,
      frontBrowRake: -0.02,
      cabinBaseWidthRatio: 0.86,
      cabinTopWidthRatio: 0.78,
      cabFrontBaseZn: -0.14,
      cabFrontTopZn: 0.05,
      cabRearTopZn: 0.42,
      cabRearBaseZn: 0.54,
      cabBaseY: H * 0.635,
      cabRoofY: H * 0.96,
      roofCrown: 0.02,
      pillarA: 0.022,
      pillarB: 0.022,
      pillarC: 0.022,
      hasVentDivider: false,
      doorFrontZn: -0.14,
      doorRearZn: 0.36,
      handleZn: 0.24,
      bumperFrontY: rW * 0.88,
      bumperRearY: rW * 0.96,
      moldingStartZn: -0.84,
      moldingEndZn: 0.84,
      moldingOffsetBelowBelt: 0.060,
      mirrorZn: -0.58,
      isRoadster: true,
      headlightStyle: 'single',
      headlightRadius: 0.088,
      taillightStyle: 'quad_round',
      grilleStyle: 'oval_s600',
      hoodBulgeH: 0.018,
      hoodBulgeW: 0.56,
    };
  }

  if (car.bodyStyle === 'bellett_gt') {
    // 1964 Isuzu Bellett 1600 GT: компактное спорт-купе с чёрным капотом и 4 круглыми фарами
    return {
      id: 'bellett_gt',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.13,
      archCenterY,
      sillY: rW * 0.56,
      deckPts: [
        [-1.0, 0.47],
        [-0.96, 0.565],
        [-0.86, 0.595],
        [-0.38, 0.61],
        [0.48, 0.60],
        [0.86, 0.56],
        [0.98, 0.51],
        [1.0, 0.44],
      ],
      frontLowerY: rW * 0.62,
      rearLowerY: rW * 0.68,
      bevelSize: 0.024,
      bevelThick: 0.036,
      noseTaperX: 0.91,
      tailTaperX: 0.88,
      rockerTuck: 0.044,
      shoulderRoll: 0.052,
      frontBrowRake: 0.018,
      cabinBaseWidthRatio: 0.89,
      cabinTopWidthRatio: 0.75,
      cabFrontBaseZn: -0.34,
      cabFrontTopZn: -0.11,
      cabRearTopZn: 0.30,
      cabRearBaseZn: 0.59,
      cabBaseY: H * 0.60,
      cabRoofY: H * 0.96,
      roofCrown: 0.042,
      pillarA: 0.028,
      pillarB: 0.030,
      pillarC: 0.088,
      hasVentDivider: true,
      doorFrontZn: -0.34,
      doorRearZn: 0.16,
      handleZn: 0.05,
      bumperFrontY: rW * 0.92,
      bumperRearY: rW * 0.99,
      moldingStartZn: -0.88,
      moldingEndZn: 0.86,
      moldingOffsetBelowBelt: 0.072,
      mirrorZn: -0.66,
      headlightStyle: 'quad',
      headlightRadius: 0.068,
      taillightStyle: 'rect_ke10',
      grilleStyle: 'quad_bellett',
      hoodBulgeH: 0.014,
      hoodBulgeW: 0.66,
    };
  }

  if (car.bodyStyle === 'skyline_s54') {
    // 1965 Prince Skyline 2000GT-B (S54B): длинный нос под рядную шестёрку, классический седан с красной полосой
    return {
      id: 'skyline_s54',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.13,
      archCenterY,
      sillY: rW * 0.58,
      deckPts: [
        [-1.0, 0.48],
        [-0.97, 0.57],
        [-0.90, 0.595],
        [-0.30, 0.605],
        [0.54, 0.605],
        [0.92, 0.58],
        [0.99, 0.535],
        [1.0, 0.46],
      ],
      frontLowerY: rW * 0.62,
      rearLowerY: rW * 0.68,
      bevelSize: 0.020,
      bevelThick: 0.030,
      noseTaperX: 0.95,
      tailTaperX: 0.94,
      rockerTuck: 0.034,
      shoulderRoll: 0.034,
      frontBrowRake: 0.024,
      cabinBaseWidthRatio: 0.90,
      cabinTopWidthRatio: 0.78,
      cabFrontBaseZn: -0.28,
      cabFrontTopZn: -0.09,
      cabRearTopZn: 0.40,
      cabRearBaseZn: 0.60,
      cabBaseY: H * 0.60,
      cabRoofY: H * 0.968,
      roofCrown: 0.036,
      pillarA: 0.030,
      pillarB: 0.034,
      pillarC: 0.112,
      hasVentDivider: true,
      doorFrontZn: -0.28,
      doorRearZn: 0.18,
      handleZn: 0.06,
      bumperFrontY: rW * 0.94,
      bumperRearY: rW * 1.02,
      moldingStartZn: -0.94,
      moldingEndZn: 0.94,
      moldingOffsetBelowBelt: 0.080,
      mirrorZn: -0.64,
      headlightStyle: 'quad',
      headlightRadius: 0.068,
      taillightStyle: 'quad_round',
      grilleStyle: 'quad_s54',
      hoodBulgeH: 0.012,
      hoodBulgeW: 0.68,
    };
  }

  if (car.bodyStyle === 'cosmo_sport') {
    // 1967 Mazda Cosmo Sport (L10A): ультранизкое белое роторное купе с длинными свесами и узким капотом
    return {
      id: 'cosmo_sport',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.11,
      archCenterY: rW * 0.94,
      sillY: rW * 0.46,
      deckPts: [
        [-1.0, 0.36],
        [-0.94, 0.50],
        [-0.80, 0.59],
        [-0.30, 0.62],
        [0.42, 0.61],
        [0.78, 0.57],
        [0.95, 0.50],
        [1.0, 0.40],
      ],
      frontLowerY: rW * 0.56,
      rearLowerY: rW * 0.62,
      bevelSize: 0.038,
      bevelThick: 0.056,
      noseTaperX: 0.80,
      tailTaperX: 0.78,
      rockerTuck: 0.068,
      shoulderRoll: 0.084,
      frontBrowRake: -0.05,
      cabinBaseWidthRatio: 0.85,
      cabinTopWidthRatio: 0.69,
      cabFrontBaseZn: -0.26,
      cabFrontTopZn: 0.02,
      cabRearTopZn: 0.28,
      cabRearBaseZn: 0.64,
      cabBaseY: H * 0.605,
      cabRoofY: H * 0.95,
      roofCrown: 0.044,
      pillarA: 0.026,
      pillarB: 0.028,
      pillarC: 0.046,
      hasVentDivider: false,
      doorFrontZn: -0.26,
      doorRearZn: 0.26,
      handleZn: 0.14,
      bumperFrontY: rW * 0.84,
      bumperRearY: rW * 0.90,
      moldingStartZn: -0.86,
      moldingEndZn: 0.84,
      moldingOffsetBelowBelt: 0.062,
      mirrorZn: -0.58,
      headlightStyle: 'single',
      headlightRadius: 0.086,
      taillightStyle: 'twin_cosmo',
      grilleStyle: 'shark_cosmo',
      hoodBulgeH: 0.016,
      hoodBulgeW: 0.54,
    };
  }

  if (car.bodyStyle === 'toyota_2000gt') {
    // 1967 Toyota 2000GT (MF10): низкий культовый длинноносый GT-фастбек с T-образной мордой
    return {
      id: 'toyota_2000gt',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.11,
      archCenterY: rW * 0.95,
      sillY: rW * 0.46,
      deckPts: [
        [-1.0, 0.34],
        [-0.94, 0.48],
        [-0.78, 0.58],
        [-0.22, 0.635],
        [0.44, 0.625],
        [0.78, 0.565],
        [0.95, 0.49],
        [1.0, 0.38],
      ],
      frontLowerY: rW * 0.54,
      rearLowerY: rW * 0.62,
      bevelSize: 0.036,
      bevelThick: 0.054,
      noseTaperX: 0.79,
      tailTaperX: 0.78,
      rockerTuck: 0.064,
      shoulderRoll: 0.082,
      frontBrowRake: -0.048,
      cabinBaseWidthRatio: 0.84,
      cabinTopWidthRatio: 0.68,
      cabFrontBaseZn: -0.08,
      cabFrontTopZn: 0.16,
      cabRearTopZn: 0.42,
      cabRearBaseZn: 0.82,
      cabBaseY: H * 0.615,
      cabRoofY: H * 0.955,
      roofCrown: 0.046,
      pillarA: 0.025,
      pillarB: 0.028,
      pillarC: 0.042,
      hasVentDivider: true,
      doorFrontZn: -0.10,
      doorRearZn: 0.36,
      handleZn: 0.24,
      bumperFrontY: rW * 0.82,
      bumperRearY: rW * 0.92,
      moldingStartZn: -0.34,
      moldingEndZn: 0.46,
      moldingOffsetBelowBelt: 0.056,
      mirrorZn: -0.50,
      headlightStyle: 'single',
      headlightRadius: 0.072,
      taillightStyle: 'quad_round',
      grilleStyle: 'teardrop_2000gt',
      hoodBulgeH: 0.022,
      hoodBulgeW: 0.50,
    };
  }

  if (car.bodyStyle === 'hilux_68') {
    // 1968 Toyota Hilux RN10: гранёный пикап первого поколения с 4 круглыми фарами
    return {
      id: 'hilux_68',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.15,
      archCenterY: rW * 0.98,
      sillY: rW * 0.66,
      deckPts: [
        [-1.0, 0.46],
        [-0.97, 0.555],
        [-0.88, 0.575],
        [-0.36, 0.585],
        [0.08, 0.585],
        [0.11, 0.555],
        [0.99, 0.555],
        [1.0, 0.51],
      ],
      frontLowerY: rW * 0.72,
      rearLowerY: rW * 0.78,
      bevelSize: 0.018,
      bevelThick: 0.024,
      noseTaperX: 0.96,
      tailTaperX: 0.98,
      rockerTuck: 0.026,
      shoulderRoll: 0.022,
      frontBrowRake: 0.012,
      cabinBaseWidthRatio: 0.90,
      cabinTopWidthRatio: 0.80,
      cabFrontBaseZn: -0.34,
      cabFrontTopZn: -0.20,
      cabRearTopZn: 0.06,
      cabRearBaseZn: 0.09,
      cabBaseY: H * 0.585,
      cabRoofY: H * 0.96,
      roofCrown: 0.036,
      pillarA: 0.034,
      pillarB: 0.038,
      pillarC: 0.056,
      hasVentDivider: true,
      doorFrontZn: -0.34,
      doorRearZn: 0.07,
      handleZn: -0.02,
      bumperFrontY: rW * 0.94,
      bumperRearY: rW * 1.02,
      moldingStartZn: -0.94,
      moldingEndZn: 0.94,
      moldingOffsetBelowBelt: 0.078,
      mirrorZn: -0.64,
      isPickup: true,
      bedFrontZn: 0.13,
      bedFloorY: rW * 1.62,
      headlightStyle: 'quad',
      headlightRadius: 0.072,
      taillightStyle: 'pickup_round',
      grilleStyle: 'quad_hilux',
      hoodBulgeH: 0.014,
      hoodBulgeW: 0.64,
    };
  }

  if (car.bodyStyle === 'datsun_240z') {
    // 1969 Datsun 240Z (HS30): длинный острый нос, крутой фастбек, утопленные круглые фары
    return {
      id: 'datsun_240z',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.12,
      archCenterY: rW * 0.95,
      sillY: rW * 0.50,
      deckPts: [
        [-1.0, 0.40],
        [-0.95, 0.52],
        [-0.82, 0.59],
        [-0.24, 0.62],
        [0.46, 0.61],
        [0.86, 0.565],
        [0.97, 0.50],
        [1.0, 0.40],
      ],
      frontLowerY: rW * 0.58,
      rearLowerY: rW * 0.66,
      bevelSize: 0.026,
      bevelThick: 0.038,
      noseTaperX: 0.86,
      tailTaperX: 0.88,
      rockerTuck: 0.052,
      shoulderRoll: 0.056,
      frontBrowRake: 0.032,
      cabinBaseWidthRatio: 0.87,
      cabinTopWidthRatio: 0.72,
      cabFrontBaseZn: -0.08,
      cabFrontTopZn: 0.14,
      cabRearTopZn: 0.42,
      cabRearBaseZn: 0.86,
      cabBaseY: H * 0.612,
      cabRoofY: H * 0.96,
      roofCrown: 0.036,
      pillarA: 0.028,
      pillarB: 0.032,
      pillarC: 0.058,
      hasVentDivider: false,
      doorFrontZn: -0.10,
      doorRearZn: 0.36,
      handleZn: 0.24,
      bumperFrontY: rW * 0.88,
      bumperRearY: rW * 0.95,
      moldingStartZn: -0.90,
      moldingEndZn: 0.90,
      moldingOffsetBelowBelt: 0.072,
      mirrorZn: -0.52,
      headlightStyle: 'single',
      headlightRadius: 0.088,
      taillightStyle: 'rect_240z',
      grilleStyle: 'long_240z',
      hoodBulgeH: 0.028,
      hoodBulgeW: 0.46,
    };
  }

  if (car.bodyStyle === 'hakosuka') {
    // 1969 Nissan Skyline GT-R (PGC10): строгий угловатый седан с чёрной решёткой, 4 фарами и surfline-линией
    return {
      id: 'hakosuka',
      halfW,
      halfL,
      halfWB,
      H,
      rW,
      archR: rW * 1.13,
      archCenterY,
      sillY: rW * 0.56,
      deckPts: [
        [-1.0, 0.50],
        [-0.99, 0.59],
        [-0.94, 0.61],
        [-0.36, 0.615],
        [0.54, 0.62],
        [0.96, 0.595],
        [0.995, 0.55],
        [1.0, 0.47],
      ],
      frontLowerY: rW * 0.62,
      rearLowerY: rW * 0.66,
      bevelSize: 0.013,
      bevelThick: 0.019,
      noseTaperX: 0.985,
      tailTaperX: 0.985,
      rockerTuck: 0.026,
      shoulderRoll: 0.014,
      frontBrowRake: 0.044,
      cabinBaseWidthRatio: 0.92,
      cabinTopWidthRatio: 0.80,
      cabFrontBaseZn: -0.34,
      cabFrontTopZn: -0.15,
      cabRearTopZn: 0.40,
      cabRearBaseZn: 0.61,
      cabBaseY: H * 0.612,
      cabRoofY: H * 0.975,
      roofCrown: 0.024,
      pillarA: 0.030,
      pillarB: 0.036,
      pillarC: 0.132,
      hasVentDivider: true,
      doorFrontZn: -0.35,
      doorRearZn: 0.14,
      handleZn: 0.03,
      bumperFrontY: rW * 0.93,
      bumperRearY: rW * 1.00,
      moldingStartZn: -0.96,
      moldingEndZn: 0.96,
      moldingOffsetBelowBelt: 0.088,
      mirrorZn: -0.64,
      headlightStyle: 'quad',
      headlightRadius: 0.072,
      taillightStyle: 'rect_hakosuka',
      grilleStyle: 'mesh_hakosuka',
      hoodBulgeH: 0.010,
      hoodBulgeW: 0.68,
    };
  }

  // === ЭПОХА III (1972–1977) ===
  if (car.bodyStyle === 'civic_sb1') {
    return {
      id: 'civic_sb1', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.56,
      deckPts: [[-1.0, 0.49], [-0.95, 0.56], [-0.84, 0.59], [-0.30, 0.60], [0.58, 0.605], [0.95, 0.57], [1.0, 0.49]],
      frontLowerY: rW * 0.62, rearLowerY: rW * 0.68, bevelSize: 0.024, bevelThick: 0.036,
      noseTaperX: 0.90, tailTaperX: 0.90, rockerTuck: 0.036, shoulderRoll: 0.036, frontBrowRake: 0.02,
      cabinBaseWidthRatio: 0.90, cabinTopWidthRatio: 0.78,
      cabFrontBaseZn: -0.34, cabFrontTopZn: -0.10, cabRearTopZn: 0.60, cabRearBaseZn: 0.90,
      cabBaseY: H * 0.59, cabRoofY: H * 0.965, roofCrown: 0.036,
      pillarA: 0.030, pillarB: 0.034, pillarC: 0.11, hasVentDivider: false,
      doorFrontZn: -0.34, doorRearZn: 0.24, handleZn: 0.12,
      bumperFrontY: rW * 0.95, bumperRearY: rW * 1.02,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.082, mirrorZn: -0.68,
      headlightStyle: 'single', headlightRadius: 0.084, taillightStyle: 'rect_ke10', grilleStyle: 'civic_sb1',
      hoodBulgeH: 0.010, hoodBulgeW: 0.62,
    };
  }
  if (car.bodyStyle === 'mazda_rx3') {
    return {
      id: 'mazda_rx3', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.54,
      deckPts: [[-1.0, 0.47], [-0.94, 0.565], [-0.82, 0.595], [-0.26, 0.60], [0.46, 0.605], [0.92, 0.565], [1.0, 0.48]],
      frontLowerY: rW * 0.60, rearLowerY: rW * 0.66, bevelSize: 0.022, bevelThick: 0.032,
      noseTaperX: 0.90, tailTaperX: 0.92, rockerTuck: 0.034, shoulderRoll: 0.038, frontBrowRake: 0.05,
      cabinBaseWidthRatio: 0.89, cabinTopWidthRatio: 0.76,
      cabFrontBaseZn: -0.22, cabFrontTopZn: 0.02, cabRearTopZn: 0.36, cabRearBaseZn: 0.70,
      cabBaseY: H * 0.595, cabRoofY: H * 0.96, roofCrown: 0.036,
      pillarA: 0.028, pillarB: 0.032, pillarC: 0.12, hasVentDivider: false,
      doorFrontZn: -0.24, doorRearZn: 0.24, handleZn: 0.12,
      bumperFrontY: rW * 0.92, bumperRearY: rW * 0.99,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.084, mirrorZn: -0.68,
      headlightStyle: 'quad', headlightRadius: 0.070, taillightStyle: 'twin_cosmo', grilleStyle: 'quad_rx3',
      hoodBulgeH: 0.020, hoodBulgeW: 0.56,
    };
  }
  if (car.bodyStyle === 'bluebird_610') {
    return {
      id: 'bluebird_610', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.56,
      deckPts: [[-1.0, 0.49], [-0.95, 0.58], [-0.86, 0.60], [-0.28, 0.605], [0.48, 0.618], [0.92, 0.59], [1.0, 0.50]],
      frontLowerY: rW * 0.62, rearLowerY: rW * 0.66, bevelSize: 0.022, bevelThick: 0.034,
      noseTaperX: 0.93, tailTaperX: 0.92, rockerTuck: 0.036, shoulderRoll: 0.042, frontBrowRake: 0.036,
      cabinBaseWidthRatio: 0.91, cabinTopWidthRatio: 0.78,
      cabFrontBaseZn: -0.26, cabFrontTopZn: -0.04, cabRearTopZn: 0.42, cabRearBaseZn: 0.66,
      cabBaseY: H * 0.60, cabRoofY: H * 0.968, roofCrown: 0.036,
      pillarA: 0.030, pillarB: 0.034, pillarC: 0.125, hasVentDivider: true,
      doorFrontZn: -0.28, doorRearZn: 0.18, handleZn: 0.08,
      bumperFrontY: rW * 0.94, bumperRearY: rW * 1.00,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.086, mirrorZn: -0.68,
      headlightStyle: 'quad', headlightRadius: 0.072, taillightStyle: 'rect_hakosuka', grilleStyle: 'quad_bluebird610',
      hoodBulgeH: 0.014, hoodBulgeW: 0.62,
    };
  }
  if (car.bodyStyle === 'hilux_rn20') {
    return {
      id: 'hilux_rn20', halfW, halfL, halfWB, H, rW, archR: rW * 1.15, archCenterY: rW * 0.98, sillY: rW * 0.66,
      deckPts: [[-1.0, 0.46], [-0.97, 0.56], [-0.88, 0.58], [-0.34, 0.59], [0.08, 0.59], [0.11, 0.56], [0.99, 0.56], [1.0, 0.52]],
      frontLowerY: rW * 0.72, rearLowerY: rW * 0.78, bevelSize: 0.018, bevelThick: 0.024,
      noseTaperX: 0.96, tailTaperX: 0.98, rockerTuck: 0.026, shoulderRoll: 0.022, frontBrowRake: 0.012,
      cabinBaseWidthRatio: 0.90, cabinTopWidthRatio: 0.80,
      cabFrontBaseZn: -0.34, cabFrontTopZn: -0.18, cabRearTopZn: 0.08, cabRearBaseZn: 0.11,
      cabBaseY: H * 0.59, cabRoofY: H * 0.962, roofCrown: 0.036,
      pillarA: 0.034, pillarB: 0.038, pillarC: 0.056, hasVentDivider: true,
      doorFrontZn: -0.34, doorRearZn: 0.08, handleZn: -0.02,
      bumperFrontY: rW * 0.94, bumperRearY: rW * 1.02,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.078, mirrorZn: -0.64,
      isPickup: true, bedFrontZn: 0.14, bedFloorY: rW * 1.62,
      headlightStyle: 'quad', headlightRadius: 0.074, taillightStyle: 'pickup_round', grilleStyle: 'quad_hilux',
      hoodBulgeH: 0.016, hoodBulgeW: 0.64,
    };
  }
  if (car.bodyStyle === 'celica_lb') {
    return {
      id: 'celica_lb', halfW, halfL, halfWB, H, rW, archR: rW * 1.12, archCenterY: rW * 0.95, sillY: rW * 0.52,
      deckPts: [[-1.0, 0.44], [-0.90, 0.56], [-0.76, 0.60], [-0.22, 0.605], [0.46, 0.615], [0.90, 0.57], [1.0, 0.47]],
      frontLowerY: rW * 0.58, rearLowerY: rW * 0.64, bevelSize: 0.028, bevelThick: 0.042,
      noseTaperX: 0.88, tailTaperX: 0.88, rockerTuck: 0.040, shoulderRoll: 0.052, frontBrowRake: 0.052,
      cabinBaseWidthRatio: 0.88, cabinTopWidthRatio: 0.74,
      cabFrontBaseZn: -0.16, cabFrontTopZn: 0.08, cabRearTopZn: 0.36, cabRearBaseZn: 0.82,
      cabBaseY: H * 0.60, cabRoofY: H * 0.955, roofCrown: 0.038,
      pillarA: 0.028, pillarB: 0.030, pillarC: 0.10, hasVentDivider: false,
      doorFrontZn: -0.18, doorRearZn: 0.28, handleZn: 0.16,
      bumperFrontY: rW * 0.90, bumperRearY: rW * 0.96,
      moldingStartZn: -0.90, moldingEndZn: 0.90, moldingOffsetBelowBelt: 0.072, mirrorZn: -0.66,
      headlightStyle: 'quad', headlightRadius: 0.072, taillightStyle: 'triple_celica', grilleStyle: 'quad_celica_lb',
      hoodBulgeH: 0.022, hoodBulgeW: 0.52,
    };
  }
  if (car.bodyStyle === 'kenmeri_gtr') {
    return {
      id: 'kenmeri_gtr', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.56,
      deckPts: [[-1.0, 0.50], [-0.94, 0.59], [-0.84, 0.615], [-0.26, 0.62], [0.46, 0.63], [0.92, 0.59], [1.0, 0.50]],
      frontLowerY: rW * 0.62, rearLowerY: rW * 0.66, bevelSize: 0.020, bevelThick: 0.030,
      noseTaperX: 0.93, tailTaperX: 0.92, rockerTuck: 0.032, shoulderRoll: 0.044, frontBrowRake: 0.056,
      cabinBaseWidthRatio: 0.90, cabinTopWidthRatio: 0.77,
      cabFrontBaseZn: -0.22, cabFrontTopZn: 0.0, cabRearTopZn: 0.42, cabRearBaseZn: 0.80,
      cabBaseY: H * 0.61, cabRoofY: H * 0.97, roofCrown: 0.036,
      pillarA: 0.030, pillarB: 0.034, pillarC: 0.14, hasVentDivider: false,
      doorFrontZn: -0.24, doorRearZn: 0.24, handleZn: 0.12,
      bumperFrontY: rW * 0.93, bumperRearY: rW * 1.00,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.088, mirrorZn: -0.66,
      headlightStyle: 'quad', headlightRadius: 0.074, taillightStyle: 'quad_kenmeri', grilleStyle: 'mesh_kenmeri',
      hoodBulgeH: 0.018, hoodBulgeW: 0.62,
    };
  }
  if (car.bodyStyle === 'city_turbo2') {
    return {
      id: 'city_turbo2', halfW, halfL, halfWB, H, rW, archR: rW * 1.14, archCenterY, sillY: rW * 0.56,
      deckPts: [[-1.0, 0.41], [-0.90, 0.52], [-0.42, 0.555], [0.42, 0.57], [0.95, 0.56], [1.0, 0.49]],
      frontLowerY: rW * 0.60, rearLowerY: rW * 0.64, bevelSize: 0.015, bevelThick: 0.022,
      noseTaperX: 0.94, tailTaperX: 0.94, rockerTuck: 0.022, shoulderRoll: 0.018, frontBrowRake: 0.018,
      cabinBaseWidthRatio: 0.91, cabinTopWidthRatio: 0.81,
      cabFrontBaseZn: -0.32, cabFrontTopZn: -0.10, cabRearTopZn: 0.82, cabRearBaseZn: 0.94,
      cabBaseY: H * 0.55, cabRoofY: H * 0.97, roofCrown: 0.028,
      pillarA: 0.032, pillarB: 0.034, pillarC: 0.095, hasVentDivider: false,
      doorFrontZn: -0.30, doorRearZn: 0.30, handleZn: 0.16,
      bumperFrontY: rW * 0.95, bumperRearY: rW * 0.98,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.38,
      headlightStyle: 'single', headlightRadius: 0.082, taillightStyle: 'tall_city', grilleStyle: 'city_turbo2',
      hoodBulgeH: 0.055, hoodBulgeW: 0.56,
    };
  }
  if (car.bodyStyle === 'rx7_fb') {
    return {
      id: 'rx7_fb', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.52,
      deckPts: [[-1.0, 0.36], [-0.88, 0.51], [-0.46, 0.57], [0.12, 0.585], [0.76, 0.595], [0.95, 0.56], [1.0, 0.46]],
      frontLowerY: rW * 0.58, rearLowerY: rW * 0.62, bevelSize: 0.024, bevelThick: 0.036,
      noseTaperX: 0.86, tailTaperX: 0.88, rockerTuck: 0.036, shoulderRoll: 0.040, frontBrowRake: 0.068,
      cabinBaseWidthRatio: 0.88, cabinTopWidthRatio: 0.74,
      cabFrontBaseZn: -0.16, cabFrontTopZn: 0.06, cabRearTopZn: 0.34, cabRearBaseZn: 0.86,
      cabBaseY: H * 0.58, cabRoofY: H * 0.96, roofCrown: 0.034,
      pillarA: 0.026, pillarB: 0.028, pillarC: 0.075, hasVentDivider: false,
      doorFrontZn: -0.14, doorRearZn: 0.30, handleZn: 0.16,
      bumperFrontY: rW * 0.90, bumperRearY: rW * 0.96,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.14, mirrorZn: -0.34,
      headlightStyle: 'single', headlightRadius: 0.068, taillightStyle: 'band_80s', grilleStyle: 'popup_wedge',
      hoodBulgeH: 0.016, hoodBulgeW: 0.54,
    };
  }
  if (car.bodyStyle === 'chaser_gx61') {
    return {
      id: 'chaser_gx61', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.56,
      deckPts: [[-1.0, 0.50], [-0.94, 0.585], [-0.30, 0.60], [0.46, 0.61], [0.94, 0.585], [1.0, 0.51]],
      frontLowerY: rW * 0.62, rearLowerY: rW * 0.66, bevelSize: 0.014, bevelThick: 0.020,
      noseTaperX: 0.95, tailTaperX: 0.94, rockerTuck: 0.024, shoulderRoll: 0.016, frontBrowRake: 0.024,
      cabinBaseWidthRatio: 0.91, cabinTopWidthRatio: 0.79,
      cabFrontBaseZn: -0.25, cabFrontTopZn: -0.06, cabRearTopZn: 0.40, cabRearBaseZn: 0.58,
      cabBaseY: H * 0.59, cabRoofY: H * 0.97, roofCrown: 0.028,
      pillarA: 0.030, pillarB: 0.030, pillarC: 0.11, hasVentDivider: false,
      doorFrontZn: -0.26, doorRearZn: 0.52, handleZn: 0.34,
      bumperFrontY: rW * 0.94, bumperRearY: rW * 0.98,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.68,
      headlightStyle: 'quad', headlightRadius: 0.072, taillightStyle: 'band_80s', grilleStyle: 'rect_80s',
      hoodBulgeH: 0.012, hoodBulgeW: 0.64,
    };
  }
  if (car.bodyStyle === 'supra_a60') {
    return {
      id: 'supra_a60', halfW, halfL, halfWB, H, rW, archR: rW * 1.14, archCenterY, sillY: rW * 0.54,
      deckPts: [[-1.0, 0.40], [-0.88, 0.53], [-0.42, 0.58], [0.16, 0.595], [0.74, 0.605], [0.95, 0.57], [1.0, 0.48]],
      frontLowerY: rW * 0.58, rearLowerY: rW * 0.64, bevelSize: 0.018, bevelThick: 0.026,
      noseTaperX: 0.91, tailTaperX: 0.90, rockerTuck: 0.028, shoulderRoll: 0.026, frontBrowRake: 0.058,
      cabinBaseWidthRatio: 0.90, cabinTopWidthRatio: 0.76,
      cabFrontBaseZn: -0.20, cabFrontTopZn: 0.02, cabRearTopZn: 0.34, cabRearBaseZn: 0.86,
      cabBaseY: H * 0.58, cabRoofY: H * 0.96, roofCrown: 0.030,
      pillarA: 0.028, pillarB: 0.030, pillarC: 0.11, hasVentDivider: false,
      doorFrontZn: -0.20, doorRearZn: 0.28, handleZn: 0.14,
      bumperFrontY: rW * 0.90, bumperRearY: rW * 0.96,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.15, mirrorZn: -0.36,
      headlightStyle: 'single', headlightRadius: 0.068, taillightStyle: 'band_supra', grilleStyle: 'popup_wedge',
      hoodBulgeH: 0.018, hoodBulgeW: 0.58,
    };
  }
  if (car.bodyStyle === 'skyline_dr30') {
    return {
      id: 'skyline_dr30', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.55,
      deckPts: [[-1.0, 0.50], [-0.94, 0.58], [-0.30, 0.598], [0.46, 0.61], [0.94, 0.585], [1.0, 0.50]],
      frontLowerY: rW * 0.60, rearLowerY: rW * 0.65, bevelSize: 0.013, bevelThick: 0.019,
      noseTaperX: 0.94, tailTaperX: 0.93, rockerTuck: 0.024, shoulderRoll: 0.014, frontBrowRake: 0.028,
      cabinBaseWidthRatio: 0.90, cabinTopWidthRatio: 0.78,
      cabFrontBaseZn: -0.24, cabFrontTopZn: -0.02, cabRearTopZn: 0.40, cabRearBaseZn: 0.80,
      cabBaseY: H * 0.595, cabRoofY: H * 0.97, roofCrown: 0.026,
      pillarA: 0.030, pillarB: 0.032, pillarC: 0.13, hasVentDivider: false,
      doorFrontZn: -0.24, doorRearZn: 0.24, handleZn: 0.14,
      bumperFrontY: rW * 0.93, bumperRearY: rW * 0.98,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.36,
      headlightStyle: 'quad', headlightRadius: 0.072, taillightStyle: 'quad_kenmeri', grilleStyle: 'tekkamen_dr30',
      hoodBulgeH: 0.012, hoodBulgeW: 0.62,
    };
  }
  if (car.bodyStyle === 'ae86_trueno') {
    return {
      id: 'ae86_trueno', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.54,
      deckPts: [[-1.0, 0.39], [-0.90, 0.51], [-0.30, 0.56], [0.34, 0.575], [0.90, 0.55], [1.0, 0.49]],
      frontLowerY: rW * 0.58, rearLowerY: rW * 0.62, bevelSize: 0.014, bevelThick: 0.020,
      noseTaperX: 0.91, tailTaperX: 0.91, rockerTuck: 0.026, shoulderRoll: 0.016, frontBrowRake: 0.048,
      cabinBaseWidthRatio: 0.89, cabinTopWidthRatio: 0.77,
      cabFrontBaseZn: -0.22, cabFrontTopZn: -0.01, cabRearTopZn: 0.44, cabRearBaseZn: 0.90,
      cabBaseY: H * 0.565, cabRoofY: H * 0.97, roofCrown: 0.028,
      pillarA: 0.028, pillarB: 0.030, pillarC: 0.11, hasVentDivider: false,
      doorFrontZn: -0.22, doorRearZn: 0.28, handleZn: 0.14,
      bumperFrontY: rW * 0.92, bumperRearY: rW * 0.96,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.34,
      headlightStyle: 'single', headlightRadius: 0.064, taillightStyle: 'band_80s', grilleStyle: 'popup_wedge',
      hoodBulgeH: 0.012, hoodBulgeW: 0.56,
    };
  }
  if (car.bodyStyle === 'rx7_fc') {
    return {
      id: 'rx7_fc', halfW, halfL, halfWB, H, rW, archR: rW * 1.14, archCenterY, sillY: rW * 0.52,
      deckPts: [[-1.0, 0.37], [-0.88, 0.51], [-0.36, 0.58], [0.18, 0.595], [0.72, 0.60], [0.94, 0.56], [1.0, 0.50]],
      frontLowerY: rW * 0.56, rearLowerY: rW * 0.62, bevelSize: 0.016, bevelThick: 0.022,
      noseTaperX: 0.90, tailTaperX: 0.90, rockerTuck: 0.030, shoulderRoll: 0.024, frontBrowRake: 0.068,
      cabinBaseWidthRatio: 0.88, cabinTopWidthRatio: 0.74,
      cabFrontBaseZn: -0.16, cabFrontTopZn: 0.06, cabRearTopZn: 0.36, cabRearBaseZn: 0.90,
      cabBaseY: H * 0.585, cabRoofY: H * 0.97, roofCrown: 0.036,
      pillarA: 0.028, pillarB: 0.030, pillarC: 0.10, hasVentDivider: false,
      doorFrontZn: -0.18, doorRearZn: 0.28, handleZn: 0.16,
      bumperFrontY: rW * 0.90, bumperRearY: rW * 0.95,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.14, mirrorZn: -0.32,
      headlightStyle: 'single', headlightRadius: 0.066, taillightStyle: 'band_80s', grilleStyle: 'popup_wedge',
      hoodBulgeH: 0.016, hoodBulgeW: 0.50,
    };
  }
  if (car.bodyStyle === 'silvia_s13') {
    return {
      id: 'silvia_s13', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.52,
      deckPts: [[-1.0, 0.44], [-0.90, 0.55], [-0.32, 0.595], [0.34, 0.605], [0.90, 0.585], [1.0, 0.52]],
      frontLowerY: rW * 0.58, rearLowerY: rW * 0.62, bevelSize: 0.015, bevelThick: 0.020,
      noseTaperX: 0.91, tailTaperX: 0.91, rockerTuck: 0.028, shoulderRoll: 0.020, frontBrowRake: 0.048,
      cabinBaseWidthRatio: 0.89, cabinTopWidthRatio: 0.76,
      cabFrontBaseZn: -0.22, cabFrontTopZn: 0.00, cabRearTopZn: 0.36, cabRearBaseZn: 0.78,
      cabBaseY: H * 0.595, cabRoofY: H * 0.97, roofCrown: 0.030,
      pillarA: 0.028, pillarB: 0.030, pillarC: 0.12, hasVentDivider: false,
      doorFrontZn: -0.22, doorRearZn: 0.24, handleZn: 0.14,
      bumperFrontY: rW * 0.90, bumperRearY: rW * 0.96,
      moldingStartZn: -0.92, moldingEndZn: 0.92, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.34,
      headlightStyle: 'single', headlightRadius: 0.068, taillightStyle: 'band_s13', grilleStyle: 'silvia_s13',
      hoodBulgeH: 0.014, hoodBulgeW: 0.58,
    };
  }
  if (car.bodyStyle === 'galant_vr4') {
    return {
      id: 'galant_vr4', halfW, halfL, halfWB, H, rW, archR: rW * 1.13, archCenterY, sillY: rW * 0.54,
      deckPts: [[-1.0, 0.50], [-0.92, 0.58], [-0.26, 0.595], [0.46, 0.605], [0.92, 0.58], [1.0, 0.52]],
      frontLowerY: rW * 0.58, rearLowerY: rW * 0.64, bevelSize: 0.014, bevelThick: 0.020,
      noseTaperX: 0.94, tailTaperX: 0.93, rockerTuck: 0.024, shoulderRoll: 0.016, frontBrowRake: 0.032,
      cabinBaseWidthRatio: 0.91, cabinTopWidthRatio: 0.79,
      cabFrontBaseZn: -0.26, cabFrontTopZn: -0.05, cabRearTopZn: 0.42, cabRearBaseZn: 0.78,
      cabBaseY: H * 0.590, cabRoofY: H * 0.97, roofCrown: 0.030,
      pillarA: 0.030, pillarB: 0.032, pillarC: 0.12, hasVentDivider: false,
      doorFrontZn: -0.24, doorRearZn: 0.24, handleZn: 0.14,
      bumperFrontY: rW * 0.94, bumperRearY: rW * 0.98,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.36,
      headlightStyle: 'quad', headlightRadius: 0.072, taillightStyle: 'band_80s', grilleStyle: 'galant_vr4',
      hoodBulgeH: 0.014, hoodBulgeW: 0.60,
    };
  }
  if (car.bodyStyle === 'skyline_r32_gtr') {
    return {
      id: 'skyline_r32_gtr', halfW, halfL, halfWB, H, rW, archR: rW * 1.15, archCenterY, sillY: rW * 0.53,
      deckPts: [[-1.0, 0.48], [-0.90, 0.57], [-0.28, 0.60], [0.40, 0.615], [0.92, 0.59], [1.0, 0.52]],
      frontLowerY: rW * 0.56, rearLowerY: rW * 0.62, bevelSize: 0.015, bevelThick: 0.022,
      noseTaperX: 0.93, tailTaperX: 0.92, rockerTuck: 0.026, shoulderRoll: 0.022, frontBrowRake: 0.040,
      cabinBaseWidthRatio: 0.90, cabinTopWidthRatio: 0.77,
      cabFrontBaseZn: -0.23, cabFrontTopZn: -0.02, cabRearTopZn: 0.39, cabRearBaseZn: 0.80,
      cabBaseY: H * 0.595, cabRoofY: H * 0.97, roofCrown: 0.030,
      pillarA: 0.028, pillarB: 0.032, pillarC: 0.13, hasVentDivider: false,
      doorFrontZn: -0.24, doorRearZn: 0.24, handleZn: 0.14,
      bumperFrontY: rW * 0.93, bumperRearY: rW * 0.96,
      moldingStartZn: -0.94, moldingEndZn: 0.94, moldingOffsetBelowBelt: 0.16, mirrorZn: -0.35,
      headlightStyle: 'quad', headlightRadius: 0.072, taillightStyle: 'quad_kenmeri', grilleStyle: 'r32_gtr',
      hoodBulgeH: 0.016, hoodBulgeW: 0.64,
    };
  }

  // 1968 Datsun 510: максимально гранёный клин-седан, нависающая верхняя бровь носа,
  // 4 круглые фары в глубокой тёмной маске, резкая плечевая грань Supersonic Line, широкая стойка C с жабрами.
  return {
    id: 'datsun510',
    halfW,
    halfL,
    halfWB,
    H,
    rW,
    archR: rW * 1.13,
    archCenterY,
    sillY: rW * 0.56,
    deckPts: [
      [-1.0, 0.50],
      [-0.99, 0.595],
      [-0.94, 0.612],
      [-0.40, 0.618],
      [0.54, 0.625],
      [0.96, 0.602],
      [0.995, 0.56],
      [1.0, 0.48],
    ],
    frontLowerY: rW * 0.62,
    rearLowerY: rW * 0.66,
    bevelSize: 0.013,
    bevelThick: 0.019,
    noseTaperX: 0.985,
    tailTaperX: 0.985,
    rockerTuck: 0.028,
    shoulderRoll: 0.012,
    frontBrowRake: 0.048,
    cabinBaseWidthRatio: 0.925,
    cabinTopWidthRatio: 0.805,
    cabFrontBaseZn: -0.43,
    cabFrontTopZn: -0.22,
    cabRearTopZn: 0.37,
    cabRearBaseZn: 0.59,
    cabBaseY: H * 0.612,
    cabRoofY: H * 0.978,
    roofCrown: 0.026,
    pillarA: 0.030,
    pillarB: 0.036,
    pillarC: 0.138,
    hasVentDivider: true,
    doorFrontZn: -0.44,
    doorRearZn: 0.11,
    handleZn: 0.01,
    bumperFrontY: rW * 0.95,
    bumperRearY: rW * 1.02,
    moldingStartZn: -0.96,
    moldingEndZn: 0.96,
    moldingOffsetBelowBelt: 0.088,
    mirrorZn: -0.68,
    headlightStyle: 'quad',
    headlightRadius: 0.070,
    taillightStyle: 'rect_510',
    grilleStyle: 'quad_510',
    hoodBulgeH: 0.010,
    hoodBulgeW: 0.66,
  };
}

/** Высота верхней кромки кузова по чертежу в точке z */
function sampleDeckY(bp: CarBlueprint, z: number): number {
  const zn = Math.max(-1, Math.min(1, z / bp.halfL));
  const pts = bp.deckPts;
  for (let i = 0; i < pts.length - 1; i++) {
    const [z0, y0] = pts[i];
    const [z1, y1] = pts[i + 1];
    if (zn >= z0 && zn <= z1) {
      const t = (zn - z0) / Math.max(1e-5, z1 - z0);
      return THREE.MathUtils.lerp(y0, y1, t) * bp.H;
    }
  }
  return pts[pts.length - 1][1] * bp.H;
}

/** Коэффициент ширины корпуса в плане (0..1) для указанного Z — создаёт уникальную форму каждой модели */
function samplePlanWidthRatio(bp: CarBlueprint, z: number): number {
  const zn = Math.max(-1, Math.min(1, z / bp.halfL));
  if (zn < -0.52) {
    const t = Math.min(1, (-zn - 0.52) / 0.48);
    return THREE.MathUtils.lerp(1.0, bp.noseTaperX, t * t);
  }
  if (zn > 0.52) {
    const t = Math.min(1, (zn - 0.52) / 0.48);
    return THREE.MathUtils.lerp(1.0, bp.tailTaperX, t * t);
  }
  return 1.0;
}

/** Боковая UV-проекция для винилов, полос и двухцветной окраски */
function applySideUVs(geo: THREE.BufferGeometry, halfL: number, H: number): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);
  const L = halfL * 2;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    uvs[i * 2] = Math.max(0, Math.min(1, (z + halfL) / L));
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, y / H));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Пост-формовка вытяжки кузова в плане и сечении:
 * сужение носа/кормы (Sports 800 «лодочка», Publica «яйцо», Datsun 510 острый кирпич),
 * поджатие порогов, завал плеч и лёгкий обратный наклон передней брови («акулий нос» 510).
 */
function applyPlanViewShaping(geo: THREE.BufferGeometry, bp: CarBlueprint, skipEnds = false): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    if (!skipEnds) {
      const zn = Math.max(-1, Math.min(1, z / bp.halfL));
      const deckY = sampleDeckY(bp, z);
      const yNorm = Math.max(0, Math.min(1, (y - bp.sillY) / Math.max(0.1, deckY - bp.sillY)));

      let scaleX = samplePlanWidthRatio(bp, z);
      // Поджатие нижней части порога (coke-bottle / 60s tuck)
      if (yNorm < 0.36) {
        const tuckT = (0.36 - yNorm) / 0.36;
        scaleX *= 1 - bp.rockerTuck * tuckT * tuckT;
      }
      // Мягкий завал верхнего плеча (круглее у Publica/Sports 800, острее у 510)
      if (yNorm > 0.72) {
        const shT = (yNorm - 0.72) / 0.28;
        scaleX *= 1 - bp.shoulderRoll * shT * shT;
      }
      x *= scaleX;

      // Характерный обратный скос передней брови (у 510 нос нависает вперёд сверху)
      if (zn < -0.78 && Math.abs(bp.frontBrowRake) > 0.001) {
        const fT = (-zn - 0.78) / 0.22;
        z -= bp.frontBrowRake * fT * (yNorm - 0.35);
      }
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Профиль нижней части кузова через ExtrudeGeometry с настоящими полукруглыми арками.
 * shape.x = world Z (-halfL..+halfL), shape.y = world Y.
 * После rotateY(-π/2) экструзия ложится по world X ∈ [-depthX/2, +depthX/2].
 */
function buildBodySlabGeometry(
  bp: CarBlueprint,
  depthX: number,
  bevelSize: number,
  bevelThick: number,
  includeFrontArch: boolean,
  includeRearArch: boolean,
  zStart?: number,
  zEnd?: number,
  skipPlanShaping = false,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const minZ = zStart ?? -bp.halfL;
  const maxZ = zEnd ?? bp.halfL;
  const frontZ = Math.max(minZ, -bp.halfL);
  const rearZ = Math.min(maxZ, bp.halfL);

  // Компенсируем расширение фаски внутрь арки, чтобы реальный зазор до шины совпадал с чертежом
  const effArchR = bp.archR + bevelSize;
  const fStart = -bp.halfWB - effArchR;
  const fEnd = -bp.halfWB + effArchR;
  const rStart = bp.halfWB - effArchR;
  const rEnd = bp.halfWB + effArchR;

  shape.moveTo(frontZ, bp.frontLowerY);

  if (includeFrontArch && fStart > frontZ && fEnd < rearZ) {
    shape.lineTo(fStart, bp.sillY);
    shape.absarc(-bp.halfWB, bp.archCenterY, effArchR, Math.PI, 0, true);
  } else if (frontZ < -bp.halfL + 0.05) {
    shape.lineTo(frontZ + 0.04, bp.sillY);
  }

  if (includeRearArch && rStart > frontZ && rEnd < rearZ) {
    shape.lineTo(rStart, bp.sillY);
    shape.absarc(bp.halfWB, bp.archCenterY, effArchR, Math.PI, 0, true);
  }

  shape.lineTo(rearZ, bp.rearLowerY);

  const topPts = bp.deckPts
    .map(([zn, yr]) => [zn * bp.halfL, yr * bp.H] as [number, number])
    .filter(([z]) => z >= frontZ - 0.01 && z <= rearZ + 0.01);

  if (topPts.length === 0 || topPts[topPts.length - 1][0] < rearZ - 0.01) {
    shape.lineTo(rearZ, sampleDeckY(bp, rearZ));
  }
  for (let i = topPts.length - 1; i >= 0; i--) {
    const [z, y] = topPts[i];
    if (z >= frontZ && z <= rearZ) shape.lineTo(z, y);
  }
  if (topPts.length === 0 || topPts[0][0] > frontZ + 0.01) {
    shape.lineTo(frontZ, sampleDeckY(bp, frontZ));
  }

  shape.closePath();

  const innerDepth = Math.max(0.02, depthX - bevelThick * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelSize > 0 && bevelThick > 0,
    bevelThickness: bevelThick,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 22,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(-Math.PI / 2);
  applyPlanViewShaping(geo, bp, skipPlanShaping);
  applySideUVs(geo, bp.halfL, bp.H);
  return geo;
}

/** 4-угольная панель/стекло */
function buildQuadGeometry(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z]),
      3,
    ),
  );
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

/** Трапециевидное непрозрачное ядро салона — строго повторяет наклон стёкол и никогда из них не торчит */
function buildTaperedCoreGeometry(
  pFLb: THREE.Vector3,
  pFRb: THREE.Vector3,
  pRLb: THREE.Vector3,
  pRRb: THREE.Vector3,
  pFLt: THREE.Vector3,
  pFRt: THREE.Vector3,
  pRLt: THREE.Vector3,
  pRRt: THREE.Vector3,
  inset = 0.035,
): THREE.BufferGeometry {
  const center = new THREE.Vector3()
    .add(pFLb).add(pFRb).add(pRLb).add(pRRb)
    .add(pFLt).add(pFRt).add(pRLt).add(pRRt)
    .multiplyScalar(1 / 8);

  const shrink = (v: THREE.Vector3) => {
    const d = v.clone().sub(center);
    const len = d.length();
    if (len > inset) d.multiplyScalar((len - inset) / len);
    return center.clone().add(d);
  };

  const v = [pFLb, pFRb, pRRb, pRLb, pFLt, pFRt, pRRt, pRLt].map(shrink);
  const pos: number[] = [];
  const pushQuad = (i0: number, i1: number, i2: number, i3: number) => {
    const a = v[i0], b = v[i1], c = v[i2], d = v[i3];
    pos.push(
      a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
      a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z,
    );
  };
  pushQuad(0, 1, 5, 4); // front
  pushQuad(2, 3, 7, 6); // back
  pushQuad(3, 0, 4, 7); // left
  pushQuad(1, 2, 6, 5); // right
  pushQuad(4, 5, 6, 7); // top
  pushQuad(3, 2, 1, 0); // bottom

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Прямоугольная стойка/планка между точками p0 и p1 */
function buildBeamBetween(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  thicknessX: number,
  thicknessZ: number,
  mat: THREE.Material,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(thicknessX, len + 0.012, thicknessZ),
    mat,
  );
  mesh.position.copy(p0).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Скульптурная шина LatheGeometry */
function createTireGeometry(rOuter: number, width: number): THREE.BufferGeometry {
  const rInner = rOuter * 0.60;
  const hw = width * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rInner, -hw * 0.86),
    new THREE.Vector2(rInner + (rOuter - rInner) * 0.25, -hw * 0.96),
    new THREE.Vector2(rInner + (rOuter - rInner) * 0.62, -hw),
    new THREE.Vector2(rOuter * 0.952, -hw * 0.92),
    new THREE.Vector2(rOuter * 0.992, -hw * 0.72),
    new THREE.Vector2(rOuter, -hw * 0.42),
    new THREE.Vector2(rOuter, 0),
    new THREE.Vector2(rOuter, hw * 0.42),
    new THREE.Vector2(rOuter * 0.992, hw * 0.72),
    new THREE.Vector2(rOuter * 0.952, hw * 0.92),
    new THREE.Vector2(rInner + (rOuter - rInner) * 0.62, hw),
    new THREE.Vector2(rInner + (rOuter - rInner) * 0.25, hw * 0.96),
    new THREE.Vector2(rInner, hw * 0.86),
    new THREE.Vector2(rInner * 0.96, 0),
    new THREE.Vector2(rInner, -hw * 0.86),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHelixSpringGeometry(radius = 0.052, height = 0.24, coils = 5): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const segs = 48;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = t * Math.PI * 2 * coils;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, (t - 0.5) * height, Math.sin(angle) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.010, 8, false);
}

/** Классические колёсные диски */
function buildRimGroup(
  style: VisualCustomization['rimStyle'],
  radius: number,
  width: number,
  rimMat: THREE.Material,
  darkMat: THREE.Material,
  chromeMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const rInner = radius * 0.60;
  const hw = width * 0.44;

  const barrelPts = [
    new THREE.Vector2(rInner * 0.90, -hw),
    new THREE.Vector2(rInner * 0.94, 0),
    new THREE.Vector2(rInner * 0.975, hw * 0.72),
    new THREE.Vector2(rInner * 1.02, hw * 0.96),
    new THREE.Vector2(rInner * 0.95, hw * 0.98),
    new THREE.Vector2(rInner * 0.89, hw * 0.68),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPts, 36);
  barrelGeo.rotateZ(Math.PI / 2);
  g.add(new THREE.Mesh(barrelGeo, style === 'deep_dish' ? chromeMat : rimMat));

  const innerDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(rInner * 0.88, rInner * 0.88, width * 0.68, 28, 1, true),
    darkMat,
  );
  innerDrum.rotation.z = Math.PI / 2;
  g.add(innerDrum);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.16, radius * 0.185, width * 0.82, 20),
    chromeMat,
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = width * 0.04;
  g.add(hub);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.12, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    chromeMat,
  );
  cap.rotation.z = -Math.PI / 2;
  cap.position.x = width * 0.43;
  g.add(cap);

  const xPos = width * (style === 'deep_dish' ? 0.18 : 0.30);

  if (style === 'steel_classic') {
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(rInner * 0.90, rInner * 0.88, 0.025, 32),
      rimMat,
    );
    face.rotation.z = Math.PI / 2;
    face.position.x = xPos - 0.015;
    g.add(face);
    for (let i = 0; i < 8; i++) {
      const pv = new THREE.Group();
      pv.rotation.x = (i / 8) * Math.PI * 2;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.032, rInner * 0.24, rInner * 0.18), darkMat);
      slot.position.set(xPos - 0.012, rInner * 0.60, 0);
      pv.add(slot);
      g.add(pv);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rInner * 0.46, 0.014, 8, 28), chromeMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = xPos + 0.025;
    g.add(ring);
  } else {
    const spokeCount = style === 'spoke_5' ? 5 : style === 'mesh_vintage' ? 12 : 6;
    for (let i = 0; i < spokeCount; i++) {
      const angle = (i / spokeCount) * Math.PI * 2;
      if (style === 'mesh_vintage') {
        [-0.24, 0.24].forEach((sOff) => {
          const pv = new THREE.Group();
          pv.rotation.x = angle;
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, rInner * 0.80, 8), rimMat);
          spoke.position.set(xPos, rInner * 0.48, 0);
          spoke.rotation.x = sOff;
          pv.add(spoke);
          g.add(pv);
        });
      } else {
        const pv = new THREE.Group();
        pv.rotation.x = angle;
        const spoke = new THREE.Mesh(
          new THREE.CylinderGeometry(style === 'spoke_5' ? 0.022 : 0.019, style === 'spoke_5' ? 0.035 : 0.028, rInner * 0.78, 10),
          rimMat,
        );
        spoke.position.set(xPos, rInner * 0.48, 0);
        spoke.rotation.z = style === 'deep_dish' ? -0.18 : -0.07;
        pv.add(spoke);
        g.add(pv);
      }
    }
  }

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.39;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.055, 6), chromeMat);
    lug.rotation.z = Math.PI / 2;
    lug.position.set(width * 0.42, Math.cos(a) * radius * 0.125, Math.sin(a) * radius * 0.125);
    g.add(lug);
  }
  return g;
}

/**
 * Сборка 5 индивидуальных 3D-моделей (1955–1968 Япония) с чётким узнаваемым силуэтом каждой:
 *  - Datsun 120 Pickup (1955): пухлые понтонные крылья, горбатый узкий капот, вертикальная решётка, подножки, отдельный кузов с рёбрами.
 *  - Toyota Publica P10 (1961): короткое пузатое купе-седан ранних 60-х, тонкие стойки, выпуклая крыша, плавнички на корме.
 *  - Toyota Sports 800 (1965): ультранизкая «капля» с сужением носа/хвоста, алюминиевая крыша тарга, гондолы фар и покатый fastback.
 *  - Toyota Corolla KE10 (1966): строгий компактный 3-объёмный седан, полная хром-решётка с 1 толстой перекладиной и квадратными очками фар.
 *  - Datsun 510 (1968): гранёный клин-седан, нависающая бровь носа, 4 круглые фары в чёрной маске, грань Supersonic Line и жабры на стойке C.
 */
export function buildCarMesh(
  car: CarBaseSpecs,
  visual: VisualCustomization,
  textures?: TextureBundle,
  style: CarRenderStyle = 'voxel',
): CarMeshRig {
  // Машины Эпох VI–VII существуют исключительно в новом гибридном воксельном стиле.
  if (ERA6_HYBRID_ONLY_STYLES.has(car.bodyStyle) || ERA7_HYBRID_ONLY_STYLES.has(car.bodyStyle)) {
    return buildHybridVoxelCarMesh(car, visual);
  }
  // По умолчанию предыдущие эпохи строятся в воксельном стиле;
  // прошлые процедурные 3D-модели сохранены полностью и включаются через style === 'current'.
  if (style === 'voxel_hybrid') {
    if (HYBRID_VOXEL_STYLES.has(car.bodyStyle)) {
      return buildHybridVoxelCarMesh(car, visual);
    }
    return buildVoxelCarMesh(car, visual);
  }
  if (style === 'voxel') {
    return buildVoxelCarMesh(car, visual);
  }
  if (car.bodyStyle === 'hakosuka' && style === 'lowpoly') {
    return buildHakosukaLowPoly(car, visual);
  }

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bp = getCarBlueprint(car);
  const { halfW, halfL, halfWB, H, rW, archR, archCenterY, sillY } = bp;
  const W = car.widthM;
  const L = car.lengthM;
  const halfTrack = car.trackWidthM * 0.5;
  const carAspect = L / H;

  const paintCanvas = buildCarPaintTexture(visual, undefined, carAspect);
  const paintTexture = new THREE.CanvasTexture(paintCanvas);
  paintTexture.colorSpace = THREE.SRGBColorSpace;
  paintTexture.anisotropy = 8;

  const paintMat = new THREE.MeshPhysicalMaterial({
    map: paintTexture,
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.82,
    clearcoatRoughness: 0.08,
    reflectivity: 0.72,
    envMapIntensity: 0.65,
    bumpMap: textures?.metallicFlakeBump ?? null,
    bumpScale: 0.001,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf2f5f8,
    metalness: 1.0,
    roughness: 0.08,
  });

  const brushedAluMat = new THREE.MeshStandardMaterial({
    color: 0xd6dce2,
    metalness: 0.88,
    roughness: 0.26,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x15181d,
    roughness: 0.82,
    metalness: 0.12,
  });

  const wheelWellMat = new THREE.MeshStandardMaterial({
    color: 0x0a0c0f,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const seamMat = new THREE.MeshBasicMaterial({ color: 0x101317, transparent: true, opacity: 0.56 });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x191b1f,
    roughness: 0.90,
    metalness: 0.02,
    bumpMap: textures?.tireTreadBump ?? null,
    bumpScale: 0.012,
    normalMap: textures?.tireTreadNormal ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
  });

  const discMat = new THREE.MeshStandardMaterial({
    map: textures?.brakeDiscTex ?? null,
    normalMap: textures?.brakeDiscNormal ?? null,
    color: 0xbac1ca,
    metalness: 0.86,
    roughness: 0.30,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xa62620,
    metalness: 0.36,
    roughness: 0.34,
  });

  const springMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.65,
    roughness: 0.28,
  });

  const shockMat = new THREE.MeshStandardMaterial({
    color: 0x2d3a4b,
    metalness: 0.82,
    roughness: 0.24,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.rimColor),
    metalness: 0.82,
    roughness: 0.22,
  });

  // Полностью непрозрачная тёмная тонировка (салон не генерируется)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x090d13,
    roughness: 0.05,
    metalness: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.0,
    transparent: false,
    opacity: 1.0,
    side: THREE.DoubleSide,
  });

  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    metalness: 0.94,
    roughness: 0.12,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf6f0de,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.22,
    metalness: 0.25,
    roughness: 0.12,
  });

  const lensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    clearcoat: 1.0,
  });

  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0xb01a16,
    emissive: 0xff281f,
    emissiveIntensity: 0.14,
    roughness: 0.16,
    metalness: 0.18,
  });

  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xd97512,
    emissive: 0x703400,
    emissiveIntensity: 0.12,
    roughness: 0.22,
    metalness: 0.12,
  });

  // === 1. ОСНОВНОЙ КУЗОВ С ИНДИВИДУАЛЬНЫМ ПРОФИЛЕМ И ФОРМОВКОЙ В ПЛАНЕ ===
  const bodySideZMax = bp.isPickup ? bp.bedFrontZn! * halfL - 0.05 : halfL;
  const frontSlabGeo = buildBodySlabGeometry(
    bp,
    W,
    bp.bevelSize,
    bp.bevelThick,
    true,
    !bp.isPickup,
    -halfL,
    bodySideZMax,
  );
  const bodyMesh = new THREE.Mesh(frontSlabGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // Реальная выпуклость/подштамповка капота
  if (bp.hoodBulgeH > 0.005) {
    const hFrontZ = -halfL + 0.08;
    const hRearZ = bp.cabFrontBaseZn * halfL - 0.02;
    const hLen = Math.max(0.3, hRearZ - hFrontZ);
    const hMidZ = (hFrontZ + hRearZ) * 0.5;
    const hY0 = sampleDeckY(bp, hFrontZ);
    const hY1 = sampleDeckY(bp, hRearZ);
    const hMidY = (hY0 + hY1) * 0.5;
    const hPitch = Math.atan2(hY1 - hY0, hLen) * -1;

    if (bp.id === 'datsun_120') {
      // 1955 Datsun 120: выраженный узкий округлый «горбатый» капот 50-х с хромированным ребром по центру
      const hoodShape = new THREE.Shape();
      const hw = W * bp.hoodBulgeW * 0.5;
      hoodShape.moveTo(-hw, 0);
      hoodShape.quadraticCurveTo(-hw * 0.96, bp.hoodBulgeH * 1.15, -hw * 0.52, bp.hoodBulgeH * 1.45);
      hoodShape.quadraticCurveTo(0, bp.hoodBulgeH * 1.72, hw * 0.52, bp.hoodBulgeH * 1.45);
      hoodShape.quadraticCurveTo(hw * 0.96, bp.hoodBulgeH * 1.15, hw, 0);
      hoodShape.closePath();
      const hGeo = new THREE.ExtrudeGeometry(hoodShape, {
        depth: hLen,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.015,
        bevelSegments: 3,
      });
      hGeo.translate(0, 0, -hLen * 0.5);
      const hoodMesh = new THREE.Mesh(hGeo, paintMat);
      hoodMesh.position.set(0, hMidY + bp.bevelSize * 0.3, hMidZ);
      hoodMesh.rotation.x = hPitch;
      hoodMesh.castShadow = true;
      bodyGroup.add(hoodMesh);

      // Хромированная продольная птичка/гребень на капоте
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, hLen * 0.86), chromeMat);
      crest.position.set(0, hMidY + bp.hoodBulgeH * 1.56 + bp.bevelSize * 0.4, hMidZ - 0.02);
      crest.rotation.x = hPitch;
      bodyGroup.add(crest);
    } else {
      const hoodCap = new THREE.Mesh(
        new THREE.BoxGeometry(W * bp.hoodBulgeW, bp.hoodBulgeH * 2, hLen),
        paintMat,
      );
      hoodCap.position.set(0, hMidY + bp.bevelSize * 0.45, hMidZ);
      hoodCap.rotation.x = hPitch;
      bodyGroup.add(hoodCap);
    }
  }

  // === 1a. ИНДИВИДУАЛЬНАЯ СКУЛЬПТУРА КУЗОВА ПОД КАЖДУЮ ИЗ 5 МАШИН ===
  if (bp.id === 'datsun_120') {
    // 1955 Datsun 120: «барабаны» передних фар + боковые подножки (понтонная накладка убрана — резала переднее колесо)
    const fLampY = (bp.frontLowerY + sampleDeckY(bp, -halfL)) * 0.5 + 0.07;
    [-1, 1].forEach((side) => {
      // Выраженный округлый «барабан» передней фары, заканчивающийся строго ПОЗАДИ отражателя!
      const barrelLen = 0.26;
      const lampBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(bp.headlightRadius * 1.18, bp.headlightRadius * 1.32, barrelLen, 20),
        paintMat,
      );
      lampBarrel.rotation.x = Math.PI / 2;
      lampBarrel.position.set(
        side * halfW * bp.noseTaperX * 0.78,
        fLampY,
        -halfL - bp.bevelSize + barrelLen * 0.5 + 0.008,
      );
      bodyGroup.add(lampBarrel);

      // Хромированная окантовка и стальная подножка между аркой переднего колеса и грузовым кузовом
      const stepLen = 0.72;
      const stepBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, stepLen), darkTrimMat);
      stepBoard.position.set(side * (halfW + 0.012), bp.sillY + 0.03, -0.05);
      stepBoard.castShadow = true;
      const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, stepLen + 0.01), chromeMat);
      stepTrim.position.set(side * (halfW + 0.082), bp.sillY + 0.03, -0.05);
      bodyGroup.add(stepBoard, stepTrim);
    });
  } else if (bp.id === 'publica_p10') {
    // 1961 Publica P10: лёгкие хвостовые плавнички (висящие передние цилиндры-гребни убраны)
    [-1, 1].forEach((side) => {
      // Характерные невысокие задние «брови»-плавнички P10
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.068, 0.52), paintMat);
      fin.position.set(side * halfW * 0.78, sampleDeckY(bp, halfL * 0.80) + 0.028, halfL * 0.74);
      fin.rotation.x = -0.07;
      fin.castShadow = true;
      bodyGroup.add(fin);
      const finTrim = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.50), chromeMat);
      finTrim.position.set(side * halfW * 0.78, sampleDeckY(bp, halfL * 0.80) + 0.062, halfL * 0.74);
      finTrim.rotation.x = -0.07;
      bodyGroup.add(finTrim);
    });
  } else if (bp.id === 'sports800') {
    // 1965 Toyota Sports 800: боковые жабры охлаждения (висящие передние цилиндры над носом убраны)
    // Боковые жабры охлаждения за передними колёсами
    [-1, 1].forEach((side) => {
      for (let g = 0; g < 3; g++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.14), darkTrimMat);
        louver.position.set(side * (halfW - 0.005), H * 0.44 - g * 0.028, -halfWB + 0.44);
        bodyGroup.add(louver);
      }
    });
  } else if (bp.id === 'ke10') {
    // 1966 Corolla KE10: аккуратная решётка вентиляции (жабо) перед лобовым стеклом
    const cowlVent = new THREE.Mesh(new THREE.BoxGeometry(W * 0.48, 0.012, 0.065), darkTrimMat);
    cowlVent.position.set(0, sampleDeckY(bp, bp.cabFrontBaseZn * halfL - 0.05) + bp.bevelSize + 0.006, bp.cabFrontBaseZn * halfL - 0.06);
    bodyGroup.add(cowlVent);
  } else if (bp.id === 'datsun510') {
    // 1968 Datsun 510: резкая плечевая грань Supersonic Line + передний спортивный фартук в цвет кузова
    [-1, 1].forEach((side) => {
      const crease = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, L * 0.96), paintMat);
      crease.position.set(side * (halfW + 0.004), H * 0.568, 0);
      bodyGroup.add(crease);
    });
    // Чёрный акцентный борт по низу порога (классический облик 510)
    [-1, 1].forEach((side) => {
      const rockerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.048, halfWB * 1.44), darkTrimMat);
      rockerStrip.position.set(side * (halfW - 0.028), sillY + 0.04, 0);
      bodyGroup.add(rockerStrip);
    });
    // Задняя тёмная декоративная накладка между фонарями 510
    const rearGarnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.145, 0.022), darkTrimMat);
    rearGarnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.05, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(rearGarnish);
    // Нижний передний фартук-спойлер (в цвет кузова)
    const valance = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.095, 0.10), paintMat);
    valance.position.set(0, bp.frontLowerY - 0.01, -halfL + 0.04);
    valance.rotation.x = 0.25;
    bodyGroup.add(valance);
  } else if (bp.id === 'subaru_360') {
    // 1958 Subaru 360: задние воздухозаборники охлаждения двигателя (компоновка RR)
    [-1, 1].forEach((side) => {
      for (let g = 0; g < 3; g++) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.12), darkTrimMat);
        vent.position.set(side * (halfW * 0.90), H * 0.44 - g * 0.028, halfL * 0.64);
        bodyGroup.add(vent);
      }
    });
  } else if (bp.id === 'bellett_gt') {
    // 1964 Isuzu Bellett 1600 GT: фирменный матово-чёрный капот
    const hoodZ0 = -halfL + 0.12;
    const hoodZ1 = bp.cabFrontBaseZn * halfL - 0.04;
    const hLen = Math.max(0.4, hoodZ1 - hoodZ0);
    const hMidY = (sampleDeckY(bp, hoodZ0) + sampleDeckY(bp, hoodZ1)) * 0.5;
    const blackHood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.68, 0.016, hLen), darkTrimMat);
    blackHood.position.set(0, hMidY + bp.bevelSize + 0.012, (hoodZ0 + hoodZ1) * 0.5);
    bodyGroup.add(blackHood);
  } else if (bp.id === 'skyline_s54') {
    // 1965 Prince Skyline 2000GT-B: фирменная красная боковая полоса GT-B
    [-1, 1].forEach((side) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, L * 0.86), caliperMat);
      stripe.position.set(side * (halfW + 0.005), H * 0.525, 0);
      bodyGroup.add(stripe);
    });
  } else if (bp.id === 'toyota_2000gt') {
    // 1967 Toyota 2000GT: хромированные жабры за передними крыльями + двойной выхлоп по центру
    [-1, 1].forEach((side) => {
      for (let g = 0; g < 3; g++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.15), chromeMat);
        louver.position.set(side * (halfW - 0.004), H * 0.43 - g * 0.026, -halfWB + 0.48);
        bodyGroup.add(louver);
      }
    });
    [-0.08, 0.08].forEach((ex) => {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.24, 12), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ex, sillY + 0.02, halfL - 0.02);
      bodyGroup.add(tip);
    });
  } else if (bp.id === 'cosmo_sport') {
    // 1967 Mazda Cosmo Sport: двойной выхлоп по бокам
    [-halfW * 0.45, halfW * 0.45].forEach((ex) => {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.22, 12), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ex, sillY + 0.02, halfL - 0.02);
      bodyGroup.add(tip);
    });
  } else if (bp.id === 'datsun_240z') {
    // 1969 Datsun 240Z: тёмная задняя панель между фонарями и передняя губа
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.80, 0.145, 0.024), darkTrimMat);
    garnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.04, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(garnish);
    const chin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.072, 0.10), darkTrimMat);
    chin.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.06);
    chin.rotation.x = 0.24;
    bodyGroup.add(chin);
  } else if (bp.id === 'hakosuka') {
    // 1969 Skyline GT-R PGC10: surfline-грань, чёрные пороги, задняя накладка и передний спойлер
    [-1, 1].forEach((side) => {
      const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.046, halfWB * 1.44), darkTrimMat);
      rocker.position.set(side * (halfW - 0.022), sillY + 0.04, 0);
      bodyGroup.add(rocker);
    });
    const rearGarnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.16, 0.024), darkTrimMat);
    rearGarnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.045, halfL + bp.bevelSize - 0.002);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.088, 0.11), darkTrimMat);
    lip.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.04);
    lip.rotation.x = 0.25;
    const duck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.044, 0.08), paintMat);
    duck.position.set(0, sampleDeckY(bp, halfL) + 0.032, halfL - 0.02);
    duck.rotation.x = -0.35;
    bodyGroup.add(rearGarnish, lip, duck);
  } else if (bp.id === 'city_turbo2') {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.048, 0.18), darkTrimMat);
    scoop.position.set(0, sampleDeckY(bp, -halfL * 0.68) + 0.046, -halfL * 0.68);
    const roofLip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.042, 0.14), darkTrimMat);
    roofLip.position.set(0, H * 0.94, halfL - 0.20);
    bodyGroup.add(scoop, roofLip);
  } else if (bp.id === 'rx7_fb') {
    const chin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.075, 0.12), darkTrimMat);
    chin.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.06);
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.15, 0.022), darkTrimMat);
    garnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.04, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(chin, garnish);
  } else if (bp.id === 'chaser_gx61') {
    [-1, 1].forEach((side) => {
      const twoTone = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.18, L * 0.90), brushedAluMat);
      twoTone.position.set(side * (halfW + 0.004), sillY + 0.10, 0);
      bodyGroup.add(twoTone);
    });
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.155, 0.022), darkTrimMat);
    garnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.045, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(garnish);
  } else if (bp.id === 'supra_a60') {
    const chin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.085, 0.12), darkTrimMat);
    chin.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.06);
    const wingTop = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.045, 0.22), darkTrimMat);
    wingTop.position.set(0, H * 0.92, 0.86);
    const deckLip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.048, 0.10), darkTrimMat);
    deckLip.position.set(0, sampleDeckY(bp, halfL) + 0.028, halfL - 0.04);
    bodyGroup.add(chin, wingTop, deckLip);
  } else if (bp.id === 'skyline_dr30') {
    [-1, 1].forEach((side) => {
      const twoTone = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.20, L * 0.92), darkTrimMat);
      twoTone.position.set(side * (halfW + 0.004), sillY + 0.11, 0);
      bodyGroup.add(twoTone);
    });
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.09, 0.12), darkTrimMat);
    lip.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.05);
    const rearGarnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.17, 0.024), darkTrimMat);
    rearGarnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.045, halfL + bp.bevelSize - 0.002);
    const rearLip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.048, 0.11), darkTrimMat);
    rearLip.position.set(0, sampleDeckY(bp, halfL) + 0.028, halfL - 0.04);
    bodyGroup.add(lip, rearGarnish, rearLip);
  } else if (bp.id === 'ae86_trueno') {
    [-1, 1].forEach((side) => {
      const panda = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.20, L * 0.92), darkTrimMat);
      panda.position.set(side * (halfW + 0.004), sillY + 0.10, 0);
      bodyGroup.add(panda);
    });
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.075, 0.12), darkTrimMat);
    lip.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.05);
    const rearGarnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.15, 0.022), darkTrimMat);
    rearGarnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.04, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(lip, rearGarnish);
  } else if (bp.id === 'rx7_fc') {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.36), paintMat);
    scoop.position.set(0, sampleDeckY(bp, -halfL * 0.44) + 0.026, -halfL * 0.44);
    const scoopVent = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.05), darkTrimMat);
    scoopVent.position.set(0, sampleDeckY(bp, -halfL * 0.44) + 0.028, -halfL * 0.44 - 0.17);
    const chin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.08, 0.12), darkTrimMat);
    chin.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.06);
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.16, 0.022), darkTrimMat);
    garnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.04, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(scoop, scoopVent, chin, garnish);
  } else if (bp.id === 'silvia_s13') {
    [-1, 1].forEach((side) => {
      const twoTone = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.19, L * 0.92), brushedAluMat);
      twoTone.position.set(side * (halfW + 0.004), sillY + 0.10, 0);
      bodyGroup.add(twoTone);
    });
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.145, 0.022), darkTrimMat);
    garnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.04, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(garnish);
  } else if (bp.id === 'galant_vr4') {
    const ic = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 0.11, 0.04), brushedAluMat);
    ic.position.set(0, bp.frontLowerY + 0.075, -halfL + 0.02);
    [-1, 1].forEach((s) => {
      const fog = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.08, 0.032),
        new THREE.MeshStandardMaterial({ color: 0xf2cf46, emissive: 0xb89614, emissiveIntensity: 0.45, roughness: 0.28 }),
      );
      fog.position.set(s * W * 0.31, bp.frontLowerY + 0.085, -halfL - 0.002);
      bodyGroup.add(fog);
    });
    const deckLip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.048, 0.10), paintMat);
    deckLip.position.set(0, sampleDeckY(bp, halfL) + 0.024, halfL - 0.07);
    bodyGroup.add(ic, deckLip);
  } else if (bp.id === 'skyline_r32_gtr') {
    const ic = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 0.13, 0.04), brushedAluMat);
    ic.position.set(0, bp.frontLowerY + 0.08, -halfL + 0.02);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.90, 0.06, 0.12), darkTrimMat);
    lip.position.set(0, bp.frontLowerY - 0.015, -halfL + 0.04);
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.048, 0.20), paintMat);
    wingBlade.position.set(0, sampleDeckY(bp, halfL) + 0.20, halfL - 0.16);
    [-1, 1].forEach((s) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.14), paintMat);
      strut.position.set(s * W * 0.31, sampleDeckY(bp, halfL) + 0.10, halfL - 0.16);
      bodyGroup.add(strut);
    });
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.175, 0.024), darkTrimMat);
    garnish.position.set(0, (bp.rearLowerY + sampleDeckY(bp, halfL)) * 0.5 + 0.045, halfL + bp.bevelSize - 0.002);
    bodyGroup.add(ic, lip, wingBlade, garnish);
  }

  // === 1b. ГРУЗОВАЯ ПЛАТФОРМА ПИКАПА 1955 DATSUN 120 ===
  if (bp.isPickup) {
    const bedFrontZ = bp.bedFrontZn! * halfL;
    const bedRearZ = halfL;
    const bedLen = bedRearZ - bedFrontZ;
    const bedCenterZ = (bedFrontZ + bedRearZ) * 0.5;
    const bedFloorY = bp.bedFloorY!;
    const bedTopY = sampleDeckY(bp, bedCenterZ) + 0.016;
    const bedWallThick = 0.078;
    const bedHalfW = halfW * 0.96; // чуть уже крыльев кабины — классический профиль старого пикапа!
    const bedInnerHalfW = bedHalfW - bedWallThick;

    const sideWallGeo = buildBodySlabGeometry(
      bp,
      bedWallThick,
      0.012,
      0.015,
      false,
      true,
      bedFrontZ,
      bedRearZ,
      true, // ровные прямые борта кузова без искажения
    );
    [-1, 1].forEach((side) => {
      const wall = new THREE.Mesh(sideWallGeo, paintMat);
      wall.position.x = side * (bedHalfW - bedWallThick * 0.5);
      wall.castShadow = true;
      wall.receiveShadow = true;
      bodyGroup.add(wall);

      // Отбортовка верхнего края грузового борта (загнута наружу, как на настоящем 120)
      const rail = new THREE.Mesh(new THREE.BoxGeometry(bedWallThick + 0.048, 0.028, bedLen + 0.015), paintMat);
      rail.position.set(side * (bedHalfW - bedWallThick * 0.5 + 0.014), bedTopY + 0.008, bedCenterZ);
      rail.castShadow = true;
      bodyGroup.add(rail);

      // 4 характерных наружных вертикальных ребра жёсткости на бортах + 3 крюка под верёвку
      const ribH = bedTopY - bp.rearLowerY - 0.06;
      [0.14, 0.38, 0.62, 0.86].forEach((t) => {
        const rz = THREE.MathUtils.lerp(bedFrontZ, bedRearZ, t);
        if (Math.abs(rz - halfWB) > archR * 0.95) {
          const extRib = new THREE.Mesh(new THREE.BoxGeometry(0.022, ribH, 0.036), paintMat);
          extRib.position.set(side * (bedHalfW + 0.008), bp.rearLowerY + 0.03 + ribH * 0.5, rz);
          bodyGroup.add(extRib);
        }
      });
      [0.24, 0.52, 0.80].forEach((t) => {
        const hook = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.068), chromeMat);
        hook.position.set(side * (bedHalfW + 0.024), bedTopY - 0.052, THREE.MathUtils.lerp(bedFrontZ, bedRearZ, t));
        bodyGroup.add(hook);
      });

      // Аккуратные внутренние кожухи задних арок, СТРОГО прижатые к внутренним стенкам борта
      // (ТОЛЬКО rotation.z = PI/2, чтобы дуга смотрела ВВЕРХ!)
      const tubW = 0.175;
      const tubR = archR * 0.90;
      const tub = new THREE.Mesh(
        new THREE.CylinderGeometry(tubR, tubR, tubW, 22, 1, false, 0, Math.PI),
        paintMat,
      );
      tub.rotation.z = Math.PI / 2;
      tub.position.set(side * (bedInnerHalfW - tubW * 0.48), archCenterY + 0.01, halfWB);
      tub.castShadow = true;
      tub.receiveShadow = true;
      bodyGroup.add(tub);
    });

    // Тёмный стальной пол платформы с продольными рёбрами
    const bedFloor = new THREE.Mesh(
      new THREE.BoxGeometry(bedInnerHalfW * 2.02, 0.036, bedLen - 0.02),
      darkTrimMat,
    );
    bedFloor.position.set(0, bedFloorY, bedCenterZ);
    bedFloor.receiveShadow = true;
    bodyGroup.add(bedFloor);

    for (let r = -4; r <= 4; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, bedLen * 0.94), shockMat);
      rib.position.set(r * (bedInnerHalfW * 0.19), bedFloorY + 0.024, bedCenterZ);
      bodyGroup.add(rib);
    }

    // Передняя переборка платформы
    const bulkheadH = bedTopY - bp.rearLowerY;
    const bulkhead = new THREE.Mesh(
      new THREE.BoxGeometry(bedHalfW * 2.0, bulkheadH, 0.055),
      paintMat,
    );
    bulkhead.position.set(0, bp.rearLowerY + bulkheadH * 0.5, bedFrontZ + 0.025);
    bulkhead.castShadow = true;
    bodyGroup.add(bulkhead);

    // Задний откидной борт с верхним валиком, рёбрами и двумя хром-защёлками
    const tg = new THREE.Mesh(new THREE.BoxGeometry(bedHalfW * 2.0, bulkheadH, 0.056), paintMat);
    tg.position.set(0, bp.rearLowerY + bulkheadH * 0.5, bedRearZ - 0.024);
    tg.castShadow = true;
    tg.receiveShadow = true;
    bodyGroup.add(tg);

    const tgTopRail = new THREE.Mesh(new THREE.BoxGeometry(bedHalfW * 2.04, 0.032, 0.072), paintMat);
    tgTopRail.position.set(0, bedTopY + 0.008, bedRearZ - 0.022);
    bodyGroup.add(tgTopRail);

    [-bedHalfW * 0.56, bedHalfW * 0.56].forEach((hx) => {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.020), chromeMat);
      latch.position.set(hx, bedTopY - 0.055, bedRearZ + 0.012);
      bodyGroup.add(latch);
    });
    const tgCrease = new THREE.Mesh(new THREE.BoxGeometry(bedHalfW * 1.44, 0.012, 0.012), seamMat);
    tgCrease.position.set(0, bedTopY - 0.20, bedRearZ + 0.010);
    bodyGroup.add(tgCrease);
  }

  // === 1c. ДНИЩЕ И ГЛУХИЕ ПОДКРЫЛКИ (ВЕРНАЯ ОРИЕНТАЦИЯ ВВЕРХ!) ===
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(W * 0.80, 0.12, L * 0.84), wheelWellMat);
  floorPan.position.set(0, sillY + 0.05, 0);
  bodyGroup.add(floorPan);

  const wellBackingGeo = new THREE.BoxGeometry(0.04, archR * 1.18, archR * 2.15);
  const wellArchGeo = new THREE.CylinderGeometry(
    archR * 1.00,
    archR * 1.00,
    car.wheelWidthM * 1.80,
    24,
    1,
    true,
    0,
    Math.PI,
  );
  [
    [-halfTrack, -halfWB, -1],
    [halfTrack, -halfWB, 1],
    [-halfTrack, halfWB, -1],
    [halfTrack, halfWB, 1],
  ].forEach(([ax, az, side]) => {
    const liner = new THREE.Mesh(wellArchGeo, wheelWellMat);
    // ТОЛЬКО rotation.z = PI/2 — свод подкрылка смотрит СТРОГО ВВЕРХ над колесом!
    liner.rotation.z = Math.PI / 2;
    liner.position.set(ax * 0.92, archCenterY, az);
    bodyGroup.add(liner);

    const shield = new THREE.Mesh(wellBackingGeo, wheelWellMat);
    shield.position.set(side * (halfW - car.wheelWidthM * 1.42), archCenterY + archR * 0.42, az);
    bodyGroup.add(shield);

    const lipX = bp.isPickup && az > 0 ? halfW * 0.96 + 0.002 : halfW + 0.002;
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(archR * 1.02, 0.015, 8, 28, Math.PI),
      paintMat,
    );
    lip.rotation.y = Math.PI / 2;
    lip.position.set(side * lipX, archCenterY, az);
    bodyGroup.add(lip);
  });

  // Выхлопная труба
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.40, 14), shockMat);
  muffler.rotation.x = Math.PI / 2;
  muffler.position.set(halfW * 0.42, sillY + 0.01, halfL * 0.56);
  const exhaustTip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.54, 10), chromeMat);
  exhaustTip.rotation.x = Math.PI / 2;
  exhaustTip.position.set(halfW * 0.42, sillY + 0.01, halfL * 0.84);
  bodyGroup.add(muffler, exhaustTip);

  // === 2. КАБИНА (ОКРАШЕННЫЕ СТОЙКИ A/B/C + КРЫША + ТОЧНОЕ ПРИЗМАТИЧЕСКОЕ ЯДРО + СТЁКЛА) ===
  const cBW = halfW * bp.cabinBaseWidthRatio;
  const cTW = halfW * bp.cabinTopWidthRatio;
  const fbZ = bp.cabFrontBaseZn * halfL;
  const ftZ = bp.cabFrontTopZn * halfL;
  const rtZ = bp.cabRearTopZn * halfL;
  const rbZ = bp.cabRearBaseZn * halfL;
  const cbY = bp.cabBaseY;
  const ctY = bp.cabRoofY;
  const roofMat = bp.isTarga ? brushedAluMat : paintMat;

  const pFLb = new THREE.Vector3(-cBW, cbY, fbZ);
  const pFRb = new THREE.Vector3(cBW, cbY, fbZ);
  const pRLb = new THREE.Vector3(-cBW, cbY, rbZ);
  const pRRb = new THREE.Vector3(cBW, cbY, rbZ);

  const pFLt = new THREE.Vector3(-cTW, ctY, ftZ);
  const pFRt = new THREE.Vector3(cTW, ctY, ftZ);
  const pRLt = new THREE.Vector3(-cTW, ctY, rtZ);
  const pRRt = new THREE.Vector3(cTW, ctY, rtZ);

  // Резиновый уплотнитель основания ветрового стекла
  const cowlBar = new THREE.Mesh(new THREE.BoxGeometry(cBW * 2.02, 0.024, 0.042), darkTrimMat);
  cowlBar.position.set(0, cbY + 0.008, fbZ);
  bodyGroup.add(cowlBar);

  // Лобовое стекло
  const wsGeo = buildQuadGeometry(
    pFRb.clone().lerp(pFLb, 0.03).add(new THREE.Vector3(0, 0.010, 0.012)),
    pFLb.clone().lerp(pFRb, 0.03).add(new THREE.Vector3(0, 0.010, 0.012)),
    pFLt.clone().lerp(pFRt, 0.03).add(new THREE.Vector3(0, -0.008, 0.012)),
    pFRt.clone().lerp(pFLt, 0.03).add(new THREE.Vector3(0, -0.008, 0.012)),
  );
  bodyGroup.add(new THREE.Mesh(wsGeo, glassMat));

  if (bp.isRoadster) {
    // Открытый кокпит родстера (Honda S600): только ветровое стекло, хром-стойки, тёмная ванна и кресла
    const tubLen = Math.max(0.5, rbZ - fbZ);
    const tubFloor = new THREE.Mesh(new THREE.BoxGeometry(cBW * 1.88, 0.06, tubLen), wheelWellMat);
    tubFloor.position.set(0, cbY - 0.03, (fbZ + rbZ) * 0.5);
    bodyGroup.add(tubFloor);
    [-cBW * 0.44, cBW * 0.44].forEach((sx) => {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(cBW * 0.62, 0.24, 0.09), darkTrimMat);
      seatBack.position.set(sx, cbY + 0.08, rbZ - 0.14);
      seatBack.rotation.x = -0.18;
      bodyGroup.add(seatBack);
    });
    const tonneau = new THREE.Mesh(new THREE.BoxGeometry(cBW * 1.92, 0.048, 0.14), darkTrimMat);
    tonneau.position.set(0, cbY + 0.015, rbZ - 0.02);
    bodyGroup.add(tonneau);
    [-1, 1].forEach((side) => {
      const sFLb = side < 0 ? pFLb : pFRb;
      const sFLt = side < 0 ? pFLt : pFRt;
      bodyGroup.add(buildBeamBetween(sFLb, sFLt, bp.pillarA, bp.pillarA * 1.25, chromeMat));
    });
    bodyGroup.add(
      buildBeamBetween(
        pFLt.clone().add(new THREE.Vector3(0, -0.004, -0.004)),
        pFRt.clone().add(new THREE.Vector3(0, -0.004, -0.004)),
        0.018,
        0.018,
        chromeMat,
      ),
    );
  } else {
    // Крыша со сводом, характерным для эпохи (пухлая у 120/P10, плоская у 510, алюминиевая тарга у S800)
    const roofLen = rtZ - ftZ;
    const roofMidZ = (ftZ + rtZ) * 0.5;
    const roofShape = new THREE.Shape();
    const rw = cTW;
    const rc = bp.roofCrown;
    roofShape.moveTo(-rw - 0.012, -0.016);
    roofShape.quadraticCurveTo(-rw - 0.01, rc * 0.55, -rw * 0.84, rc * 0.88);
    roofShape.quadraticCurveTo(0, rc * 1.18, rw * 0.84, rc * 0.88);
    roofShape.quadraticCurveTo(rw + 0.01, rc * 0.55, rw + 0.012, -0.016);
    roofShape.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: roofLen + 0.01,
      bevelEnabled: true,
      bevelThickness: bp.id === 'datsun510' || bp.id === 'hakosuka' ? 0.014 : 0.024,
      bevelSize: bp.id === 'datsun510' || bp.id === 'hakosuka' ? 0.010 : 0.016,
      bevelSegments: 3,
      curveSegments: 12,
    });
    roofGeo.translate(0, 0, -(roofLen + 0.01) * 0.5);
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.set(0, ctY, roofMidZ);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    bodyGroup.add(roofMesh);

    const rearDeckBar = new THREE.Mesh(new THREE.BoxGeometry(cBW * 2.02, 0.024, 0.042), darkTrimMat);
    rearDeckBar.position.set(0, cbY + 0.008, rbZ);
    bodyGroup.add(rearDeckBar);

    // Задняя стенка кабины (у пикапа — сплошной металл + небольшое окно с резиной; у остальных — стекло)
    if (bp.isPickup) {
      const cabBackMesh = new THREE.Mesh(
        buildQuadGeometry(
          pRLb.clone().add(new THREE.Vector3(0, -0.01, 0.006)),
          pRRb.clone().add(new THREE.Vector3(0, -0.01, 0.006)),
          pRRt.clone().add(new THREE.Vector3(0, 0.005, 0.006)),
          pRLt.clone().add(new THREE.Vector3(0, 0.005, 0.006)),
        ),
        paintMat,
      );
      cabBackMesh.castShadow = true;
      bodyGroup.add(cabBackMesh);

      const winBL = pRLb.clone().lerp(pRLt, 0.30).lerp(pRRb.clone().lerp(pRRt, 0.30), 0.18);
      const winBR = pRLb.clone().lerp(pRLt, 0.30).lerp(pRRb.clone().lerp(pRRt, 0.30), 0.82);
      const winTL = pRLb.clone().lerp(pRLt, 0.78).lerp(pRRb.clone().lerp(pRRt, 0.78), 0.18);
      const winTR = pRLb.clone().lerp(pRLt, 0.78).lerp(pRRb.clone().lerp(pRRt, 0.78), 0.82);
      const offOut = new THREE.Vector3(0, 0, 0.012);
      bodyGroup.add(
        new THREE.Mesh(
          buildQuadGeometry(
            winBL.clone().add(offOut),
            winBR.clone().add(offOut),
            winTR.clone().add(offOut),
            winTL.clone().add(offOut),
          ),
          glassMat,
        ),
      );
      const rwPts = [winBL, winBR, winTR, winTL].map((p) => p.clone().add(new THREE.Vector3(0, 0, 0.011)));
      bodyGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rwPts, true, 'catmullrom', 0.1), 24, 0.011, 6, true),
          darkTrimMat,
        ),
      );
    } else {
      const rwGeo = buildQuadGeometry(
        pRLb.clone().lerp(pRRb, 0.06).add(new THREE.Vector3(0, 0.010, -0.012)),
        pRRb.clone().lerp(pRLb, 0.06).add(new THREE.Vector3(0, 0.010, -0.012)),
        pRRt.clone().lerp(pRLt, 0.06).add(new THREE.Vector3(0, -0.008, -0.012)),
        pRLt.clone().lerp(pRRt, 0.06).add(new THREE.Vector3(0, -0.008, -0.012)),
      );
      bodyGroup.add(new THREE.Mesh(rwGeo, glassMat));
    }

    // Точное трапециевидное внутреннее ядро салона — НЕ торчит сквозь покатые стёкла!
    const cabCore = new THREE.Mesh(
      buildTaperedCoreGeometry(pFLb, pFRb, pRLb, pRRb, pFLt, pFRt, pRLt, pRRt, 0.038),
      wheelWellMat,
    );
    bodyGroup.add(cabCore);

    // Боковые стёкла + объёмные окрашенные стойки A, B, C + хром-обвязка
    const bBaseT = bp.isPickup ? 0.94 : (bp.doorRearZn - bp.cabFrontBaseZn) / Math.max(0.05, bp.cabRearBaseZn - bp.cabFrontBaseZn);
    const bTopT = bp.isPickup ? 0.92 : bp.isTarga ? 0.94 : Math.min(0.68, bBaseT + 0.04);

    [-1, 1].forEach((side) => {
      const sFLb = side < 0 ? pFLb : pFRb;
      const sRLb = side < 0 ? pRLb : pRRb;
      const sFLt = side < 0 ? pFLt : pFRt;
      const sRLt = side < 0 ? pRLt : pRRt;

      const sideGlass = new THREE.Mesh(
        buildQuadGeometry(
          sFLb.clone().add(new THREE.Vector3(-side * 0.010, 0.010, 0.01)),
          sRLb.clone().add(new THREE.Vector3(-side * 0.010, 0.010, -0.01)),
          sRLt.clone().add(new THREE.Vector3(-side * 0.010, -0.008, -0.01)),
          sFLt.clone().add(new THREE.Vector3(-side * 0.010, -0.008, 0.01)),
        ),
        glassMat,
      );
      bodyGroup.add(sideGlass);

      // Стойка A
      bodyGroup.add(buildBeamBetween(sFLb, sFLt, bp.pillarA, bp.pillarA * 1.4, paintMat));
      // Стойка C (для широкой стойки горизонтальные торцы, чтобы задний угол не торчал над крышей)
      if (bp.pillarC > 0.06) {
        const cHz = bp.pillarC * 0.5;
        const cTopY = sRLt.y - 0.006;
        const cBotY = sRLb.y - 0.004;
        const cShape = new THREE.Shape();
        cShape.moveTo(sRLb.z - cHz, cBotY);
        cShape.lineTo(sRLb.z + cHz, cBotY);
        cShape.lineTo(sRLt.z + cHz, cTopY);
        cShape.lineTo(sRLt.z - cHz, cTopY);
        cShape.closePath();
        const cHx = bp.pillarA * 1.15;
        const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: cHx, bevelEnabled: false });
        cGeo.translate(0, 0, -cHx * 0.5);
        cGeo.rotateY(-Math.PI / 2);
        const pos = cGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          const t = THREE.MathUtils.clamp((y - cBotY) / Math.max(0.05, cTopY - cBotY), 0, 1);
          pos.setX(i, pos.getX(i) + THREE.MathUtils.lerp(sRLb.x, sRLt.x, t));
        }
        pos.needsUpdate = true;
        cGeo.computeVertexNormals();
        const cMesh = new THREE.Mesh(cGeo, paintMat);
        cMesh.castShadow = true;
        cMesh.receiveShadow = true;
        bodyGroup.add(cMesh);
      } else {
        bodyGroup.add(buildBeamBetween(sRLb, sRLt, bp.pillarA * 1.15, bp.pillarC, paintMat));
      }

      // Стойка B (у Sports 800 — толстая блестящая серебристая дуга тарга!)
      if (!bp.isPickup) {
        const b0 = sFLb.clone().lerp(sRLb, bp.isTarga ? 0.56 : Math.max(0.25, Math.min(0.75, bBaseT)));
        const b1 = sFLt.clone().lerp(sRLt, bp.isTarga ? 0.94 : Math.max(0.25, Math.min(0.75, bTopT)));
        bodyGroup.add(buildBeamBetween(b0, b1, bp.isTarga ? 0.036 : 0.026, bp.pillarB, bp.isTarga ? brushedAluMat : paintMat));
      }

      // Хромированная перемычка треугольной форточки
      if (bp.hasVentDivider) {
        const v0 = sFLb.clone().lerp(sRLb, bp.isPickup ? 0.28 : 0.16);
        const v1 = sFLt.clone().lerp(sRLt, bp.isPickup ? 0.16 : 0.04);
        bodyGroup.add(buildBeamBetween(v0, v1, 0.014, 0.012, chromeMat));
      }

      // Культовая вентиляционная решётка (жабры) на широкой стойке C у Datsun 510 и Hakosuka
      if (bp.id === 'datsun510' || bp.id === 'hakosuka') {
        const vPos = sRLb.clone().lerp(sRLt, 0.48);
        vPos.x += side * 0.022;
        const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.115, 0.072), chromeMat);
        ventFrame.position.copy(vPos);
        const ventCore = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.098, 0.056), darkTrimMat);
        ventCore.position.copy(vPos);
        bodyGroup.add(ventFrame, ventCore);
      }

      // Подоконный хром-молдинг и водосточный желобок крыши
      bodyGroup.add(
        buildBeamBetween(
          sFLb.clone().add(new THREE.Vector3(side * 0.008, 0.012, 0)),
          sRLb.clone().add(new THREE.Vector3(side * 0.008, 0.012, 0)),
          0.016,
          0.016,
          chromeMat,
        ),
        buildBeamBetween(
          sFLt.clone().add(new THREE.Vector3(side * 0.012, -0.006, -0.01)),
          sRLt.clone().add(new THREE.Vector3(side * 0.012, -0.006, 0.01)),
          0.016,
          0.014,
          chromeMat,
        ),
      );
    });

    // Хромированный кант лобового и заднего стекла сверху
    bodyGroup.add(
      buildBeamBetween(
        pFLt.clone().add(new THREE.Vector3(0, -0.004, -0.008)),
        pFRt.clone().add(new THREE.Vector3(0, -0.004, -0.008)),
        0.016,
        0.016,
        chromeMat,
      ),
    );
    if (!bp.isPickup) {
      bodyGroup.add(
        buildBeamBetween(
          pRLt.clone().add(new THREE.Vector3(0, -0.004, 0.008)),
          pRRt.clone().add(new THREE.Vector3(0, -0.004, 0.008)),
          0.016,
          0.016,
          chromeMat,
        ),
      );
    }
  }

  // Дворники
  [-1, 1].forEach((side) => {
    const wp = pFLb.clone().lerp(pFRb, side > 0 ? 0.72 : 0.34);
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.011, 0.011), darkTrimMat);
    wiper.position.set(wp.x, wp.y + 0.030, wp.z + 0.018);
    wiper.rotation.z = 0.09;
    bodyGroup.add(wiper);
  });

  // === 3. БОКОВЫЕ МОЛДИНГИ, РУЧКИ, ЗАЗОРЫ ДВЕРЕЙ, КАПОТА И ЛЮЧОК ===
  [-1, 1].forEach((side) => {
    const mZ0 = bp.moldingStartZn * halfL;
    const mZ1 = bp.moldingEndZn * halfL;
    const mY = (sampleDeckY(bp, mZ0) + sampleDeckY(bp, mZ1)) * 0.5 - bp.moldingOffsetBelowBelt;
    // Изгибаем молдинг по контуру крыльев в плане, чтобы концы не висели в воздухе у сужающихся носа/кормы
    const mPts: THREE.Vector3[] = [];
    const mSteps = 14;
    for (let i = 0; i <= mSteps; i++) {
      const z = THREE.MathUtils.lerp(mZ0, mZ1, i / mSteps);
      const x = side * (halfW * Math.min(1, samplePlanWidthRatio(bp, z)) + 0.004);
      mPts.push(new THREE.Vector3(x, mY, z));
    }
    const mold = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mPts), 20, 0.0065, 6, false),
      chromeMat,
    );
    bodyGroup.add(mold);

    const hZ = bp.handleZn * halfL;
    const hY = sampleDeckY(bp, hZ) - bp.moldingOffsetBelowBelt + 0.022;
    const hx = side * (halfW + 0.008);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.016, 0.11), chromeMat);
    handle.position.set(hx, hY, hZ);
    const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 10), chromeMat);
    keyhole.rotation.z = Math.PI / 2;
    keyhole.position.set(hx - side * 0.002, hY - 0.030, hZ + 0.072);
    bodyGroup.add(handle, keyhole);

    [bp.doorFrontZn * halfL, bp.doorRearZn * halfL].forEach((sz) => {
      const yTop = sampleDeckY(bp, sz) - 0.01;
      const yBot = sillY + 0.08;
      const sx = side * (halfW * samplePlanWidthRatio(bp, sz) + 0.002);
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, yTop - yBot, 0.005), seamMat);
      seam.position.set(sx, (yTop + yBot) * 0.5, sz);
      bodyGroup.add(seam);
    });
  });

  const addFlatDeckSeam = (z0: number, z1: number, xHalfRatio: number) => {
    const y0 = sampleDeckY(bp, z0) + bp.bevelSize + 0.004;
    const y1 = sampleDeckY(bp, z1) + bp.bevelSize + 0.004;
    const len = z1 - z0;
    const yMid = (y0 + y1) * 0.5 + (z0 < 0 ? bp.hoodBulgeH * 0.92 : 0);
    const pitch = Math.atan2(y1 - y0, len) * -1;
    const hw = halfW * xHalfRatio;
    [-1, 1].forEach((side) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, len), seamMat);
      s.position.set(side * hw, yMid, (z0 + z1) * 0.5);
      s.rotation.x = pitch;
      bodyGroup.add(s);
    });
    [
      [z0, y0 + (z0 < 0 ? bp.hoodBulgeH * 0.92 : 0)],
      [z1, y1 + (z0 < 0 ? bp.hoodBulgeH * 0.92 : 0)],
    ].forEach(([zz, yy]) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.006, 0.005), seamMat);
      s.position.set(0, yy, zz);
      bodyGroup.add(s);
    });
  };
  addFlatDeckSeam(-halfL * 0.88, bp.cabFrontBaseZn * halfL - 0.05, bp.id === 'datsun_120' ? bp.hoodBulgeW : 0.64);
  if (!bp.isPickup && bp.id !== 'sports800' && bp.cabRearBaseZn < 0.72) {
    addFlatDeckSeam(bp.cabRearBaseZn * halfL + 0.05, halfL * 0.92, 0.60);
  }

  // Лючок бензобака
  const fuelZ = bp.isPickup ? halfL * 0.72 : halfL * 0.68;
  const fuelY = sampleDeckY(bp, fuelZ) - 0.14;
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.014, 14), chromeMat);
  fuelCap.rotation.z = Math.PI / 2;
  fuelCap.position.set(halfW * (bp.isPickup ? 0.96 : samplePlanWidthRatio(bp, fuelZ)) + 0.004, fuelY, fuelZ);
  bodyGroup.add(fuelCap);

  // Зеркала-пули на передних крыльях
  [-1, 1].forEach((side) => {
    const mz = bp.mirrorZn * halfL;
    const mx = side * halfW * samplePlanWidthRatio(bp, mz) * 0.78;
    const my = sampleDeckY(bp, mz) + bp.bevelSize;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.010, 0.066, 8), chromeMat);
    stalk.position.set(mx, my + 0.033, mz);
    stalk.rotation.z = -side * 0.16;
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), chromeMat);
    housing.scale.set(0.92, 0.80, 1.38);
    housing.position.set(mx + side * 0.006, my + 0.070, mz);
    const mGlass = new THREE.Mesh(new THREE.CircleGeometry(0.026, 12), glassMat);
    mGlass.position.set(mx + side * 0.006, my + 0.070, mz + 0.050);
    bodyGroup.add(stalk, housing, mGlass);
  });

  // === 4. ПЕРЕДНЯЯ И ЗАДНЯЯ МАСКА (ВЫРАВНЕНО ПО bevelSize, ФАРЫ НЕ ПЕРЕКРЫТЫ КРАСКОЙ!) ===
  const frontFasciaTop = sampleDeckY(bp, -halfL);
  const frontFasciaY = (bp.frontLowerY + frontFasciaTop) * 0.5 + 0.015;
  const zFront = -halfL - bp.bevelSize;
  const rearFasciaTop = sampleDeckY(bp, halfL);
  const rearFasciaY = (bp.rearLowerY + rearFasciaTop) * 0.5 + 0.015;
  const zRear = halfL + (bp.isPickup ? 0.008 : bp.bevelSize);

  const frontEndHalfW = halfW * bp.noseTaperX;
  const rearEndHalfW = halfW * (bp.isPickup ? 0.96 : bp.tailTaperX);

  const addCleanLamp = (
    x: number,
    y: number,
    r: number,
    lensMat: THREE.Material,
    isFront: boolean,
    withNacelle = false,
  ) => {
    const dir = isFront ? -1 : 1;
    const zBase = isFront ? zFront : zRear;

    if (withNacelle) {
      // Длинная выступающая гондола фары для Sports 800 (заканчивается строго позади стекла и ободка)
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.30, 0.24, 22), paintMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(x, y, zBase - dir * 0.125);
      bodyGroup.add(nacelle);
    }

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.032, 22), darkTrimMat);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(x, y, zBase + dir * 0.004);

    const dish = new THREE.Mesh(new THREE.CircleGeometry(r * 0.94, 24), isFront ? reflectorMat : lensMat);
    if (isFront) dish.rotation.y = Math.PI;
    dish.position.set(x, y, zBase + dir * 0.022);

    const core = new THREE.Mesh(new THREE.CircleGeometry(r * 0.72, 20), lensMat);
    if (isFront) core.rotation.y = Math.PI;
    core.position.set(x, y, zBase + dir * 0.025);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.015, 10, 24), chromeMat);
    bezel.position.set(x, y, zBase + dir * 0.026);

    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.94, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.34),
      lensGlassMat,
    );
    glass.rotation.x = isFront ? -Math.PI / 2 : Math.PI / 2;
    glass.position.set(x, y, zBase + dir * 0.024);

    bodyGroup.add(housing, dish, core, bezel, glass);
  };

  if (bp.grilleStyle === 'vertical_120') {
    // 1955 Datsun 120: высокая вертикальная хромированная решётка с 7 прутьями
    const gW = frontEndHalfW * 0.96;
    const gH = 0.25;
    const gY = frontFasciaY + 0.01;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.036), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(bg);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(gW + 0.036, 0.024, 0.034), chromeMat);
    frameTop.position.set(0, gY + gH * 0.5, zFront - 0.014);
    const frameBot = frameTop.clone();
    frameBot.position.y = gY - gH * 0.5;
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.024, gH + 0.024, 0.034), chromeMat);
    frameL.position.set(-gW * 0.5, gY, zFront - 0.014);
    const frameR = frameL.clone();
    frameR.position.x = gW * 0.5;
    bodyGroup.add(frameTop, frameBot, frameL, frameR);
    for (let i = 0; i < 7; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.016, gH * 0.90, 0.028), chromeMat);
      bar.position.set(((i / 6) - 0.5) * gW * 0.84, gY, zFront - 0.016);
      bodyGroup.add(bar);
    }
    [-frontEndHalfW * 0.78, frontEndHalfW * 0.78].forEach((lx) =>
      addCleanLamp(lx, gY + 0.045, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'slats_3') {
    // 1961 Publica P10: узкая улыбающаяся решётка с 3 тонкими хром-полосками и круглой эмблемой
    const gW = frontEndHalfW * 0.88;
    const gH = 0.13;
    const gY = frontFasciaY - 0.01;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.036), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(bg);
    const surround = new THREE.Mesh(new THREE.BoxGeometry(gW + 0.024, 0.012, 0.022), chromeMat);
    surround.position.set(0, gY + gH * 0.5, zFront - 0.012);
    const surroundB = surround.clone();
    surroundB.position.y = gY - gH * 0.5;
    bodyGroup.add(surround, surroundB);
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.96, 0.011, 0.026), chromeMat);
      slat.position.set(0, gY + ((i / 2) - 0.5) * 0.072, zFront - 0.015);
      bodyGroup.add(slat);
    }
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 14), chromeMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, gY, zFront - 0.022);
    bodyGroup.add(badge);
    [-frontEndHalfW * 0.72, frontEndHalfW * 0.72].forEach((lx) =>
      addCleanLamp(lx, gY + 0.048, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'oval_sports') {
    // 1965 Sports 800: низкий маленький овальный воздухозаборник + фары в обтекаемых гондолах
    const gW = frontEndHalfW * 0.76;
    const gH = 0.095;
    const gY = frontFasciaY - 0.025;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.036), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(bg);
    const bezelTop = new THREE.Mesh(new THREE.BoxGeometry(gW + 0.02, 0.011, 0.024), chromeMat);
    bezelTop.position.set(0, gY + gH * 0.5, zFront - 0.013);
    const bezelBot = bezelTop.clone();
    bezelBot.position.y = gY - gH * 0.5;
    bodyGroup.add(bezelTop, bezelBot);
    const centerBar = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.94, 0.012, 0.026), chromeMat);
    centerBar.position.set(0, gY, zFront - 0.016);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.016, 14), chromeMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, gY, zFront - 0.024);
    bodyGroup.add(centerBar, badge);
    [-frontEndHalfW * 0.72, frontEndHalfW * 0.72].forEach((lx) =>
      addCleanLamp(lx, frontFasciaY + 0.035, bp.headlightRadius, headlightMat, true, true),
    );
  } else if (bp.grilleStyle === 'full_ke10') {
    // 1966 Corolla KE10: широкая чёрная ниша с толстой центральной хром-перекладиной и фарами в квадратных рамках
    const gY = frontFasciaY + 0.018;
    const gFullW = frontEndHalfW * 1.88;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gFullW, 0.21, 0.034), darkTrimMat);
    panel.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(panel);
    const frameT = new THREE.Mesh(new THREE.BoxGeometry(gFullW + 0.02, 0.016, 0.024), chromeMat);
    frameT.position.set(0, gY + 0.105, zFront - 0.014);
    const frameB = frameT.clone();
    frameB.position.y = gY - 0.105;
    bodyGroup.add(frameT, frameB);
    // Главная толстая центральная хром-перекладина KE10 + тонкие сетчатые планки
    const mainBar = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.56, 0.026, 0.026), chromeMat);
    mainBar.position.set(0, gY, zFront - 0.017);
    bodyGroup.add(mainBar);
    [-0.056, 0.056].forEach((dy) => {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.54, 0.010, 0.022), brushedAluMat);
      slat.position.set(0, gY + dy, zFront - 0.014);
      bodyGroup.add(slat);
    });
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 14), chromeMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, gY, zFront - 0.024);
    bodyGroup.add(badge);
    [-frontEndHalfW * 0.72, frontEndHalfW * 0.72].forEach((lx) => {
      const sqFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.022), chromeMat);
      sqFrame.position.set(lx, gY, zFront - 0.008);
      const sqRecess = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.165, 0.026), darkTrimMat);
      sqRecess.position.set(lx, gY, zFront - 0.010);
      bodyGroup.add(sqFrame, sqRecess);
      addCleanLamp(lx, gY, bp.headlightRadius, headlightMat, true);
    });
  } else if (bp.grilleStyle === 'oval_s600') {
    // 1964 Honda S600: аккуратная овально-трапециевидная решётка с горизонтальной перекладиной и эмблемой
    const gW = frontEndHalfW * 1.06;
    const gH = 0.145;
    const gY = frontFasciaY - 0.01;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.036), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    const topB = new THREE.Mesh(new THREE.BoxGeometry(gW + 0.024, 0.015, 0.026), chromeMat);
    topB.position.set(0, gY + gH * 0.5, zFront - 0.013);
    const botB = topB.clone();
    botB.position.y = gY - gH * 0.5;
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.96, 0.018, 0.026), chromeMat);
    midBar.position.set(0, gY, zFront - 0.016);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.018), chromeMat);
    badge.position.set(0, gY, zFront - 0.022);
    bodyGroup.add(bg, topB, botB, midBar, badge);
    [-frontEndHalfW * 0.72, frontEndHalfW * 0.72].forEach((lx) =>
      addCleanLamp(lx, gY + 0.055, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'bars_310') {
    // 1959 Datsun Bluebird 310: 2 хром-полосы и овальный шильдик
    const gW = frontEndHalfW * 1.10;
    const gH = 0.15;
    const gY = frontFasciaY - 0.005;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.036), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(bg);
    [-0.032, 0.032].forEach((dy) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.96, 0.016, 0.026), chromeMat);
      bar.position.set(0, gY + dy, zFront - 0.015);
      bodyGroup.add(bar);
    });
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 14), caliperMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, gY, zFront - 0.022);
    bodyGroup.add(badge);
    [-frontEndHalfW * 0.74, frontEndHalfW * 0.74].forEach((lx) =>
      addCleanLamp(lx, gY + 0.048, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'smile_crown') {
    // 1955 Toyota Crown RS: широкая хромированная «улыбка» 50-х с вертикальными зубьями
    const gW = frontEndHalfW * 1.24;
    const gH = 0.18;
    const gY = frontFasciaY - 0.01;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.038), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    const topB = new THREE.Mesh(new THREE.BoxGeometry(gW + 0.03, 0.020, 0.030), chromeMat);
    topB.position.set(0, gY + gH * 0.5, zFront - 0.014);
    const botB = topB.clone();
    botB.position.y = gY - gH * 0.5;
    const centerBar = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.98, 0.024, 0.030), chromeMat);
    centerBar.position.set(0, gY, zFront - 0.018);
    bodyGroup.add(bg, topB, botB, centerBar);
    for (let i = 0; i < 9; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.012, gH * 0.86, 0.024), chromeMat);
      tooth.position.set(((i / 8) - 0.5) * gW * 0.88, gY, zFront - 0.016);
      bodyGroup.add(tooth);
    }
    [-frontEndHalfW * 0.78, frontEndHalfW * 0.78].forEach((lx) =>
      addCleanLamp(lx, gY + 0.055, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'tiny_360') {
    // 1958 Subaru 360: миниатюрная овальная мордочка с узкой хромированной полосой
    const gW = frontEndHalfW * 0.74;
    const gH = 0.078;
    const gY = frontFasciaY - 0.03;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.030), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(gW * 1.08, 0.014, 0.022), chromeMat);
    bar.position.set(0, gY, zFront - 0.014);
    bodyGroup.add(bg, bar);
    [-frontEndHalfW * 0.70, frontEndHalfW * 0.70].forEach((lx) =>
      addCleanLamp(lx, frontFasciaY + 0.048, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'shark_cosmo') {
    // 1967 Mazda Cosmo Sport: широкий низкий овальный воздухозаборник с хром-перекладиной
    const gW = frontEndHalfW * 1.44;
    const gH = 0.12;
    const gY = frontFasciaY - 0.03;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.036), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.98, 0.018, 0.026), chromeMat);
    bar.position.set(0, gY, zFront - 0.016);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.016, 14), chromeMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, gY, zFront - 0.022);
    bodyGroup.add(bg, bar, badge);
    [-frontEndHalfW * 0.74, frontEndHalfW * 0.74].forEach((lx) =>
      addCleanLamp(lx, frontFasciaY + 0.055, bp.headlightRadius, headlightMat, true, false),
    );
  } else if (bp.grilleStyle === 'teardrop_2000gt') {
    // 1967 Toyota 2000GT: культовая T-образная узкая решётка + круглые фары в прозрачных нишах по бокам
    const gW = frontEndHalfW * 0.86;
    const gH = 0.105;
    const gY = frontFasciaY - 0.025;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.038), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    const frameT = new THREE.Mesh(new THREE.BoxGeometry(gW + 0.024, 0.012, 0.026), chromeMat);
    frameT.position.set(0, gY + gH * 0.5, zFront - 0.014);
    const frameB = frameT.clone();
    frameB.position.y = gY - gH * 0.5;
    bodyGroup.add(bg, frameT, frameB);
    [-frontEndHalfW * 0.62, frontEndHalfW * 0.62].forEach((lx) =>
      addCleanLamp(lx, gY + 0.015, bp.headlightRadius, headlightMat, true, false),
    );
    [-frontEndHalfW * 0.76, frontEndHalfW * 0.76].forEach((sx) => {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.034, 0.022), orangeMat);
      marker.position.set(sx, frontFasciaY + 0.068, zFront - 0.012);
      bodyGroup.add(marker);
    });
  } else if (bp.grilleStyle === 'long_240z') {
    // 1969 Datsun 240Z: широкая прямоугольная решётка с тонкими планками и глубоко посаженными фарами
    const gW = frontEndHalfW * 1.18;
    const gH = 0.16;
    const gY = frontFasciaY - 0.02;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.042), darkTrimMat);
    bg.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(bg);
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(gW * 0.96, 0.010, 0.024), brushedAluMat);
      slat.position.set(0, gY + ((i / 3) - 0.5) * 0.105, zFront - 0.018);
      bodyGroup.add(slat);
    }
    [-frontEndHalfW * 0.76, frontEndHalfW * 0.76].forEach((lx) => {
      const scoop = new THREE.Mesh(new THREE.CylinderGeometry(bp.headlightRadius * 1.24, bp.headlightRadius * 1.28, 0.075, 18), darkTrimMat);
      scoop.rotation.x = Math.PI / 2;
      scoop.position.set(lx, frontFasciaY + 0.052, zFront + 0.006);
      bodyGroup.add(scoop);
      addCleanLamp(lx, frontFasciaY + 0.052, bp.headlightRadius, headlightMat, true);
    });
  } else if (
    bp.grilleStyle === 'civic_sb1' ||
    bp.grilleStyle === 'city_turbo2'
  ) {
    const gY = frontFasciaY + 0.018;
    const gFullW = frontEndHalfW * 1.84;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gFullW, 0.19, 0.036), darkTrimMat);
    panel.position.set(0, gY, zFront + 0.004);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.62, 0.018, 0.024), chromeMat);
    bar.position.set(0, gY, zFront - 0.016);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.040, 0.018), caliperMat);
    badge.position.set(gFullW * 0.14, gY, zFront - 0.024);
    bodyGroup.add(panel, bar, badge);
    [-frontEndHalfW * 0.72, frontEndHalfW * 0.72].forEach((lx) =>
      addCleanLamp(lx, gY, bp.headlightRadius, headlightMat, true),
    );
  } else if (bp.grilleStyle === 'popup_wedge') {
    const gY = frontFasciaY - 0.02;
    const gFullW = frontEndHalfW * 1.72;
    const intake = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.72, 0.085, 0.038), darkTrimMat);
    intake.position.set(0, gY - 0.06, zFront + 0.006);
    bodyGroup.add(intake);
    [-frontEndHalfW * 0.62, frontEndHalfW * 0.62].forEach((lx) => {
      const fog = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.026), headlightMat);
      fog.position.set(lx, gY - 0.055, zFront - 0.006);
      bodyGroup.add(fog);
    });
  } else if (bp.grilleStyle === 'rect_80s') {
    const gY = frontFasciaY + 0.02;
    const gFullW = frontEndHalfW * 1.90;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gFullW, 0.18, 0.036), darkTrimMat);
    panel.position.set(0, gY, zFront + 0.004);
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.44, 0.014, 0.024), chromeMat);
    bar1.position.set(0, gY + 0.03, zFront - 0.016);
    const bar2 = bar1.clone();
    bar2.position.y = gY - 0.03;
    bodyGroup.add(panel, bar1, bar2);
    [-frontEndHalfW * 0.66, frontEndHalfW * 0.66].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.125, 0.026), headlightMat);
      lamp.position.set(lx, gY, zFront - 0.012);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.12, 0.026), orangeMat);
      amb.position.set(lx + Math.sign(lx) * 0.20, gY, zFront - 0.008);
      bodyGroup.add(lamp, amb);
    });
  } else if (bp.grilleStyle === 'tekkamen_dr30') {
    const gY = frontFasciaY + 0.02;
    const gFullW = frontEndHalfW * 1.88;
    const mask = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.48, 0.145, 0.038), paintMat);
    mask.position.set(0, gY, zFront + 0.004);
    const slot1 = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.40, 0.022, 0.026), darkTrimMat);
    slot1.position.set(0, gY + 0.032, zFront - 0.014);
    const slot2 = slot1.clone();
    slot2.position.y = gY - 0.028;
    bodyGroup.add(mask, slot1, slot2);
    [-frontEndHalfW * 0.65, frontEndHalfW * 0.65].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.105, 0.028), headlightMat);
      lamp.position.set(lx, gY + 0.006, zFront - 0.012);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.105, 0.026), orangeMat);
      amb.position.set(lx + Math.sign(lx) * 0.21, gY + 0.006, zFront - 0.008);
      bodyGroup.add(lamp, amb);
    });
  } else if (bp.grilleStyle === 'silvia_s13') {
    const gY = frontFasciaY + 0.01;
    const gFullW = frontEndHalfW * 1.86;
    const center = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.44, 0.10, 0.032), darkTrimMat);
    center.position.set(0, gY, zFront + 0.002);
    bodyGroup.add(center);
    [-frontEndHalfW * 0.62, frontEndHalfW * 0.62].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.088, 0.028), headlightMat);
      lamp.position.set(lx, gY, zFront - 0.012);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.088, 0.026), orangeMat);
      amb.position.set(lx + Math.sign(lx) * 0.20, gY, zFront - 0.008);
      bodyGroup.add(lamp, amb);
    });
  } else if (bp.grilleStyle === 'galant_vr4') {
    const gY = frontFasciaY + 0.02;
    const gFullW = frontEndHalfW * 1.90;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gFullW, 0.165, 0.034), darkTrimMat);
    panel.position.set(0, gY, zFront + 0.004);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.42, 0.024, 0.026), brushedAluMat);
    bar.position.set(0, gY, zFront - 0.014);
    bodyGroup.add(panel, bar);
    [-frontEndHalfW * 0.65, frontEndHalfW * 0.65].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.12, 0.028), headlightMat);
      lamp.position.set(lx, gY, zFront - 0.012);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.115, 0.026), orangeMat);
      amb.position.set(lx + Math.sign(lx) * 0.20, gY, zFront - 0.008);
      bodyGroup.add(lamp, amb);
    });
  } else if (bp.grilleStyle === 'r32_gtr') {
    const gY = frontFasciaY + 0.02;
    const gFullW = frontEndHalfW * 1.88;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.42, 0.105, 0.034), darkTrimMat);
    grille.position.set(0, gY, zFront + 0.002);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.044, 0.024),
      new THREE.MeshStandardMaterial({ color: 0xc92e2e, roughness: 0.35 }),
    );
    badge.position.set(0, gY, zFront - 0.016);
    bodyGroup.add(grille, badge);
    [-frontEndHalfW * 0.62, frontEndHalfW * 0.62].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.102, 0.028), headlightMat);
      lamp.position.set(lx, gY, zFront - 0.012);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.102, 0.026), orangeMat);
      amb.position.set(lx + Math.sign(lx) * 0.21, gY, zFront - 0.008);
      bodyGroup.add(lamp, amb);
    });
  } else if (
    bp.grilleStyle === 'quad_bellett' ||
    bp.grilleStyle === 'quad_s54' ||
    bp.grilleStyle === 'quad_hilux' ||
    bp.grilleStyle === 'mesh_hakosuka' ||
    bp.grilleStyle === 'quad_rx3' ||
    bp.grilleStyle === 'quad_bluebird610' ||
    bp.grilleStyle === 'quad_celica_lb' ||
    bp.grilleStyle === 'mesh_kenmeri'
  ) {
    // Квадро-фарные решётки эпохи 1964–1977 (включая RX-3, Bluebird 610, Celica LB, Kenmeri GT-R)
    const gY = frontFasciaY + 0.018;
    const gFullW = frontEndHalfW * 1.90;
    const gH = bp.grilleStyle === 'mesh_hakosuka' || bp.grilleStyle === 'mesh_kenmeri' ? 0.21 : 0.19;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gFullW, gH, 0.036), darkTrimMat);
    panel.position.set(0, gY, zFront + 0.004);
    const frameT = new THREE.Mesh(new THREE.BoxGeometry(gFullW + 0.02, 0.015, 0.024), chromeMat);
    frameT.position.set(0, gY + gH * 0.5, zFront - 0.014);
    const frameB = frameT.clone();
    frameB.position.y = gY - gH * 0.5;
    bodyGroup.add(panel, frameT, frameB);
    if (bp.grilleStyle === 'mesh_hakosuka' || bp.grilleStyle === 'mesh_kenmeri') {
      [-gFullW * 0.17, gFullW * 0.17].forEach((vx) => {
        const div = new THREE.Mesh(new THREE.BoxGeometry(0.014, gH * 0.92, 0.026), chromeMat);
        div.position.set(vx, gY, zFront - 0.016);
        bodyGroup.add(div);
      });
      const gtrBadge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.042, 0.018), caliperMat);
      gtrBadge.position.set(gFullW * 0.09, gY, zFront - 0.024);
      bodyGroup.add(gtrBadge);
    } else if (bp.grilleStyle === 'quad_s54') {
      for (let i = 0; i < 4; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.40, 0.010, 0.024), chromeMat);
        slat.position.set(0, gY + ((i / 3) - 0.5) * 0.11, zFront - 0.016);
        bodyGroup.add(slat);
      }
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.040, 0.018), caliperMat);
      badge.position.set(0, gY, zFront - 0.024);
      bodyGroup.add(badge);
    } else if (bp.grilleStyle === 'quad_bellett') {
      const mainBar = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.44, 0.024, 0.026), chromeMat);
      mainBar.position.set(0, gY, zFront - 0.017);
      bodyGroup.add(mainBar);
    } else {
      for (let i = 0; i < 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.40, 0.012, 0.024), brushedAluMat);
        slat.position.set(0, gY + ((i / 2) - 0.5) * 0.092, zFront - 0.016);
        bodyGroup.add(slat);
      }
    }
    [-frontEndHalfW * 0.78, -frontEndHalfW * 0.54, frontEndHalfW * 0.54, frontEndHalfW * 0.78].forEach((lx) =>
      addCleanLamp(lx, gY, bp.headlightRadius, headlightMat, true),
    );
  } else {
    // 1968 Datsun 510: культовая плоская чёрная маска с 4 круглыми фарами и вертикальной перемычкой по центру
    const gY = frontFasciaY + 0.022;
    const gFullW = frontEndHalfW * 1.92;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gFullW, 0.20, 0.036), darkTrimMat);
    panel.position.set(0, gY, zFront + 0.004);
    bodyGroup.add(panel);
    const frameT = new THREE.Mesh(new THREE.BoxGeometry(gFullW + 0.02, 0.015, 0.024), chromeMat);
    frameT.position.set(0, gY + 0.10, zFront - 0.014);
    const frameB = frameT.clone();
    frameB.position.y = gY - 0.10;
    bodyGroup.add(frameT, frameB);
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(gFullW * 0.36, 0.012, 0.024), brushedAluMat);
      slat.position.set(0, gY + ((i / 2) - 0.5) * 0.088, zFront - 0.016);
      bodyGroup.add(slat);
    }
    const vDiv = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.18, 0.026), chromeMat);
    vDiv.position.set(0, gY, zFront - 0.016);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.044, 0.018), caliperMat);
    badge.position.set(0, gY, zFront - 0.024);
    bodyGroup.add(vDiv, badge);
    [-frontEndHalfW * 0.78, -frontEndHalfW * 0.54, frontEndHalfW * 0.54, frontEndHalfW * 0.78].forEach((lx) =>
      addCleanLamp(lx, gY, bp.headlightRadius, headlightMat, true),
    );
  }

  // Задние фонари — строго по характеру каждой машины
  if (bp.taillightStyle === 'rect_510' || bp.taillightStyle === 'rect_hakosuka') {
    [-rearEndHalfW * 0.58, rearEndHalfW * 0.58].forEach((tx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.12, 0.030), chromeMat);
      frame.position.set(tx, rearFasciaY + 0.04, zRear + 0.008);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.092, 0.026), brakeLightsMat);
      lens.position.set(tx, rearFasciaY + 0.04, zRear + 0.018);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.082, 0.028), reflectorMat);
      rev.position.set(tx - Math.sign(tx) * 0.095, rearFasciaY + 0.04, zRear + 0.019);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.082, 0.028), orangeMat);
      amb.position.set(tx + Math.sign(tx) * 0.12, rearFasciaY + 0.04, zRear + 0.019);
      bodyGroup.add(frame, lens, rev, amb);
    });
  } else if (bp.taillightStyle === 'rect_240z') {
    [-rearEndHalfW * 0.54, rearEndHalfW * 0.54].forEach((tx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.115, 0.030), chromeMat);
      frame.position.set(tx, rearFasciaY + 0.04, zRear + 0.010);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.088, 0.026), brakeLightsMat);
      lens.position.set(tx, rearFasciaY + 0.04, zRear + 0.018);
      const mid = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.088, 0.028), chromeMat);
      mid.position.set(tx, rearFasciaY + 0.04, zRear + 0.020);
      bodyGroup.add(frame, lens, mid);
    });
  } else if (bp.taillightStyle === 'twin_cosmo') {
    [-rearEndHalfW * 0.72, -rearEndHalfW * 0.50, rearEndHalfW * 0.50, rearEndHalfW * 0.72].forEach((tx) =>
      addCleanLamp(tx, rearFasciaY + 0.03, 0.056, brakeLightsMat, false),
    );
  } else if (bp.taillightStyle === 'quad_kenmeri') {
    // Культовые 4 больших круглых фонаря Kenmeri GT-R
    [-rearEndHalfW * 0.74, -rearEndHalfW * 0.44, rearEndHalfW * 0.44, rearEndHalfW * 0.74].forEach((tx) =>
      addCleanLamp(tx, rearFasciaY + 0.04, 0.080, brakeLightsMat, false),
    );
  } else if (bp.taillightStyle === 'tall_city') {
    [-rearEndHalfW * 0.74, rearEndHalfW * 0.74].forEach((tx) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.21, 0.028), brakeLightsMat);
      lens.position.set(tx, rearFasciaY + 0.04, zRear + 0.016);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.056, 0.030), orangeMat);
      amb.position.set(tx, rearFasciaY + 0.10, zRear + 0.018);
      bodyGroup.add(lens, amb);
    });
  } else if (bp.taillightStyle === 'band_80s' || bp.taillightStyle === 'band_supra' || bp.taillightStyle === 'band_s13') {
    const h = bp.taillightStyle === 'band_supra' ? 0.135 : 0.115;
    if (bp.taillightStyle === 'band_s13') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(rearEndHalfW * 1.72, h, 0.024), brakeLightsMat);
      bar.position.set(0, rearFasciaY + 0.04, zRear + 0.014);
      bodyGroup.add(bar);
    }
    [-rearEndHalfW * 0.58, rearEndHalfW * 0.58].forEach((tx) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.028), brakeLightsMat);
      lens.position.set(tx, rearFasciaY + 0.04, zRear + 0.016);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.12, h * 0.48, 0.030), orangeMat);
      amb.position.set(tx + Math.sign(tx) * 0.14, rearFasciaY + 0.04 + h * 0.24, zRear + 0.018);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.095, h * 0.45, 0.030), reflectorMat);
      rev.position.set(tx - Math.sign(tx) * 0.13, rearFasciaY + 0.04 - h * 0.22, zRear + 0.018);
      bodyGroup.add(lens, amb, rev);
    });
  } else if (bp.taillightStyle === 'triple_celica') {
    // 3 вертикальных секции Celica LB («бананы»)
    [-1, 1].forEach((side) => {
      [0.38, 0.55, 0.72].forEach((fx) => {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.135, 0.028), brakeLightsMat);
        lens.position.set(side * rearEndHalfW * fx, rearFasciaY + 0.04, zRear + 0.018);
        bodyGroup.add(lens);
      });
    });
  } else if (bp.taillightStyle === 'quad_round') {
    [-rearEndHalfW * 0.74, -rearEndHalfW * 0.54, rearEndHalfW * 0.54, rearEndHalfW * 0.74].forEach((tx) =>
      addCleanLamp(tx, rearFasciaY + 0.03, 0.052, brakeLightsMat, false),
    );
  } else if (bp.taillightStyle === 'tall_310') {
    [-rearEndHalfW * 0.78, rearEndHalfW * 0.78].forEach((tx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.22, 0.030), chromeMat);
      frame.position.set(tx, rearFasciaY + 0.05, zRear + 0.008);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.185, 0.026), brakeLightsMat);
      lens.position.set(tx, rearFasciaY + 0.05, zRear + 0.018);
      bodyGroup.add(frame, lens);
    });
  } else if (bp.taillightStyle === 'tiny_360') {
    [-rearEndHalfW * 0.72, rearEndHalfW * 0.72].forEach((tx) =>
      addCleanLamp(tx, rearFasciaY + 0.02, 0.044, brakeLightsMat, false),
    );
  } else if (bp.taillightStyle === 'rect_ke10') {
    [-rearEndHalfW * 0.62, rearEndHalfW * 0.62].forEach((tx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.028), chromeMat);
      frame.position.set(tx, rearFasciaY + 0.03, zRear + 0.008);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.082, 0.024), brakeLightsMat);
      lens.position.set(tx, rearFasciaY + 0.03, zRear + 0.018);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.072, 0.026), reflectorMat);
      rev.position.set(tx - Math.sign(tx) * 0.055, rearFasciaY + 0.03, zRear + 0.019);
      bodyGroup.add(frame, lens, rev);
    });
  } else if (bp.taillightStyle === 'pickup_round') {
    [-rearEndHalfW * 0.72, rearEndHalfW * 0.72].forEach((tx) =>
      addCleanLamp(tx, bp.bumperRearY + 0.13, 0.056, brakeLightsMat, false),
    );
  } else if (bp.taillightStyle === 'round_publica') {
    [-rearEndHalfW * 0.74, rearEndHalfW * 0.74].forEach((tx) =>
      addCleanLamp(tx, rearFasciaY + 0.04, 0.062, brakeLightsMat, false),
    );
  } else {
    [-rearEndHalfW * 0.62, rearEndHalfW * 0.62].forEach((tx) =>
      addCleanLamp(tx, rearFasciaY + 0.025, 0.066, brakeLightsMat, false),
    );
  }

  // Хромированные бамперы под реальную ширину носа/кормы каждой модели!
  const addBumper = (isFront: boolean) => {
    const dir = isFront ? -1 : 1;
    const bY = isFront ? bp.bumperFrontY : bp.bumperRearY;
    const zB = (isFront ? zFront : zRear) + dir * 0.064;
    const endHW = isFront ? frontEndHalfW : rearEndHalfW;
    const bW = endHW * 2.04;
    const barH = bp.isTarga ? 0.052 : 0.070;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bW, barH, 0.052), chromeMat);
    bar.position.set(0, bY, zB);
    bar.castShadow = true;
    bodyGroup.add(bar);

    [-1, 1].forEach((side) => {
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, barH, 0.18), chromeMat);
      wrap.position.set(side * (bW * 0.5 - 0.016), bY, zB - dir * 0.076);
      bodyGroup.add(wrap);

      const gx = side * endHW * 0.36;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.106, 0.052), chromeMat);
      guard.position.set(gx, bY + 0.008, zB + dir * 0.020);
      const rub = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.078, 0.018), rubberMat);
      rub.position.set(gx, bY + 0.008, zB + dir * 0.048);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.088), darkTrimMat);
      bracket.position.set(gx, bY, zB - dir * 0.040);
      bodyGroup.add(guard, rub, bracket);
    });
  };
  addBumper(true);
  addBumper(false);

  // Оранжевые поворотники строго ПОД передним бампером
  [-frontEndHalfW * 0.58, frontEndHalfW * 0.58].forEach((tx) => {
    const ty = bp.bumperFrontY - 0.068;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.030, 0.024), chromeMat);
    trim.position.set(tx, ty, zFront - 0.008);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.020, 0.022), orangeMat);
    lens.position.set(tx, ty, zFront - 0.018);
    bodyGroup.add(trim, lens);
  });

  // Номерные знаки (передний — ЧИСТО ПОД бампером с видимым зазором!)
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 128;
  const pctx = plateCanvas.getContext('2d')!;
  pctx.fillStyle = '#f2ede0';
  pctx.fillRect(0, 0, 256, 128);
  pctx.strokeStyle = '#255a3c';
  pctx.lineWidth = 8;
  pctx.strokeRect(8, 8, 240, 112);
  pctx.fillStyle = '#1e5034';
  pctx.font = 'bold 34px sans-serif';
  pctx.textAlign = 'center';
  pctx.fillText('品川 55', 128, 44);
  pctx.font = 'bold 54px monospace';
  pctx.fillText(String(car.year).slice(0, 2) + '-' + String(car.year).slice(2), 128, 96);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  plateTex.anisotropy = 8;
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42 });

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.016), plateMat);
  rearPlate.position.set(0, bp.isPickup ? bp.bumperRearY + 0.16 : rearFasciaY + 0.01, zRear + 0.020);
  bodyGroup.add(rearPlate);

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.014), plateMat);
  frontPlate.position.set(0, bp.bumperFrontY - 0.112, zFront - 0.092);
  const fpBracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.046, 0.036), darkTrimMat);
  fpBracket.position.set(0, bp.bumperFrontY - 0.048, zFront - 0.070);
  bodyGroup.add(frontPlate, fpBracket);

  // Мягкие лучи фар
  const headlightSpotL = new THREE.SpotLight(0xfff1cf, 0, 68, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotL.position.set(-frontEndHalfW * 0.62, frontFasciaY + 0.04, zFront - 0.05);
  headlightSpotL.target.position.set(-frontEndHalfW * 0.45, -0.8, zFront - 28);
  const headlightSpotR = new THREE.SpotLight(0xfff1cf, 0, 68, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotR.position.set(frontEndHalfW * 0.62, frontFasciaY + 0.04, zFront - 0.05);
  headlightSpotR.target.position.set(frontEndHalfW * 0.45, -0.8, zFront - 28);
  bodyGroup.add(headlightSpotL, headlightSpotL.target, headlightSpotR, headlightSpotR.target);

  // Неон днища (отключён для классики 50–60-х)
  const neonLight = new THREE.PointLight(visual.neonColor, 0, 6.5, 1.8);
  neonLight.position.set(0, 0.12, 0);
  const neonBarMat = new THREE.MeshBasicMaterial({ color: visual.neonColor });
  const neonBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.70, 0.04, L * 0.56), neonBarMat);
  neonBar.position.set(0, sillY - 0.04, 0);
  neonBar.visible = false;
  bodyGroup.add(neonLight, neonBar);

  // === 5. ИСТОРИЧЕСКИЕ ОБВЕСЫ 1955–1968 ===
  const streetLip = new THREE.Group();
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(frontEndHalfW * 1.86, 0.064, 0.16), darkTrimMat);
  frontLip.position.set(0, bp.frontLowerY + 0.025, zFront - 0.01);
  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.058, L * 0.44), darkTrimMat);
  skirtL.position.set(-halfW - 0.005, sillY + 0.02, 0);
  const skirtR = skirtL.clone();
  skirtR.position.x = halfW + 0.005;
  streetLip.add(frontLip, skirtL, skirtR);
  bodyGroup.add(streetLip);

  const gtWing = new THREE.Group();
  if (!bp.isPickup) {
    const duckY = sampleDeckY(bp, halfL * 0.96) + bp.bevelSize + 0.04;
    const duckLip = new THREE.Mesh(new THREE.BoxGeometry(rearEndHalfW * 1.80, 0.095, 0.10), paintMat);
    duckLip.position.set(0, duckY, halfL - 0.06);
    duckLip.rotation.x = -0.35;
    duckLip.castShadow = true;
    gtWing.add(duckLip);
  }
  bodyGroup.add(gtWing);

  const wideRally = new THREE.Group();
  const flareGeo = new THREE.TorusGeometry(archR * 1.03, 0.056, 10, 24, Math.PI);
  [
    [-1, -halfWB],
    [1, -halfWB],
    [-1, halfWB],
    [1, halfWB],
  ].forEach(([side, fz]) => {
    const fl = new THREE.Mesh(flareGeo, darkTrimMat);
    const fx = bp.isPickup && fz > 0 ? halfW * 0.96 + 0.015 : halfW + 0.015;
    fl.position.set(side * fx, archCenterY, fz);
    fl.rotation.y = Math.PI / 2;
    wideRally.add(fl);
  });
  bodyGroup.add(wideRally);

  // === 6. КОЛЁСА, ТОРМОЗНЫЕ ДИСКИ И СКРЫТАЯ ВНУТРИ НИШ ПОДВЕСКА ===
  const wheelPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];
  const strutMeshes: THREE.Group[] = [];
  const armMeshes: THREE.Group[] = [];
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfWB],
    [halfTrack, -halfWB],
    [-halfTrack, halfWB],
    [halfTrack, halfWB],
  ];

  const tireGeo = createTireGeometry(rW, car.wheelWidthM);
  const helixGeo = createHelixSpringGeometry(0.048, 0.22, 5);
  let currentRimStyle = visual.rimStyle;

  const rebuildWheelMeshes = (style: VisualCustomization['rimStyle']) => {
    wheelSpins.forEach((spin, i) => {
      while (spin.children.length > 0) spin.remove(spin.children[0]);
      const tire = new THREE.Mesh(tireGeo, rubberMat);
      tire.castShadow = true;
      tire.receiveShadow = true;
      spin.add(tire);

      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(rW * 0.56, rW * 0.56, 0.030, 28),
        discMat,
      );
      disc.rotation.z = Math.PI / 2;
      spin.add(disc);

      const rim = buildRimGroup(style, rW, car.wheelWidthM, rimMat, darkTrimMat, chromeMat);
      if (i % 2 === 0) rim.rotation.y = Math.PI;
      spin.add(rim);
    });
  };

  wheelCoords.forEach(([wx, wz], i) => {
    const isLeft = i % 2 === 0;
    const pivot = new THREE.Group();
    pivot.position.set(wx, rW, wz);
    const spin = new THREE.Group();
    pivot.add(spin);

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.13, 0.088), caliperMat);
    caliper.position.set(isLeft ? -0.014 : 0.014, 0.02, rW * 0.36);
    pivot.add(caliper);

    // Стойка с пружиной утоплена внутрь арки и НИКОГДА не пробивает пол пикапа
    const strut = new THREE.Group();
    const shockTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 10), shockMat);
    const coil = new THREE.Mesh(helixGeo, springMat);
    strut.add(shockTube, coil);
    strut.position.set(wx * 0.68, rW + 0.10, wz);
    bodyGroup.add(strut);
    strutMeshes.push(strut);

    const arm = new THREE.Group();
    const armBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.28, 8), darkTrimMat);
    armBar.rotation.z = Math.PI / 2;
    arm.add(armBar);
    arm.position.set(wx * 0.56, rW - 0.03, wz);
    bodyGroup.add(arm);
    armMeshes.push(arm);

    root.add(pivot);
    wheelPivots.push(pivot);
    wheelSpins.push(spin);
  });
  rebuildWheelMeshes(visual.rimStyle);

  let triangleCount = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const g = (obj as THREE.Mesh).geometry;
      if (g?.index) triangleCount += g.index.count / 3;
      else if (g?.attributes?.position) triangleCount += g.attributes.position.count / 3;
    }
  });
  triangleCount = Math.round(triangleCount);

  const applyVisual = (
    vis: VisualCustomization,
    rideHeight: number,
    frontCamber: number,
    rearCamber: number,
  ) => {
    buildCarPaintTexture(vis, paintCanvas, carAspect);
    paintTexture.needsUpdate = true;

    if (vis.paintFinish === 'matte') {
      paintMat.roughness = 0.68;
      paintMat.metalness = 0.10;
      paintMat.clearcoat = 0.08;
    } else if (vis.paintFinish === 'metallic') {
      paintMat.roughness = 0.22;
      paintMat.metalness = 0.72;
      paintMat.clearcoat = 1.0;
    } else if (vis.paintFinish === 'pearl') {
      paintMat.roughness = 0.16;
      paintMat.metalness = 0.48;
      paintMat.clearcoat = 1.0;
    } else if (vis.paintFinish === 'chrome') {
      paintMat.roughness = 0.06;
      paintMat.metalness = 1.0;
      paintMat.clearcoat = 1.0;
    } else {
      paintMat.roughness = 0.24;
      paintMat.metalness = 0.06;
      paintMat.clearcoat = 0.82;
      paintMat.clearcoatRoughness = 0.08;
    }

    rimMat.color.set(vis.rimColor);
    glassMat.opacity = 1.0;
    glassMat.transparent = false;
    headlightMat.color.set(vis.headlightColor);
    headlightMat.emissive.set(vis.headlightColor);
    headlightSpotL.color.set(vis.headlightColor);
    headlightSpotR.color.set(vis.headlightColor);

    const allowNeon = car.hudTheme !== 'retro_60s' && vis.neonEnabled;
    neonBar.visible = allowNeon;
    neonBarMat.color.set(vis.neonColor);
    neonLight.color.set(vis.neonColor);
    neonLight.intensity = allowNeon ? 4.2 : 0;

    streetLip.visible = vis.aeroKit === 'street_lip' || vis.aeroKit === 'gt_wing' || vis.aeroKit === 'wide_rally';
    gtWing.visible = vis.aeroKit === 'gt_wing' || vis.aeroKit === 'wide_rally';
    wideRally.visible = vis.aeroKit === 'wide_rally';

    if (vis.rimStyle !== currentRimStyle) {
      currentRimStyle = vis.rimStyle;
      rebuildWheelMeshes(vis.rimStyle);
    }

    bodyGroup.position.y = rideHeight * 0.55;

    wheelPivots.forEach((p, idx) => {
      const isLeft = idx % 2 === 0;
      const isFront = idx < 2;
      const baseX = isLeft ? -halfTrack : halfTrack;
      p.position.x = baseX + (isLeft ? -vis.wheelOffset : vis.wheelOffset);
      p.scale.setScalar(vis.rimSize);
      const cambRad = THREE.MathUtils.degToRad(isFront ? frontCamber : rearCamber);
      p.rotation.z = isLeft ? -cambRad : cambRad;
    });
  };

  const updateSuspensionVisuals = (
    wheelOffsetsY: number[],
    steerRad: number,
    wheelRots: number[],
  ) => {
    for (let i = 0; i < 4; i++) {
      const isLeft = i % 2 === 0;
      const offY = wheelOffsetsY[i] ?? 0;
      wheelPivots[i].position.y = rW + offY;
      wheelPivots[i].rotation.y = i < 2 ? -steerRad : 0;
      wheelSpins[i].rotation.x = wheelRots[i] ?? 0;

      const strutScale = Math.max(0.62, Math.min(1.38, 1 - offY * 1.8));
      strutMeshes[i].scale.y = strutScale;
      strutMeshes[i].position.y = rW + 0.10 + offY * 0.5;

      armMeshes[i].position.y = rW - 0.03 + offY * 0.5;
      armMeshes[i].rotation.z = (isLeft ? -1 : 1) * offY * 2.0;
    }
  };

  const setEnvMap = (env: THREE.Texture | null) => {
    paintMat.envMap = env;
    chromeMat.envMap = env;
    brushedAluMat.envMap = env;
    glassMat.envMap = env;
    rimMat.envMap = env;
    reflectorMat.envMap = env;
    paintMat.needsUpdate = true;
  };

  const setVisualDamage = (amount: number) => {
    paintMat.clearcoatRoughness = 0.06 + Math.min(1, amount) * 0.52;
  };

  applyVisual(visual, 0, -0.5, 0);

  const dispose = () => {
    paintTexture.dispose();
    plateTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
  };

  // === АНИМИРОВАННЫЕ «СЛЕПЫЕ» ФАРЫ (POP-UP HEADLIGHTS) ===
  const popupCars = new Set<CarBaseSpecs['bodyStyle']>([
    'toyota_2000gt',
    'rx7_fb',
    'supra_a60',
    'ae86_trueno',
    'rx7_fc',
  ]);
  const popupPivots: THREE.Group[] = [];
  if (popupCars.has(car.bodyStyle)) {
    const podZ = -halfL * 0.78;
    const podY = sampleDeckY(bp, podZ) + 0.01;
    const podW = Math.min(0.30, frontEndHalfW * 0.36);
    const podD = 0.20;
    const podH = 0.125;
    [-frontEndHalfW * 0.62, frontEndHalfW * 0.62].forEach((lx) => {
      const pivot = new THREE.Group();
      pivot.position.set(lx, podY, podZ);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(podW, podH, podD), darkTrimMat);
      housing.position.set(0, -podH * 0.44, -podD * 0.5);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(podW + 0.012, 0.020, podD + 0.012), paintMat);
      lid.position.set(0, 0.006, -podD * 0.5);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(podW - 0.04, podH - 0.036, 0.022), headlightMat);
      lens.position.set(0, -podH * 0.44, -podD - 0.004);
      pivot.add(housing, lid, lens);
      bodyGroup.add(pivot);
      popupPivots.push(pivot);
    });
  }

  // === ДВОРНИКИ НА ЛОБОВОМ СТЕКЛЕ (АВТОМАТИЧЕСКИ ДЛЯ ВСЕХ 32 МАШИН) ===
  const wiperPivots: THREE.Group[] = [];
  {
    const wBaseZ = bp.cabFrontBaseZn * halfL;
    const wTopZ = bp.cabFrontTopZn * halfL;
    const wBaseY = bp.cabBaseY;
    const wTopY = bp.cabRoofY;
    const rakeAngle = Math.atan2(wTopZ - wBaseZ, Math.max(0.18, wTopY - wBaseY));
    const wHalfW = halfW * bp.cabinBaseWidthRatio;
    const bladeLen = Math.min(0.46, wHalfW * 0.66);
    [-wHalfW * 0.46, wHalfW * 0.14].forEach((wx) => {
      const holder = new THREE.Group();
      holder.position.set(wx, wBaseY + 0.022, wBaseZ - 0.028);
      holder.rotation.x = -rakeAngle;
      const sweepPivot = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(bladeLen, 0.014, 0.014), darkTrimMat);
      arm.position.set(bladeLen * 0.5, 0.01, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeLen * 0.72, 0.018, 0.012), darkTrimMat);
      blade.position.set(bladeLen * 0.62, 0.012, -0.008);
      sweepPivot.add(arm, blade);
      holder.add(sweepPivot);
      bodyGroup.add(holder);
      wiperPivots.push(sweepPivot);
    });
  }

  let popupAngle = 0;
  let wiperPhase = 0;
  let wiperAmp = 0;

  const updateFeatures = (dt: number, headlightsOn: boolean, isRaining: boolean, speedKmh: number) => {
    const targetPopup = headlightsOn ? 0.78 : 0;
    popupAngle += (targetPopup - popupAngle) * Math.min(1, dt * 5.2);
    for (const p of popupPivots) {
      p.rotation.x = popupAngle;
    }
    const targetAmp = isRaining ? (speedKmh > 60 ? 0.85 : 0.72) : 0;
    wiperAmp += (targetAmp - wiperAmp) * Math.min(1, dt * 4.0);
    if (wiperAmp > 0.01 || Math.abs(Math.sin(wiperPhase)) > 0.01) {
      const wipeSpeed = isRaining ? (speedKmh > 60 ? 5.6 : 4.0) : 3.2;
      wiperPhase += dt * wipeSpeed;
      const sweep = (0.5 - 0.5 * Math.cos(wiperPhase)) * 1.15 * wiperAmp;
      for (const wp of wiperPivots) {
        wp.rotation.z = sweep;
      }
    }
  };

  return {
    root,
    bodyGroup,
    wheelPivots,
    wheelSpins,
    strutMeshes,
    armMeshes,
    brakeLightsMat,
    headlightMat,
    headlightSpotL,
    headlightSpotR,
    neonLight,
    neonBarMat,
    paintMat,
    glassMat,
    paintCanvas,
    paintTexture,
    kitGroups: { street_lip: streetLip, gt_wing: gtWing, wide_rally: wideRally },
    triangleCount,
    applyVisual,
    updateSuspensionVisuals,
    updateFeatures,
    setEnvMap,
    setVisualDamage,
    dispose,
  };
}
