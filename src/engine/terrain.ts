import { TEST_SURFACE_LANES, WORLD_HALF_SIZE } from '../data/worldLocations';
import { SurfaceId } from '../types/game';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Высота рельефа (единая для визуального меша и физики колёс) */
export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  // Северо-западный горный холм / серпантин (Touge Hill)
  const hx = x + 360;
  const hz = z + 310;
  const hillDist = Math.hypot(hx, hz);
  if (hillDist < 250) {
    const t = 1 - smoothstep(45, 250, hillDist);
    h += t * 24;
    // Мягкое плато на вершине под секретные ворота
    if (hillDist < 65) {
      h = Math.max(h, 23.2 + (1 - hillDist / 65) * 1.4);
    }
  }

  // Плавная тестовая волна/бугры для проверки подвески рядом с полигоном
  if (x > -175 && x < -105 && z > -185 && z < -115) {
    const fadeX = Math.sin(smoothstep(-175, -155, x) * Math.PI * 0.5) * Math.sin(smoothstep(-105, -125, x) * Math.PI * 0.5);
    const fadeZ = Math.sin(smoothstep(-185, -165, z) * Math.PI * 0.5) * Math.sin(smoothstep(-115, -135, z) * Math.PI * 0.5);
    h += Math.sin((z + 150) * 0.38) * 0.42 * fadeX * fadeZ;
  }

  // Трамплин в тест-парке (плавный заезд с юга + спуск)
  if (x > -150 && x < -130 && z > -104 && z < -62) {
    const sideFade = smoothstep(-150, -147, x) * (1 - smoothstep(-133, -130, x));
    if (z >= -82 && z <= -62) {
      const rampT = ( -62 - z ) / 20; // 0 на юге (-62), 1 на пике (-82)
      h += Math.pow(rampT, 1.35) * 2.4 * sideFade;
    } else {
      const backT = (z - -104) / 22;
      h += Math.pow(backT, 1.2) * 2.4 * sideFade;
    }
  }

  // Небольшая подъездная эстакада / пологий гребень на юге
  const ridgeDist = Math.hypot(x - 0, z - 440);
  if (ridgeDist < 190) {
    h += (1 - smoothstep(20, 190, ridgeDist)) * 6.5;
  }

  // Окружающие горы за пределами игровой границы (чтобы не было обрыва в пустоту)
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > WORLD_HALF_SIZE - 15) {
    const t = smoothstep(WORLD_HALF_SIZE - 15, WORLD_HALF_SIZE + 220, edgeDist);
    const wave =
      Math.sin(x * 0.014) * Math.cos(z * 0.017) * 0.4 +
      Math.sin((x + z) * 0.008) * 0.35 +
      0.75;
    h += t * t * 68 * wave;
  }

  return h;
}

/** Определение типа покрытия по координате (учитывает дождь для асфальта) */
export function surfaceAt(x: number, z: number, isRaining = false): SurfaceId {
  // 1. 9 тестовых полос рядом со спавном
  for (const lane of TEST_SURFACE_LANES) {
    if (
      Math.abs(x - lane.x) <= lane.width * 0.5 &&
      z >= lane.zStart &&
      z <= lane.zEnd
    ) {
      if (lane.surface === 'asphalt_dry' && isRaining) return 'asphalt_wet';
      return lane.surface;
    }
  }

  // 2. Площадь перед тест-полигоном, гаражом №1 и автосалоном
  if (z >= 10 && z <= 145 && x >= -125 && x <= 130) {
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }

  // 3. Круг Skidpad (асфальт + влажное внешнее кольцо)
  const skidDist = Math.hypot(x, z + 330);
  if (skidDist < 72) {
    if (skidDist > 56) return 'asphalt_wet';
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }

  // 4. Прямая разгона 600 м
  if (Math.abs(x + 240) <= 12 && z >= -320 && z <= 260) {
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }

  // 5. Дрифт-парк / Промзона
  if (x >= 195 && x <= 385 && z >= -260 && z <= -70) {
    if (Math.hypot(x - 280, z + 160) < 22) return 'concrete';
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }

  // 6. Городской квартал (брусчатка в центре + асфальтовые проспекты)
  if (x >= 185 && x <= 420 && z >= 120 && z <= 340) {
    const inPlaza = x >= 265 && x <= 315 && z >= 200 && z <= 245;
    if (inPlaza) return 'cobble';
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }

  // 7. Кольцевое шоссе вокруг центральной зоны
  const rx = Math.abs(x);
  const rz = Math.abs(z);
  const onLoopX = rx >= 270 && rx <= 296 && rz <= 340;
  const onLoopZ = rz >= 312 && rz <= 340 && rx <= 296;
  const onConnectorZ = Math.abs(z - 45) <= 11 && x >= -240 && x <= 296;
  if (onLoopX || onLoopZ || onConnectorZ) {
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }

  // 8. Серпантин на холме (укатанный грунт/гравий по краю + асфальтовая петля)
  const hillDist = Math.hypot(x + 360, z + 310);
  if (hillDist >= 100 && hillDist <= 135) {
    return isRaining ? 'asphalt_wet' : 'asphalt_dry';
  }
  if (hillDist >= 75 && hillDist < 100) {
    return 'gravel';
  }
  if (hillDist < 75) {
    return 'dirt';
  }

  // 9. Песчаный пляжный участок на юго-востоке
  if (x >= 380 && z >= 340) {
    return 'sand';
  }

  // 10. Гравийная обочина и тестовые волны
  if (x > -185 && x < -95 && z > -200 && z < -55) {
    return 'concrete';
  }

  return 'grass';
}

export function groundNormalAt(x: number, z: number, eps = 0.6): [number, number, number] {
  const hL = groundHeightAt(x - eps, z);
  const hR = groundHeightAt(x + eps, z);
  const hD = groundHeightAt(x, z - eps);
  const hU = groundHeightAt(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}
