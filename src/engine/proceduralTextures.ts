import * as THREE from 'three';
import { SURFACES } from '../data/surfaces';
import { SurfaceId, TextureFilterMode, VinylLayer, VisualCustomization } from '../types/game';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Детерминированный 2D-хэш на тороидальной сетке (без швов при тайлинге) */
function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Тайлируемый value-шум с гладкой квинтик-интерполяцией */
function valueNoisePeriodic(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

  const a = hash2Periodic(ix, iy, period, seed);
  const b = hash2Periodic(ix + 1, iy, period, seed);
  const c = hash2Periodic(ix, iy + 1, period, seed);
  const d = hash2Periodic(ix + 1, iy + 1, period, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Многооктавный тайлируемый fBm-шум (диапазон 0..1) */
function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoisePeriodic(u, v, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

export function applyTextureFilter(
  tex: THREE.Texture,
  mode: TextureFilterMode,
  maxAniso: number,
  isRoadLike = false,
): void {
  if (mode === 'pixel_sharp') {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = isRoadLike ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
    tex.generateMipmaps = isRoadLike;
    tex.anisotropy = isRoadLike ? Math.min(8, maxAniso) : 1;
  } else if (mode === 'pixel_mip') {
    tex.magFilter = isRoadLike ? THREE.LinearFilter : THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(8, maxAniso);
  } else {
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = maxAniso;
  }
  tex.needsUpdate = true;
}

export interface TextureBundle {
  surfaces: Record<SurfaceId, THREE.CanvasTexture>;
  surfaceRoughness: Record<SurfaceId, THREE.CanvasTexture>;
  surfaceBump: Record<SurfaceId, THREE.CanvasTexture>;
  surfaceNormals: Record<SurfaceId, THREE.CanvasTexture>;
  buildingCity: THREE.CanvasTexture;
  buildingCityNormal: THREE.CanvasTexture;
  buildingIndustrial: THREE.CanvasTexture;
  buildingIndustrialNormal: THREE.CanvasTexture;
  garageDoor: THREE.CanvasTexture;
  garageDoorNormal: THREE.CanvasTexture;
  containerColors: THREE.CanvasTexture[];
  containerNormal: THREE.CanvasTexture;
  borderStripes: THREE.CanvasTexture;
  curbTexture: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  tireTreadNormal: THREE.CanvasTexture;
  brakeDiscTex: THREE.CanvasTexture;
  brakeDiscNormal: THREE.CanvasTexture;
  metallicFlakeBump: THREE.CanvasTexture;
  all: THREE.Texture[];
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/** Преобразование карты высот (greyscale canvas) в tangent-space карту нормалей фильтром Собеля */
function heightToNormalCanvas(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d')!;
  const srcData = sctx.getImageData(0, 0, w, h).data;
  const [out, octx] = makeCanvas(w, h);
  const outImg = octx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      // Тороидальный оператор Собеля
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(outImg, 0, 0);
  return out;
}

/** Отрисовка бесшовной пары albedo + height + roughness для каждого типа покрытия (512×512) */
function buildSurfaceCanvases(id: SurfaceId): {
  albedo: HTMLCanvasElement;
  height: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
} {
  const size = 512;
  const [albedo, actx] = makeCanvas(size, size);
  const [height, hctx] = makeCanvas(size, size);
  const [roughness, rctx] = makeCanvas(size, size);
  const seed = id.split('').reduce((s, ch) => s * 31 + ch.charCodeAt(0), 53);
  const rand = mulberry32(seed);

  const aImg = actx.createImageData(size, size);
  const hImg = hctx.createImageData(size, size);
  const rImg = rctx.createImageData(size, size);
  const ad = aImg.data;
  const hd = hImg.data;
  const rd = rImg.data;

  const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  if (id === 'asphalt_dry' || id === 'asphalt_wet') {
    const isWet = id === 'asphalt_wet';
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;

        const macro = periodicFbm(u, v, 4, 3, seed);
        const micro = periodicFbm(u, v, 24, 2, seed + 17);
        const grain = hash2Periodic(x, y, size, seed + 91);
        const speck = grain > 0.94 ? 26 : grain < 0.05 ? -20 : (grain - 0.5) * 18;

        // Реалистичные продольные колеи наката и масляный след по центру полосы
        const trackL = Math.exp(-Math.pow((u - 0.27) / 0.09, 2));
        const trackR = Math.exp(-Math.pow((u - 0.73) / 0.09, 2));
        const tracks = Math.max(trackL, trackR);

        // Лужи на мокром асфальте (плавные fBm-маски, без резких кругов)
        const puddleNoise = periodicFbm(u, v, 3, 4, seed + 303);
        const puddle = isWet ? Math.max(0, Math.min(1, (puddleNoise - 0.54) * 5.2)) : 0;

        const base = isWet ? 40 : 60;
        const lum = base + (macro - 0.5) * 20 + (micro - 0.5) * 14 + speck - tracks * 9 - puddle * 14;
        ad[idx] = clampByte(lum + (isWet ? -1 : 1));
        ad[idx + 1] = clampByte(lum + (isWet ? 2 : 1));
        ad[idx + 2] = clampByte(lum + (isWet ? 7 : 3));
        ad[idx + 3] = 255;

        const hVal = 128 + (micro - 0.5) * (isWet ? 46 : 75) + speck * (isWet ? 0.9 : 1.4);
        const hv = clampByte(puddle > 0.2 ? 128 + (hVal - 128) * (1 - puddle * 0.92) : hVal);
        hd[idx] = hd[idx + 1] = hd[idx + 2] = hv;
        hd[idx + 3] = 255;

        // Реальная шероховатость (материал использует roughness = 1.0, без двойного умножения):
        // сухой асфальт ~0.82–0.92, влажный ~0.52–0.68, лужи ~0.24–0.32 (глянец воды, не хром)
        const rBase = isWet ? 156 : 218;
        const rv = clampByte(rBase + (macro - 0.5) * 26 - tracks * 14 - puddle * 92);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(isWet ? 62 : 165, rv);
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    // Волосяные трещины, залитые гудроном
    for (let c = 0; c < 6; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      actx.strokeStyle = isWet ? 'rgba(12,15,20,0.52)' : 'rgba(22,24,28,0.42)';
      actx.lineWidth = 1.4;
      hctx.strokeStyle = 'rgba(28,28,28,0.75)';
      hctx.lineWidth = 1.8;
      actx.beginPath();
      hctx.beginPath();
      actx.moveTo(cx, cy);
      hctx.moveTo(cx, cy);
      for (let s = 0; s < 14; s++) {
        cx += (rand() - 0.5) * 34;
        cy += (rand() - 0.5) * 34;
        actx.lineTo(cx, cy);
        hctx.lineTo(cx, cy);
      }
      actx.stroke();
      hctx.stroke();
    }
  } else if (id === 'concrete') {
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const macro = periodicFbm(u, v, 5, 4, seed);
        const fine = periodicFbm(u, v, 24, 2, seed + 41);
        const grain = (hash2Periodic(x, y, size, seed + 9) - 0.5) * 14;

        // Швы бетонных плит 2x2 с фаской и лёгким загрязнением
        const seamX = Math.min(x, size - x, Math.abs(x - size / 2));
        const seamY = Math.min(y, size - y, Math.abs(y - size / 2));
        const seamDist = Math.min(seamX, seamY);
        const inSeam = seamDist < 3 ? 1 - seamDist / 3 : 0;

        // Лёгкая разница оттенков соседних плит
        const plateIdx = (x >= size / 2 ? 1 : 0) + (y >= size / 2 ? 2 : 0);
        const plateShift = [0, 5, -4, 3][plateIdx];

        const base = 148 + plateShift + (macro - 0.5) * 30 + (fine - 0.5) * 14 + grain - inSeam * 66;
        ad[idx] = clampByte(base + 2);
        ad[idx + 1] = clampByte(base + 1);
        ad[idx + 2] = clampByte(base - 4);
        ad[idx + 3] = 255;

        const hv = clampByte(150 + (fine - 0.5) * 52 + grain * 1.1 - inSeam * 125);
        hd[idx] = hd[idx + 1] = hd[idx + 2] = hv;
        hd[idx + 3] = 255;

        const rv = clampByte(208 + (macro - 0.5) * 34 + inSeam * 36);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);
  } else if (id === 'gravel') {
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const n = periodicFbm(u, v, 8, 3, seed);
        const base = 98 + (n - 0.5) * 34;
        ad[idx] = clampByte(base + 6);
        ad[idx + 1] = clampByte(base + 2);
        ad[idx + 2] = clampByte(base - 6);
        ad[idx + 3] = 255;
        hd[idx] = hd[idx + 1] = hd[idx + 2] = clampByte(72 + n * 48);
        hd[idx + 3] = 255;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = 236;
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    // Тайлируемый слой угловатого щебня (с оборачиванием через границы холста)
    for (let i = 0; i < 4200; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rx = 2.4 + rand() * 5.2;
      const ry = rx * (0.55 + rand() * 0.45);
      const ang = rand() * Math.PI;
      const shade = Math.round(86 + rand() * 78);
      const warm = Math.round((rand() - 0.5) * 18);
      const hShade = Math.round(135 + rand() * 115);

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const cx = px + ox;
          const cy = py + oy;
          if (cx < -10 || cx > size + 10 || cy < -10 || cy > size + 10) continue;
          actx.fillStyle = `rgb(${shade + warm},${shade + Math.round(warm * 0.5)},${shade - Math.round(warm * 0.4)})`;
          actx.beginPath();
          actx.ellipse(cx, cy, rx, ry, ang, 0, Math.PI * 2);
          actx.fill();
          actx.strokeStyle = 'rgba(26,24,20,0.42)';
          actx.lineWidth = 0.8;
          actx.stroke();

          hctx.fillStyle = `rgb(${hShade},${hShade},${hShade})`;
          hctx.beginPath();
          hctx.ellipse(cx, cy, rx * 0.9, ry * 0.9, ang, 0, Math.PI * 2);
          hctx.fill();
        }
      }
    }
  } else if (id === 'dirt') {
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const macro = periodicFbm(u, v, 5, 4, seed);
        const mid = periodicFbm(u, v, 14, 3, seed + 61);
        const grain = (hash2Periodic(x, y, size, seed + 221) - 0.5) * 20;

        // Сухие трещины/промоины и влажные тёмные пятна
        const r = 112 + (macro - 0.5) * 42 + (mid - 0.5) * 28 + grain;
        const g = 86 + (macro - 0.5) * 32 + (mid - 0.5) * 22 + grain * 0.8;
        const b = 62 + (macro - 0.5) * 24 + (mid - 0.5) * 16 + grain * 0.6;
        ad[idx] = clampByte(r);
        ad[idx + 1] = clampByte(g);
        ad[idx + 2] = clampByte(b);
        ad[idx + 3] = 255;

        const hv = clampByte(120 + (mid - 0.5) * 95 + grain * 1.4);
        hd[idx] = hd[idx + 1] = hd[idx + 2] = hv;
        hd[idx + 3] = 255;

        const rv = clampByte(218 + (macro - 0.5) * 40);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);
    // Мелкие камешки и сухие травинки в грунте
    for (let i = 0; i < 650; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const pr = 1 + rand() * 2.6;
      const lum = Math.round(92 + rand() * 58);
      actx.fillStyle = `rgba(${lum + 12},${lum + 4},${lum - 10},0.65)`;
      actx.beginPath();
      actx.arc(px, py, pr, 0, Math.PI * 2);
      actx.fill();
      hctx.fillStyle = 'rgb(210,210,210)';
      hctx.beginPath();
      hctx.arc(px, py, pr, 0, Math.PI * 2);
      hctx.fill();
    }
  } else if (id === 'grass') {
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const macro = periodicFbm(u, v, 5, 4, seed);
        const micro = periodicFbm(u, v, 20, 2, seed + 131);
        const grain = (hash2Periodic(x, y, size, seed + 307) - 0.5) * 18;

        // Натуральные сухие/моховые пятна оливково-зелёного дёрна
        const dryPatch = Math.max(0, (macro - 0.58) * 1.9);
        const r = 74 + dryPatch * 34 + (micro - 0.5) * 26 + grain * 0.7;
        const g = 96 + dryPatch * 8 + (micro - 0.5) * 32 + grain;
        const b = 52 + dryPatch * 6 + (micro - 0.5) * 18 + grain * 0.5;
        ad[idx] = clampByte(r);
        ad[idx + 1] = clampByte(g);
        ad[idx + 2] = clampByte(b);
        ad[idx + 3] = 255;

        hd[idx] = hd[idx + 1] = hd[idx + 2] = clampByte(118 + (micro - 0.5) * 90 + grain * 1.5);
        hd[idx + 3] = 255;

        rd[idx] = rd[idx + 1] = rd[idx + 2] = clampByte(234 + (macro - 0.5) * 28);
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    // Тонкие травинки (натуральный разброс угла и длины)
    actx.lineWidth = 1.0;
    for (let i = 0; i < 4800; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const ang = (rand() - 0.5) * 1.2;
      const len = 3 + rand() * 7;
      const dry = rand() > 0.78;
      actx.strokeStyle = dry
        ? `rgba(${118 + rand() * 28},${112 + rand() * 24},${64 + rand() * 18},0.46)`
        : `rgba(${62 + rand() * 34},${86 + rand() * 44},${40 + rand() * 20},0.48)`;
      actx.beginPath();
      actx.moveTo(px, py);
      actx.lineTo(px + Math.sin(ang) * len, py - Math.cos(ang) * len);
      actx.stroke();
    }
  } else if (id === 'sand') {
    // Полная замена старого синус-муара на органическую fBm-рябь ветра + кварцевое зерно
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const warp = periodicFbm(u, v, 4, 3, seed + 19);
        const macro = periodicFbm(u, v, 6, 4, seed + 77);
        // Мягкие, редкие и неравномерные дюнные волны без жёстких полос
        const ripplePhase = (u * 5 + v * 2 + warp * 1.65) * Math.PI * 2;
        const ripple = Math.sin(ripplePhase) * 0.5 + 0.5;
        const shapedRipple = Math.pow(ripple, 1.35) * 0.35 + (macro - 0.5) * 0.65;
        const grain = (hash2Periodic(x, y, size, seed + 441) - 0.5) * 20;
        const mica = hash2Periodic(x, y, size, seed + 911) > 0.992 ? 32 : 0;

        ad[idx] = clampByte(192 + shapedRipple * 28 + grain + mica);
        ad[idx + 1] = clampByte(168 + shapedRipple * 24 + grain * 0.9 + mica);
        ad[idx + 2] = clampByte(126 + shapedRipple * 18 + grain * 0.75 + mica * 0.8);
        ad[idx + 3] = 255;

        hd[idx] = hd[idx + 1] = hd[idx + 2] = clampByte(128 + shapedRipple * 72 + grain * 1.1);
        hd[idx + 3] = 255;

        rd[idx] = rd[idx + 1] = rd[idx + 2] = clampByte(226 - (mica > 0 ? 120 : 0) + (macro - 0.5) * 24);
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);
  } else if (id === 'cobble') {
    // Органическая брусчатка из тёсаного гранита с песком/мхом в швах (не пластиковая плитка!)
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const n = periodicFbm(u, v, 8, 3, seed);
        const moss = Math.max(0, (n - 0.58) * 1.6);
        ad[idx] = clampByte(62 - moss * 10 + (n - 0.5) * 18);
        ad[idx + 1] = clampByte(60 + moss * 18 + (n - 0.5) * 18);
        ad[idx + 2] = clampByte(52 - moss * 6 + (n - 0.5) * 14);
        ad[idx + 3] = 255;
        hd[idx] = hd[idx + 1] = hd[idx + 2] = 36;
        hd[idx + 3] = 255;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = 242;
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    const rows = 10;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const rowOffset = (r % 2 === 0 ? 0 : 28) + (rand() - 0.5) * 12;
      const cols = 8;
      const baseW = size / cols;
      for (let c = -1; c <= cols; c++) {
        const jitterX = (rand() - 0.5) * 6;
        const jitterY = (rand() - 0.5) * 4;
        const sx = c * baseW + rowOffset + jitterX + 3.5;
        const sy = r * rowH + jitterY + 3.5;
        const sw = baseW - 7 + (rand() - 0.5) * 4;
        const sh = rowH - 7 + (rand() - 0.5) * 3;
        const tilt = (rand() - 0.5) * 0.08;
        const lum = 88 + Math.round(rand() * 44);
        const warm = Math.round((rand() - 0.45) * 18);
        const stoneTopH = 165 + Math.round(rand() * 75);
        const rCorner = 6 + rand() * 5;

        const drawStone = (ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, dx: number, dy: number) => {
          ctx.save();
          ctx.translate(sx + sw * 0.5 + dx, sy + sh * 0.5 + dy);
          ctx.rotate(tilt);
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, rCorner);
          ctx.fill();
          ctx.restore();
        };

        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            if (sx + ox < -baseW || sx + ox > size + baseW || sy + oy < -rowH || sy + oy > size + rowH) continue;
            const g = actx.createRadialGradient(
              sx + ox + sw * 0.45,
              sy + oy + sh * 0.4,
              2,
              sx + ox + sw * 0.5,
              sy + oy + sh * 0.5,
              Math.max(sw, sh) * 0.72,
            );
            g.addColorStop(0, `rgb(${lum + warm + 18},${lum + Math.round(warm * 0.5) + 16},${lum + 10})`);
            g.addColorStop(1, `rgb(${lum + warm - 16},${lum + Math.round(warm * 0.5) - 18},${lum - 20})`);
            drawStone(actx, g, ox, oy);

            const hg = hctx.createRadialGradient(
              sx + ox + sw * 0.5,
              sy + oy + sh * 0.5,
              2,
              sx + ox + sw * 0.5,
              sy + oy + sh * 0.5,
              Math.max(sw, sh) * 0.65,
            );
            hg.addColorStop(0, `rgb(${stoneTopH},${stoneTopH},${stoneTopH})`);
            hg.addColorStop(0.82, `rgb(${stoneTopH - 35},${stoneTopH - 35},${stoneTopH - 35})`);
            hg.addColorStop(1, 'rgb(60,60,60)');
            drawStone(hctx, hg, ox, oy);

            const roughVal = Math.round(145 + rand() * 55);
            drawStone(rctx, `rgb(${roughVal},${roughVal},${roughVal})`, ox, oy);
          }
        }
      }
    }
    // Поверхностное микрозерно гранита
    const cobA = actx.getImageData(0, 0, size, size);
    const cobH = hctx.getImageData(0, 0, size, size);
    for (let i = 0; i < cobA.data.length; i += 4) {
      const n = (rand() - 0.5) * 18;
      cobA.data[i] = clampByte(cobA.data[i] + n);
      cobA.data[i + 1] = clampByte(cobA.data[i + 1] + n);
      cobA.data[i + 2] = clampByte(cobA.data[i + 2] + n);
      cobH.data[i] = cobH.data[i + 1] = cobH.data[i + 2] = clampByte(cobH.data[i] + n * 0.9);
    }
    actx.putImageData(cobA, 0, 0);
    hctx.putImageData(cobH, 0, 0);
  } else {
    // ice_pad: замерзший лёд со следами шин и глубинными трещинами
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = (y * size + x) * 4;
        const macro = periodicFbm(u, v, 4, 4, seed);
        const frost = periodicFbm(u, v, 16, 2, seed + 51);
        const r = 160 + macro * 38 + (frost - 0.5) * 20;
        const g = 186 + macro * 32 + (frost - 0.5) * 18;
        const b = 204 + macro * 26 + (frost - 0.5) * 16;
        ad[idx] = clampByte(r);
        ad[idx + 1] = clampByte(g);
        ad[idx + 2] = clampByte(b);
        ad[idx + 3] = 255;

        hd[idx] = hd[idx + 1] = hd[idx + 2] = clampByte(128 + (frost - 0.5) * 32);
        hd[idx + 3] = 255;

        rd[idx] = rd[idx + 1] = rd[idx + 2] = clampByte(24 + frost * 48);
        rd[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    for (let i = 0; i < 18; i++) {
      let cx = rand() * size;
      let cy = rand() * size;
      actx.strokeStyle = 'rgba(240,248,255,0.48)';
      actx.lineWidth = 1.1;
      hctx.strokeStyle = 'rgba(40,40,40,0.65)';
      hctx.lineWidth = 1.2;
      actx.beginPath();
      hctx.beginPath();
      actx.moveTo(cx, cy);
      hctx.moveTo(cx, cy);
      for (let s = 0; s < 7; s++) {
        cx += (rand() - 0.5) * 70;
        cy += (rand() - 0.5) * 70;
        actx.lineTo(cx, cy);
        hctx.lineTo(cx, cy);
      }
      actx.stroke();
      hctx.stroke();
    }
  }

  return { albedo, height, roughness };
}

function drawCityBuildingPair(): { albedo: HTMLCanvasElement; normal: HTMLCanvasElement } {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [hCanvas, hctx] = makeCanvas(512, 512);
  const rand = mulberry32(777);

  ctx.fillStyle = '#c4beb2';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#b4b4b4';
  hctx.fillRect(0, 0, 512, 512);

  // Мелкая фактура бетона и потёки дождя под швами
  for (let i = 0; i < 6000; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.04)' : 'rgba(40,36,30,0.05)';
    ctx.fillRect(px, py, 2 + rand() * 3, 2);
  }
  for (let x = 0; x < 512; x += 128) {
    ctx.fillStyle = 'rgba(72,68,60,0.22)';
    ctx.fillRect(x, 0, 2, 512);
    hctx.fillStyle = '#606060';
    hctx.fillRect(x, 0, 3, 512);
  }

  for (let row = 0; row < 5; row++) {
    const y = 28 + row * 96;
    // Потёки от подоконников / межэтажный пояс
    ctx.fillStyle = '#a49e91';
    ctx.fillRect(0, y + 66, 512, 12);
    hctx.fillStyle = '#e8e8e8';
    hctx.fillRect(0, y + 66, 512, 12);

    for (let col = 0; col < 4; col++) {
      const x = 24 + col * 124;
      // Потёки под окном
      const streak = ctx.createLinearGradient(0, y + 58, 0, y + 92);
      streak.addColorStop(0, 'rgba(58,54,48,0.28)');
      streak.addColorStop(1, 'rgba(58,54,48,0)');
      ctx.fillStyle = streak;
      ctx.fillRect(x - 2, y + 58, 80, 34);

      // Ниша окна и алюминиевая рама
      ctx.fillStyle = '#2d333b';
      ctx.fillRect(x - 4, y - 4, 82, 62);
      hctx.fillStyle = '#303030';
      hctx.fillRect(x - 4, y - 4, 82, 62);

      const lit = rand() > 0.72;
      const wg = ctx.createLinearGradient(x, y, x + 74, y + 54);
      if (lit) {
        wg.addColorStop(0, '#f2cc84');
        wg.addColorStop(1, '#b88342');
      } else {
        wg.addColorStop(0, '#36495c');
        wg.addColorStop(0.5, '#59748d');
        wg.addColorStop(1, '#263645');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(x, y, 74, 54);

      // Переплёты и жалюзи
      if (!lit && rand() > 0.45) {
        ctx.fillStyle = 'rgba(220,216,204,0.22)';
        ctx.fillRect(x, y, 74, 14 + rand() * 14);
      }
      ctx.fillStyle = '#282d35';
      ctx.fillRect(x + 36, y, 3, 54);
      ctx.fillRect(x, y + 36, 74, 2);

      // Подоконник
      ctx.fillStyle = '#8b8579';
      ctx.fillRect(x - 6, y + 54, 86, 7);
      hctx.fillStyle = '#f2f2f2';
      hctx.fillRect(x - 6, y + 54, 86, 7);
    }
  }
  return { albedo: canvas, normal: heightToNormalCanvas(hCanvas, 2.2) };
}

function drawIndustrialPair(): { albedo: HTMLCanvasElement; normal: HTMLCanvasElement } {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [hCanvas, hctx] = makeCanvas(512, 512);
  const rand = mulberry32(4141);

  ctx.fillStyle = '#81878d';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 24) {
    const g = ctx.createLinearGradient(x, 0, x + 24, 0);
    g.addColorStop(0, '#696f76');
    g.addColorStop(0.35, '#969da4');
    g.addColorStop(0.75, '#7f868d');
    g.addColorStop(1, '#5d6369');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 24, 512);

    const hg = hctx.createLinearGradient(x, 0, x + 24, 0);
    hg.addColorStop(0, '#383838');
    hg.addColorStop(0.35, '#e2e2e2');
    hg.addColorStop(0.65, '#e2e2e2');
    hg.addColorStop(1, '#383838');
    hctx.fillStyle = hg;
    hctx.fillRect(x, 0, 24, 512);
  }
  // Горизонтальная балка и загрязнение у цоколя
  ctx.fillStyle = '#4a5058';
  ctx.fillRect(0, 244, 512, 16);
  const grime = ctx.createLinearGradient(0, 380, 0, 512);
  grime.addColorStop(0, 'rgba(54,44,34,0)');
  grime.addColorStop(1, 'rgba(42,36,28,0.48)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 380, 512, 132);

  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = 'rgba(116,66,38,0.14)';
    ctx.fillRect(rand() * 512, 410 + rand() * 70, 3 + rand() * 8, 22 + rand() * 48);
  }
  ctx.fillStyle = '#383e45';
  ctx.fillRect(0, 456, 512, 56);
  ctx.fillStyle = '#bd8d38';
  for (let x = -32; x < 544; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 482);
    ctx.lineTo(x + 24, 482);
    ctx.lineTo(x + 34, 462);
    ctx.lineTo(x + 10, 462);
    ctx.closePath();
    ctx.fill();
  }
  return { albedo: canvas, normal: heightToNormalCanvas(hCanvas, 2.8) };
}

function drawGarageDoorPair(): { albedo: HTMLCanvasElement; normal: HTMLCanvasElement } {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [hCanvas, hctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#232830';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#404040';
  hctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 34) {
    const g = ctx.createLinearGradient(0, y, 0, y + 34);
    g.addColorStop(0, '#49515e');
    g.addColorStop(0.65, '#353b45');
    g.addColorStop(1, '#1c2026');
    ctx.fillStyle = g;
    ctx.fillRect(10, y + 2, 492, 30);

    hctx.fillStyle = '#d8d8d8';
    hctx.fillRect(10, y + 3, 492, 26);
  }
  for (let i = 0; i < 4; i++) {
    const x = 32 + i * 116;
    ctx.fillStyle = '#181d24';
    ctx.fillRect(x - 4, 98, 100, 44);
    const gg = ctx.createLinearGradient(x, 102, x + 92, 136);
    gg.addColorStop(0, '#f2d08c');
    gg.addColorStop(1, '#a8783a');
    ctx.fillStyle = gg;
    ctx.fillRect(x, 102, 92, 36);
    hctx.fillStyle = '#282828';
    hctx.fillRect(x, 102, 92, 36);
  }
  return { albedo: canvas, normal: heightToNormalCanvas(hCanvas, 2.6) };
}

function drawContainerTexture(hex: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(hex.charCodeAt(1) * 19 + hex.charCodeAt(3));
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 8, 5, 240);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x + 5, 8, 4, 240);
  }
  // Лёгкие потёки ржавчины и сколы краски
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = 'rgba(92,46,24,0.18)';
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 6, 8 + rand() * 24);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  return canvas;
}

function drawContainerNormal(): HTMLCanvasElement {
  const [hCanvas, hctx] = makeCanvas(256, 256);
  hctx.fillStyle = '#606060';
  hctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    hctx.fillStyle = '#d8d8d8';
    hctx.fillRect(x + 5, 8, 7, 240);
  }
  hctx.strokeStyle = '#f2f2f2';
  hctx.lineWidth = 10;
  hctx.strokeRect(5, 5, 246, 246);
  return heightToNormalCanvas(hCanvas, 2.8);
}

function drawTireTreadHeight(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, 256, 256);
  // 4 продольных водоотводных канала и диагональные ламели классической шины
  ctx.fillStyle = '#181818';
  [48, 102, 154, 208].forEach((gx) => ctx.fillRect(gx - 6, 0, 12, 256));
  ctx.strokeStyle = '#262626';
  ctx.lineWidth = 4.5;
  for (let y = -16; y < 272; y += 20) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(128, y + 12);
    ctx.lineTo(248, y);
    ctx.stroke();
  }
  return canvas;
}

function drawBrakeDiscPair(): { albedo: HTMLCanvasElement; normal: HTMLCanvasElement } {
  const [canvas, ctx] = makeCanvas(256, 256);
  const [hCanvas, hctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#8b929c';
  ctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#c8c8c8';
  hctx.fillRect(0, 0, 256, 256);
  for (let r = 34; r < 124; r += 2) {
    const shade = 128 + Math.round(Math.sin(r * 0.72) * 18);
    ctx.strokeStyle = `rgb(${shade},${shade + 2},${shade + 4})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const hs = 190 + Math.round(Math.sin(r * 0.72) * 28);
    hctx.strokeStyle = `rgb(${hs},${hs},${hs})`;
    hctx.beginPath();
    hctx.arc(cx, cy, r, 0, Math.PI * 2);
    hctx.stroke();
  }
  ctx.fillStyle = '#383d45';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  hctx.fillStyle = '#606060';
  hctx.beginPath();
  hctx.arc(cx, cy, 48, 0, Math.PI * 2);
  hctx.fill();

  ctx.fillStyle = '#181b20';
  hctx.fillStyle = '#101010';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    [70, 92, 112].forEach((rr, j) => {
      const aa = a + j * 0.08;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, 3.6, 0, Math.PI * 2);
      ctx.fill();
      hctx.beginPath();
      hctx.arc(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, 3.6, 0, Math.PI * 2);
      hctx.fill();
    });
  }
  return { albedo: canvas, normal: heightToNormalCanvas(hCanvas, 2.0) };
}

function drawMetallicFlakeBump(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(9911);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 114 + Math.round(rand() * 28);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function drawCurbTexture(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(128, 32);
  ctx.fillStyle = '#a8342a';
  ctx.fillRect(0, 0, 64, 32);
  ctx.fillStyle = '#d8d2c6';
  ctx.fillRect(64, 0, 64, 32);
  // Лёгкий износ краски по бордюру
  ctx.fillStyle = 'rgba(30,28,24,0.18)';
  ctx.fillRect(0, 24, 128, 8);
  return canvas;
}

function drawBorderStripes(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(239, 54, 45, 0.9)';
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 256);
    ctx.lineTo(i + 32, 256);
    ctx.lineTo(i + 288, 0);
    ctx.lineTo(i + 256, 0);
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}

export function createSignTexture(
  title: string,
  subtitle = '',
  bg = '#1e252e',
  accent = '#e8a83a',
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = '#f5f1e8';
  ctx.font = 'bold 52px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 72 : 96);
  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = 'bold 30px "Inter", sans-serif';
    ctx.fillText(subtitle, 256, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createTextureBundle(
  filterMode: TextureFilterMode,
  maxAniso: number,
): TextureBundle {
  const all: THREE.Texture[] = [];
  const surfaces = {} as Record<SurfaceId, THREE.CanvasTexture>;
  const surfaceRoughness = {} as Record<SurfaceId, THREE.CanvasTexture>;
  const surfaceBump = {} as Record<SurfaceId, THREE.CanvasTexture>;
  const surfaceNormals = {} as Record<SurfaceId, THREE.CanvasTexture>;

  const normalStrengths: Record<SurfaceId, number> = {
    asphalt_dry: 1.6,
    asphalt_wet: 1.1,
    concrete: 2.0,
    gravel: 2.8,
    dirt: 2.1,
    grass: 1.5,
    sand: 1.35,
    cobble: 3.1,
    ice_pad: 0.7,
  };

  (Object.keys(SURFACES) as SurfaceId[]).forEach((id) => {
    const pair = buildSurfaceCanvases(id);
    const nCanvas = heightToNormalCanvas(pair.height, normalStrengths[id]);

    const tex = new THREE.CanvasTexture(pair.albedo);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    applyTextureFilter(tex, filterMode, maxAniso, true);
    surfaces[id] = tex;
    all.push(tex);

    const rTex = new THREE.CanvasTexture(pair.roughness);
    rTex.colorSpace = THREE.NoColorSpace;
    rTex.wrapS = THREE.RepeatWrapping;
    rTex.wrapT = THREE.RepeatWrapping;
    applyTextureFilter(rTex, filterMode, maxAniso, true);
    surfaceRoughness[id] = rTex;
    all.push(rTex);

    const bTex = new THREE.CanvasTexture(pair.height);
    bTex.colorSpace = THREE.NoColorSpace;
    bTex.wrapS = THREE.RepeatWrapping;
    bTex.wrapT = THREE.RepeatWrapping;
    applyTextureFilter(bTex, filterMode, maxAniso, true);
    surfaceBump[id] = bTex;
    all.push(bTex);

    const nTex = new THREE.CanvasTexture(nCanvas);
    nTex.colorSpace = THREE.NoColorSpace;
    nTex.wrapS = THREE.RepeatWrapping;
    nTex.wrapT = THREE.RepeatWrapping;
    applyTextureFilter(nTex, filterMode, maxAniso, true);
    surfaceNormals[id] = nTex;
    all.push(nTex);
  });

  const makeWrapTex = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    applyTextureFilter(t, filterMode, maxAniso, false);
    all.push(t);
    return t;
  };

  const cityPair = drawCityBuildingPair();
  const buildingCity = makeWrapTex(cityPair.albedo, 2, 2, true);
  const buildingCityNormal = makeWrapTex(cityPair.normal, 2, 2, false);

  const indPair = drawIndustrialPair();
  const buildingIndustrial = makeWrapTex(indPair.albedo, 2, 1, true);
  const buildingIndustrialNormal = makeWrapTex(indPair.normal, 2, 1, false);

  const doorPair = drawGarageDoorPair();
  const garageDoor = makeWrapTex(doorPair.albedo, 1, 1, true);
  const garageDoorNormal = makeWrapTex(doorPair.normal, 1, 1, false);

  const containerColors = ['#8c362c', '#2b5272', '#a8782d', '#2e5940'].map((c) =>
    makeWrapTex(drawContainerTexture(c), 1, 1, true),
  );
  const containerNormal = makeWrapTex(drawContainerNormal(), 1, 1, false);

  const curbTexture = makeWrapTex(drawCurbTexture(), 18, 1, true);
  const treadH = drawTireTreadHeight();
  const tireTreadBump = makeWrapTex(treadH, 1, 10, false);
  const tireTreadNormal = makeWrapTex(heightToNormalCanvas(treadH, 3.0), 1, 10, false);

  const discPair = drawBrakeDiscPair();
  const brakeDiscTex = makeWrapTex(discPair.albedo, 1, 1, true);
  const brakeDiscNormal = makeWrapTex(discPair.normal, 1, 1, false);
  const metallicFlakeBump = makeWrapTex(drawMetallicFlakeBump(), 8, 8, false);

  const borderStripes = new THREE.CanvasTexture(drawBorderStripes());
  borderStripes.colorSpace = THREE.SRGBColorSpace;
  borderStripes.wrapS = THREE.RepeatWrapping;
  borderStripes.wrapT = THREE.RepeatWrapping;
  applyTextureFilter(borderStripes, 'smooth', maxAniso, false);
  all.push(borderStripes);

  return {
    surfaces,
    surfaceRoughness,
    surfaceBump,
    surfaceNormals,
    buildingCity,
    buildingCityNormal,
    buildingIndustrial,
    buildingIndustrialNormal,
    garageDoor,
    garageDoorNormal,
    containerColors,
    containerNormal,
    borderStripes,
    curbTexture,
    tireTreadBump,
    tireTreadNormal,
    brakeDiscTex,
    brakeDiscNormal,
    metallicFlakeBump,
    all,
  };
}

export function updateBundleFilter(
  bundle: TextureBundle,
  filterMode: TextureFilterMode,
  maxAniso: number,
): void {
  (Object.keys(SURFACES) as SurfaceId[]).forEach((id) => {
    applyTextureFilter(bundle.surfaces[id], filterMode, maxAniso, true);
    applyTextureFilter(bundle.surfaceRoughness[id], filterMode, maxAniso, true);
    applyTextureFilter(bundle.surfaceBump[id], filterMode, maxAniso, true);
    applyTextureFilter(bundle.surfaceNormals[id], filterMode, maxAniso, true);
  });
  applyTextureFilter(bundle.buildingCity, filterMode, maxAniso, false);
  applyTextureFilter(bundle.buildingCityNormal, filterMode, maxAniso, false);
  applyTextureFilter(bundle.buildingIndustrial, filterMode, maxAniso, false);
  applyTextureFilter(bundle.buildingIndustrialNormal, filterMode, maxAniso, false);
  applyTextureFilter(bundle.garageDoor, filterMode, maxAniso, false);
  applyTextureFilter(bundle.garageDoorNormal, filterMode, maxAniso, false);
  applyTextureFilter(bundle.containerNormal, filterMode, maxAniso, false);
  bundle.containerColors.forEach((t) => applyTextureFilter(t, filterMode, maxAniso, false));
}

/**
 * Генерация окраски кузова и винилов.
 * carAspect = (длина / высота кузова) компенсирует растяжение по длине,
 * чтобы круги с номерами и лучи на бортах оставались идеально круглыми.
 */
export function buildCarPaintTexture(
  visual: VisualCustomization,
  targetCanvas?: HTMLCanvasElement,
  carAspect = 1.0,
): HTMLCanvasElement {
  const size = 1024;
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = visual.primaryColor;
  ctx.fillRect(0, 0, size, size);

  if (visual.twoTone) {
    ctx.fillStyle = visual.secondaryColor;
    ctx.fillRect(0, Math.floor(size * 0.56), size, Math.ceil(size * 0.44));
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, Math.floor(size * 0.555), size, 8);
  }

  for (const layer of visual.vinyls) {
    drawVinylLayer(ctx, size, layer, carAspect);
  }
  return canvas;
}

function drawVinylLayer(
  ctx: CanvasRenderingContext2D,
  size: number,
  v: VinylLayer,
  carAspect: number,
): void {
  ctx.save();
  ctx.translate(v.x * size, v.y * size);
  // Компенсируем пропорции UV борта кузова: по X сжимаем на 1/aspect для сохранения круглой формы
  const invX = v.shape === 'circle_num' || v.shape === 'rising_sun' ? 1 / Math.max(1, carAspect * 0.85) : 1;
  ctx.scale(invX, 1);
  ctx.rotate((v.rotation * Math.PI) / 180);
  const s = v.scale * (size / 256);
  ctx.scale(s, s);
  ctx.fillStyle = v.color;

  if (v.shape === 'stripe_center') {
    ctx.fillRect(-14, -256, 28, 512);
  } else if (v.shape === 'stripe_side') {
    ctx.fillRect(-256, -10, 512, 20);
  } else if (v.shape === 'diagonal') {
    ctx.rotate(Math.PI / 6);
    ctx.fillRect(-256, -18, 512, 36);
  } else if (v.shape === 'circle_num') {
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#191b1f';
    ctx.font = 'bold 28px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(v.text || '65', 0, 2);
  } else if (v.shape === 'rising_sun') {
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const a0 = (i * Math.PI * 2) / 12;
      ctx.arc(0, 0, 68, a0, a0 + Math.PI / 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (v.shape === 'checkers') {
    for (let r = -2; r < 2; r++) {
      for (let c = -4; c < 4; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(c * 14, r * 14, 14, 14);
      }
    }
  }
  ctx.restore();
}
