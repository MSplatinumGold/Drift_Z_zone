import * as THREE from 'three';
import { CarBaseSpecs, VisualCustomization } from '../types/game';
import type { CarMeshRig } from './carBuilder';

/**
 * Семантические материалы вокселей:
 * 0 пусто, 1 основная краска, 2 чёрный матовый, 3 хром, 4 стекло (глубокая тонировка без бликов-полос),
 * 5 фары, 6 стоп-сигналы/габариты, 7 янтарный поворотник, 8 белый задний ход,
 * 9 красный акцент/шильдик, 10 основа номера, 11 второй цвет (капот/крыша/полоса),
 * 12 матовый алюминий/серебро, 13 тёмный интерьер/пол кузова пикапа, 14 жёлтые противотуманки.
 */
type VK = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

function makePixelPlateTexture(year: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2ede0';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#24583b';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 56);
  ctx.fillStyle = '#1e5034';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('品川 55', 64, 25);
  ctx.font = 'bold 26px monospace';
  ctx.fillText(String(year).slice(0, 2) + '-' + String(year).slice(2), 64, 51);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

/** Плавная кусочно-линейная интерполяция по узлам [t, val] */
function sampleCurve(pts: [number, number][], t: number): number {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, v0] = pts[i];
    const [t1, v1] = pts[i + 1];
    if (t <= t1) {
      const f = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * f;
    }
  }
  return pts[pts.length - 1][1];
}

/**
 * Высокодетализированная воксельная сетка (vs = 0.04 м — 4 см на воксель).
 * Все координаты *M — точные физические метры (-Z перед, +Z зад, +Y вверх, X=0 центр).
 */
class VoxelCarGrid {
  public readonly vs: number;
  public readonly NX: number;
  public readonly NY: number;
  public readonly NZ: number;
  public readonly offX: number;
  public readonly offZ: number;
  public readonly halfL: number;
  public readonly halfW: number;
  public readonly grid: Uint8Array;

  constructor(car: CarBaseSpecs, vs = 0.04) {
    this.vs = vs;
    // Чётные NX и NZ гарантируют идеальную зеркальную симметрию вокруг X=0 и Z=0
    this.NX = Math.ceil((car.widthM + 0.12) / vs / 2) * 2;
    this.NY = Math.ceil((car.heightM + 0.14) / vs);
    this.NZ = Math.ceil((car.lengthM + 0.16) / vs / 2) * 2;
    this.offX = -this.NX * 0.5 * vs;
    this.offZ = -this.NZ * 0.5 * vs;
    this.halfL = car.lengthM * 0.5;
    this.halfW = car.widthM * 0.5;
    this.grid = new Uint8Array(this.NX * this.NY * this.NZ);
  }

  public toIX(x: number): number {
    return Math.floor((x - this.offX) / this.vs);
  }
  public toIY(y: number): number {
    return Math.floor(y / this.vs);
  }
  public toIZ(z: number): number {
    return Math.floor((z - this.offZ) / this.vs);
  }
  public fromIX(ix: number): number {
    return this.offX + (ix + 0.5) * this.vs;
  }
  public fromIY(iy: number): number {
    return (iy + 0.5) * this.vs;
  }
  public fromIZ(iz: number): number {
    return this.offZ + (iz + 0.5) * this.vs;
  }

  public inBounds(ix: number, iy: number, iz: number): boolean {
    return ix >= 0 && ix < this.NX && iy >= 0 && iy < this.NY && iz >= 0 && iz < this.NZ;
  }

  public get(ix: number, iy: number, iz: number): VK {
    if (!this.inBounds(ix, iy, iz)) return 0;
    return this.grid[ix + this.NX * (iy + this.NY * iz)] as VK;
  }

  public set(ix: number, iy: number, iz: number, k: VK): void {
    if (!this.inBounds(ix, iy, iz)) return;
    this.grid[ix + this.NX * (iy + this.NY * iz)] = k;
  }

  public symM(absX: number, y: number, z: number, k: VK): void {
    const ixR = this.toIX(absX);
    const ixL = this.NX - 1 - ixR;
    const iy = this.toIY(y);
    const iz = this.toIZ(z);
    this.set(ixL, iy, iz, k);
    this.set(ixR, iy, iz, k);
  }

  public boxM(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: VK): void {
    const ix0 = Math.max(0, this.toIX(Math.min(x0, x1)));
    const ix1 = Math.min(this.NX - 1, this.toIX(Math.max(x0, x1)));
    const iy0 = Math.max(0, this.toIY(Math.min(y0, y1)));
    const iy1 = Math.min(this.NY - 1, this.toIY(Math.max(y0, y1)));
    const iz0 = Math.max(0, this.toIZ(Math.min(z0, z1)));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(Math.max(z0, z1)));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) this.set(ix, iy, iz, k);
      }
    }
  }

  public symBoxM(ax0: number, ax1: number, y0: number, y1: number, z0: number, z1: number, k: VK): void {
    const lo = Math.min(ax0, ax1);
    const hi = Math.max(ax0, ax1);
    this.boxM(lo, hi, y0, y1, z0, z1, k);
    this.boxM(-hi, -lo, y0, y1, z0, z1, k);
  }

  public outerRightIX(iy: number, iz: number): number {
    for (let ix = this.NX - 1; ix >= this.NX >> 1; ix--) {
      if (this.get(ix, iy, iz) !== 0) return ix;
    }
    return -1;
  }

  public frontMostIZ(ix: number, iy: number): number {
    for (let iz = 0; iz < this.NZ; iz++) {
      if (this.get(ix, iy, iz) !== 0) return iz;
    }
    return -1;
  }

  public rearMostIZ(ix: number, iy: number): number {
    for (let iz = this.NZ - 1; iz >= 0; iz--) {
      if (this.get(ix, iy, iz) !== 0) return iz;
    }
    return -1;
  }

  /** Верхняя занятая координата Y кузова в точке (x, z) для точной посадки слепых фар */
  public topOccupiedY(x: number, z: number): number {
    const ix = Math.max(0, Math.min(this.NX - 1, this.toIX(x)));
    const iz = Math.max(0, Math.min(this.NZ - 1, this.toIZ(z)));
    for (let iy = this.NY - 1; iy >= 0; iy--) {
      if (this.get(ix, iy, iz) !== 0) return (iy + 1) * this.vs;
    }
    return 0.6;
  }

  /** Расширяющийся по высоте нижний слой другого цвета (для двухцветных кузовов 80-х) */
  public paintLowerBand(yMin: number, yMax: number, k: VK, zStart = -this.halfL, zEnd = this.halfL): void {
    const iy0 = Math.max(0, this.toIY(yMin));
    const iy1 = Math.min(this.NY - 1, this.toIY(yMax));
    const iz0 = Math.max(0, this.toIZ(zStart));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(zEnd));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = 0; ix < this.NX; ix++) {
          if (this.get(ix, iy, iz) === 1) this.set(ix, iy, iz, k);
        }
      }
    }
  }

  /** Скульптура нижнего кузова по точным продольным и поперечным профилям */
  public sculptLowerBody(opts: {
    zStart: number;
    zEnd: number;
    deckCurve: [number, number][];
    botCurve: [number, number][];
    widthCurve: [number, number][];
    tumblehomeTop?: number;
    rockerTuck?: number;
    roundFenders?: number;
    browRake?: number;
    noseRound?: number;
    hoodCrown?: number; // лёгкая поперечная выпуклость капота/багажника
    kind?: VK;
  }): void {
    const k = opts.kind ?? 1;
    const tTop = opts.tumblehomeTop ?? 0.032;
    const rTuck = opts.rockerTuck ?? 0.032;
    const rFend = opts.roundFenders ?? 0.025;
    const nRound = opts.noseRound ?? 0.04;
    const hCrown = opts.hoodCrown ?? 0.0;
    const iz0 = Math.max(0, this.toIZ(opts.zStart));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(opts.zEnd));

    for (let iz = iz0; iz <= iz1; iz++) {
      const z = this.fromIZ(iz);
      const zn = Math.max(-1, Math.min(1, z / this.halfL));
      const yTop = sampleCurve(opts.deckCurve, zn);
      const yBot = sampleCurve(opts.botCurve, zn);
      const wBase = sampleCurve(opts.widthCurve, zn) * this.halfW;
      const iy0 = Math.max(0, this.toIY(yBot));
      const iyMaxCrown = Math.min(this.NY - 1, this.toIY(yTop + hCrown));
      const spanY = Math.max(0.08, yTop - yBot);

      for (let iy = iy0; iy <= iyMaxCrown; iy++) {
        const y = this.fromIY(iy);
        const yr = Math.max(0, Math.min(1, (y - yBot) / spanY));
        if (opts.browRake && zn < -0.84 && yr < 0.85) {
          const push = opts.browRake * (1 - yr);
          if (z < opts.zStart + push) continue;
        }
        let hw = wBase;
        if (yr < 0.25) hw -= rTuck * ((0.25 - yr) / 0.25) ** 1.6;
        if (yr > 0.72) hw -= tTop * ((yr - 0.72) / 0.28) ** 1.4;
        if (rFend > 0 && yr > 0.84) {
          const f = (yr - 0.84) / 0.16;
          hw -= rFend * f * f;
        }
        if (nRound > 0) {
          const dEnd = Math.min(z - opts.zStart, opts.zEnd - z);
          if (dEnd < nRound * 1.5 && yr > 0.80) {
            const ef = 1 - Math.min(1, dEnd / (nRound * 1.5));
            if (yr > 1 - ef * 0.12) continue;
          }
        }
        const ixMax = Math.min(this.NX - 1, this.toIX(hw));
        const ixMin = this.NX - 1 - ixMax;
        for (let ix = ixMin; ix <= ixMax; ix++) {
          if (hCrown > 0 && y > yTop) {
            const xn = Math.abs(this.fromIX(ix)) / Math.max(0.1, hw);
            if (y > yTop + hCrown * (1 - xn * xn)) continue;
          }
          this.set(ix, iy, iz, k);
        }
      }
    }
  }

  /**
   * Чистая пропорциональная кабина (без выступающих кирпичных молдингов!).
   * Поддерживает плавный купол для ретро-пузырей (Subaru 360), фастбеки (240Z / 2000GT / Sports 800),
   * отдельные кабины пикапов (Datsun 120 / Hilux RN10) и тонкие хромированные окантовки заподлицо со стеклом.
   */
  public buildCabin(opts: {
    zFrontBase: number;
    zFrontTop: number;
    zRearTop: number;
    zRearBase: number;
    yBase: number;
    yRoof: number;
    crown?: number;
    baseHalfW: number;
    topHalfW: number;
    roofKind?: VK;
    pillarKind?: VK;
    pillarBZn?: number;
    pillarCThick?: number;
    hasVentDivider?: boolean;
    hasCPillarVent?: boolean;
    isTarga?: boolean;
    isPickupCab?: boolean;
    /** Степень скругления профиля ветрового и заднего стекла (1 = линейно, 1.5 = округлый пузырь) */
    frontRound?: number;
    rearRound?: number;
    /** Заподлицо хром-кантик снизу стекла */
    flushBeltChrome?: boolean;
  }): void {
    const roofK = opts.roofKind ?? 1;
    const pilK = opts.pillarKind ?? 1;
    const crown = opts.crown ?? 0.045;
    const h = Math.max(0.24, opts.yRoof - opts.yBase);
    const iy0 = this.toIY(opts.yBase);
    const iyRoof = this.toIY(opts.yRoof);
    const iyTop = this.toIY(opts.yRoof + crown);
    const fRound = opts.frontRound ?? 1.0;
    const rRound = opts.rearRound ?? 1.0;

    const sampleAtY = (t: number) => {
      const tf = Math.pow(t, fRound);
      const tr = Math.pow(t, rRound);
      const zF = opts.zFrontBase + (opts.zFrontTop - opts.zFrontBase) * tf;
      const zR = opts.zRearBase + (opts.zRearTop - opts.zRearBase) * tr;
      // Плавный завал боковин (чуть круглее к крыше)
      const hw = opts.baseHalfW + (opts.topHalfW - opts.baseHalfW) * Math.pow(t, 1.25);
      return { zF, zR, hw };
    };

    // 1. Объём остекления (глубокая ровная тонировка, без ступенчатого clearcoat-зеркала)
    for (let iy = iy0; iy <= iyRoof; iy++) {
      const y = this.fromIY(iy);
      const t = Math.max(0, Math.min(1, (y - opts.yBase) / h));
      const { zF, zR, hw } = sampleAtY(t);
      const izF = Math.max(0, this.toIZ(zF));
      const izR = Math.min(this.NZ - 1, this.toIZ(zR));
      const ixR = Math.min(this.NX - 1, this.toIX(hw - 0.015));
      const ixL = this.NX - 1 - ixR;
      for (let iz = izF; iz <= izR; iz++) {
        for (let ix = ixL; ix <= ixR; ix++) {
          this.set(ix, iy, iz, 4);
        }
      }
    }

    // 2. Крыша с ровным продольно-поперечным куполом (заподлицо со стойками)
    for (let iz = this.toIZ(opts.zFrontTop - 0.03); iz <= this.toIZ(opts.zRearTop + 0.03); iz++) {
      const z = this.fromIZ(iz);
      const zLen = Math.max(0.12, opts.zRearTop - opts.zFrontTop);
      const zNorm = Math.max(-1, Math.min(1, ((z - opts.zFrontTop) / zLen) * 2 - 1));
      const zDrop = crown * 0.48 * zNorm * zNorm;
      const ixR = Math.min(this.NX - 1, this.toIX(opts.topHalfW + 0.005));
      const ixL = this.NX - 1 - ixR;
      for (let ix = ixL; ix <= ixR; ix++) {
        const x = this.fromIX(ix);
        const xNorm = Math.min(1, Math.abs(x) / Math.max(0.1, opts.topHalfW));
        const yTopHere = opts.yRoof + crown - zDrop - crown * 0.65 * xNorm * xNorm;
        const iyStart = Math.max(iy0, this.toIY(opts.yRoof - 0.04));
        const iyEnd = Math.min(iyTop, this.toIY(yTopHere));
        for (let iy = iyStart; iy <= iyEnd; iy++) {
          this.set(ix, iy, iz, roofK);
        }
      }
    }

    // 3. Окрашенные стойки A (точно вровень с плоскостью стекла, НЕ выступают!)
    for (let iy = iy0; iy <= iyRoof; iy++) {
      const y = this.fromIY(iy);
      const t = Math.max(0, Math.min(1, (y - opts.yBase) / h));
      const { zF, hw } = sampleAtY(t);
      const zFI = this.toIZ(zF);
      const ixOuter = this.toIX(hw - 0.008);
      for (const side of [-1, 1]) {
        const cx = side === 1 ? ixOuter : this.NX - 1 - ixOuter;
        this.set(cx, iy, zFI, pilK);
        this.set(cx, iy, zFI + 1, pilK);
        // Полоска над рамкой лобового стекла (окрашенный верхний козырёк)
        if (side === 1 && iy === iyRoof) {
          this.boxM(-(hw - 0.01), hw - 0.01, y - 0.01, y + 0.02, zF - 0.01, zF + 0.06, roofK);
        }
      }
    }

    // 4. Тонкие стойки B (1 воксель — заподлицо со стеклом!)
    if (opts.pillarBZn !== undefined) {
      const zBI = this.toIZ(opts.pillarBZn);
      for (let iy = iy0; iy <= iyRoof; iy++) {
        const y = this.fromIY(iy);
        const t = Math.max(0, Math.min(1, (y - opts.yBase) / h));
        const { hw } = sampleAtY(t);
        const ixOuter = this.toIX(hw - 0.015);
        this.set(ixOuter, iy, zBI, pilK);
        this.set(this.NX - 1 - ixOuter, iy, zBI, pilK);
      }
    }

    // 5. Тонкая перемычка форточки (внутри бокового стекла, цвет хром)
    if (opts.hasVentDivider) {
      for (let iy = iy0; iy <= iyRoof - 1; iy++) {
        const y = this.fromIY(iy);
        const t = Math.max(0, Math.min(1, (y - opts.yBase) / h));
        const { hw } = sampleAtY(t);
        const zVI = this.toIZ(opts.zFrontBase + 0.22 + (opts.zFrontTop - opts.zFrontBase) * t * 0.28);
        const ixOuter = this.toIX(hw - 0.015);
        this.set(ixOuter, iy, zVI, 3);
        this.set(this.NX - 1 - ixOuter, iy, zVI, 3);
      }
    }

    // 6. Стойки C (для пикапа — полная окрашенная задняя стенка с окном!)
    const cThick = opts.pillarCThick ?? 0.14;
    for (let iy = iy0; iy <= iyRoof; iy++) {
      const y = this.fromIY(iy);
      const t = Math.max(0, Math.min(1, (y - opts.yBase) / h));
      const { zR, hw } = sampleAtY(t);
      if (opts.isPickupCab) {
        const isWinY = t > 0.24 && t < 0.80;
        if (!isWinY) {
          this.boxM(-(hw - 0.01), hw - 0.01, y - 0.015, y + 0.015, zR - 0.08, zR + 0.01, pilK);
        } else {
          this.symBoxM(hw * 0.56, hw - 0.005, y - 0.015, y + 0.015, zR - 0.08, zR + 0.01, pilK);
        }
      } else {
        this.symBoxM(hw - 0.06, hw - 0.005, y - 0.015, y + 0.015, zR - cThick, zR + 0.01, pilK);
        // Окрашенная окантовка по верхнему краю заднего стекла
        if (iy === iyRoof) {
          this.boxM(-(hw - 0.01), hw - 0.01, y - 0.015, y + 0.015, zR - 0.06, zR + 0.01, roofK);
        }
      }
    }

    // 7. Вертикальная решётка вентиляции на стойке C (Hakosuka / Datsun 510)
    if (opts.hasCPillarVent) {
      const yV0 = opts.yBase + h * 0.30;
      const yV1 = opts.yBase + h * 0.64;
      for (let iy = this.toIY(yV0); iy <= this.toIY(yV1); iy++) {
        const y = this.fromIY(iy);
        const t = (y - opts.yBase) / h;
        const { zR, hw } = sampleAtY(t);
        const zV = zR - cThick * 0.45;
        this.symM(hw - 0.005, y, zV, 2);
        this.symM(hw - 0.005, y, zV + this.vs, 3);
      }
    }

    // 8. Дуга тарга (Toyota Sports 800)
    if (opts.isTarga) {
      for (let iy = iy0; iy <= iyRoof; iy++) {
        const y = this.fromIY(iy);
        const t = Math.max(0, Math.min(1, (y - opts.yBase) / h));
        const { hw } = sampleAtY(t);
        this.symBoxM(hw - 0.06, hw, y - 0.015, y + 0.015, opts.zRearTop - 0.14, opts.zRearTop + 0.01, 12);
      }
    }

    // 9. Тончайший хром-кантик у самого основания остекления (строго заподлицо — 1 воксель!)
    if (opts.flushBeltChrome !== false) {
      const iyBelt = this.toIY(opts.yBase);
      const ixOuter = this.toIX(opts.baseHalfW - 0.012);
      const izF = this.toIZ(opts.zFrontBase + 0.04);
      const izR = this.toIZ(opts.zRearBase - 0.04);
      for (let iz = izF; iz <= izR; iz++) {
        if (this.get(ixOuter, iyBelt, iz) === 4) {
          this.set(ixOuter, iyBelt, iz, 3);
          this.set(this.NX - 1 - ixOuter, iyBelt, iz, 3);
        }
      }
    }
  }

  /**
   * Чистый вырез колёсной арки БЕЗ чёрного уродливого контура на наружной краске!
   * Чёрным остаётся только утопленный внутренний подкрылок.
   */
  public carveArch(zCenter: number, rArch: number, centerY: number, innerWidthLimit: number): void {
    const iz0 = Math.max(0, this.toIZ(zCenter - rArch - 0.04));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(zCenter + rArch + 0.04));
    const iy0 = 0;
    const iy1 = Math.min(this.NY - 1, this.toIY(centerY + rArch + 0.03));
    const ixIn = this.toIX(innerWidthLimit);
    const ixInL = this.NX - 1 - ixIn;

    for (let iz = iz0; iz <= iz1; iz++) {
      const z = this.fromIZ(iz);
      const dz = z - zCenter;
      for (let iy = iy0; iy <= iy1; iy++) {
        const y = this.fromIY(iy);
        const dy = y - centerY;
        const dist = Math.sqrt(dz * dz + dy * dy);
        if (dist <= rArch) {
          for (let ix = 0; ix < this.NX; ix++) {
            if (ix > ixIn || ix < ixInL) {
              this.set(ix, iy, iz, 0);
            } else if (ix === ixIn || ix === ixInL) {
              // Внутренняя стенка арки (глубоко за колесом) — матовый тёмный подкрылок
              if (this.get(ix, iy, iz) !== 0) this.set(ix, iy, iz, 2);
            }
          }
        }
      }
    }
  }

  /** Круглая воксельная фара или фонарь (чёткий круг, выступает ровно на 1 воксель вперёд) */
  public addSymRoundLamp(
    absX: number,
    yCenter: number,
    r: number,
    isFront: boolean,
    lensKind: VK,
    recessDark = false,
  ): void {
    const ixR = this.toIX(absX);
    const iyC = this.toIY(yCenter);
    const rV = Math.max(1.25, r / this.vs);
    const scanR = Math.ceil(rV + 1);
    for (const side of [-1, 1]) {
      const cx = side === 1 ? ixR : this.NX - 1 - ixR;
      for (let dy = -scanR; dy <= scanR; dy++) {
        for (let dx = -scanR; dx <= scanR; dx++) {
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > rV + 0.5) continue;
          const tx = cx + dx;
          const ty = iyC + dy;
          if (!this.inBounds(tx, ty, 0)) continue;
          const izFace = isFront ? this.frontMostIZ(tx, ty) : this.rearMostIZ(tx, ty);
          if (izFace < 0) continue;
          if (d <= rV - 0.35) {
            this.set(tx, ty, izFace, lensKind);
            if (!recessDark) {
              const izPush = isFront ? Math.max(0, izFace - 1) : Math.min(this.NZ - 1, izFace + 1);
              this.set(tx, ty, izPush, lensKind);
            }
          } else if (d <= rV + 0.42) {
            this.set(tx, ty, izFace, recessDark ? 2 : 3);
          }
        }
      }
    }
  }

  public addFrontGrilleMask(halfW: number, y0: number, y1: number, kind: VK = 2): void {
    const ixMax = Math.min(this.NX - 1, this.toIX(halfW));
    const ixMin = this.NX - 1 - ixMax;
    const iy0 = Math.max(0, this.toIY(y0));
    const iy1 = Math.min(this.NY - 1, this.toIY(y1));
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const iz = this.frontMostIZ(ix, iy);
        if (iz >= 0) this.set(ix, iy, iz, kind);
      }
    }
  }

  public addRearPanelMask(halfW: number, y0: number, y1: number, kind: VK = 2): void {
    const ixMax = Math.min(this.NX - 1, this.toIX(halfW));
    const ixMin = this.NX - 1 - ixMax;
    const iy0 = Math.max(0, this.toIY(y0));
    const iy1 = Math.min(this.NY - 1, this.toIY(y1));
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const iz = this.rearMostIZ(ix, iy);
        if (iz >= 0) this.set(ix, iy, iz, kind);
      }
    }
  }

  /** Ровный боковой молдинг, прилегающий строго к внешнему контуру борта (не прыгает и не висит!) */
  public addSideTrim(y: number, z0: number, z1: number, kind: VK = 3, thickY = 1): void {
    const iyBase = this.toIY(y);
    const iz0 = Math.max(0, this.toIZ(z0));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(z1));
    for (let dy = 0; dy < thickY; dy++) {
      const iy = iyBase + dy;
      for (let iz = iz0; iz <= iz1; iz++) {
        const ixR = this.outerRightIX(iy, iz);
        if (ixR < 0) continue;
        if (this.fromIX(ixR) < this.halfW * 0.78) continue;
        const ixL = this.NX - 1 - ixR;
        this.set(ixR, iy, iz, kind);
        this.set(ixL, iy, iz, kind);
      }
    }
  }

  public addDoorHandle(y: number, zCenter: number): void {
    const iy = this.toIY(y);
    for (const dz of [-1, 0, 1]) {
      const iz = this.toIZ(zCenter) + dz;
      const ixR = this.outerRightIX(iy, iz);
      if (ixR < 0) continue;
      this.set(Math.min(this.NX - 1, ixR), iy, iz, 3);
      this.set(Math.max(0, this.NX - 1 - ixR), iy, iz, 3);
    }
  }

  /** Аккуратные хромированные зеркала на передних крыльях (сидят точно на поверхности крыла!) */
  public addFenderMirrors(absX: number, yHint: number, z: number): void {
    const ixR = this.toIX(absX);
    const iz = this.toIZ(z);
    // Находим реальную высоту крыла в этой точке, чтобы ножка не висела и не утопала!
    let topY = -1;
    for (let iy = this.toIY(yHint + 0.14); iy >= 0; iy--) {
      if (this.get(ixR, iy, iz) === 1 || this.get(ixR, iy, iz) === 2) {
        topY = iy;
        break;
      }
    }
    if (topY < 0) return;
    const ixL = this.NX - 1 - ixR;
    for (const cx of [ixR, ixL]) {
      this.set(cx, topY + 1, iz, 3);
      this.set(cx, topY + 2, iz, 3);
      this.set(cx, topY + 2, iz - 1, 2);
    }
  }

  /** Хромированный бампер с огибанием углов и клыками */
  public addBumper(isFront: boolean, y: number, halfW: number, guards = true): { zEdge: number } {
    const iy = this.toIY(y);
    const ixMax = Math.min(this.NX - 1, this.toIX(halfW));
    const ixMin = this.NX - 1 - ixMax;
    let zExt = isFront ? this.NZ : 0;
    for (let ix = ixMin; ix <= ixMax; ix++) {
      const iz = isFront ? this.frontMostIZ(ix, iy) : this.rearMostIZ(ix, iy);
      if (iz < 0) continue;
      if (isFront && iz < zExt) zExt = iz;
      if (!isFront && iz > zExt) zExt = iz;
    }
    if (zExt === this.NZ || zExt === 0) zExt = isFront ? 1 : this.NZ - 2;
    const zBar = isFront ? Math.max(0, zExt - 1) : Math.min(this.NZ - 1, zExt + 1);
    for (let ix = ixMin; ix <= ixMax; ix++) {
      this.set(ix, iy, zBar, 3);
      if (ix === ixMin || ix === ixMax) {
        const zWrap1 = isFront ? zBar + 1 : zBar - 1;
        const zWrap2 = isFront ? zBar + 2 : zBar - 2;
        this.set(ix, iy, zWrap1, 3);
        this.set(ix, iy, zWrap2, 3);
      }
    }
    if (guards) {
      const gx = this.toIX(halfW * 0.42);
      const gxL = this.NX - 1 - gx;
      this.set(gx, iy, zBar, 2);
      this.set(gx, iy + 1, zBar, 2);
      this.set(gxL, iy, zBar, 2);
      this.set(gxL, iy + 1, zBar, 2);
    }
    return { zEdge: this.fromIZ(zBar) + (isFront ? -this.vs * 0.5 : this.vs * 0.5) };
  }

  public addExhaust(x: number, y: number, twin = false): void {
    const iy = this.toIY(y);
    const xs = twin ? [x - this.vs * 1.3, x + this.vs * 1.3] : [x];
    for (const px of xs) {
      const ix = this.toIX(px);
      const izR = this.rearMostIZ(ix, iy + 2);
      const zEnd = izR >= 0 ? izR : this.NZ - 2;
      this.set(ix, iy, Math.min(this.NZ - 1, zEnd + 1), 3);
      this.set(ix, iy, Math.min(this.NZ - 1, zEnd), 3);
      this.set(ix, iy, Math.max(0, zEnd - 1), 2);
    }
  }
}

type VoxelWheelStyle = 'steel_classic' | 'spoke_5' | 'mesh_vintage' | 'rally_white';

function getVoxelWheelStyle(bodyStyle: CarBaseSpecs['bodyStyle']): VoxelWheelStyle {
  switch (bodyStyle) {
    case 'rx7_fc':
    case 'skyline_r32_gtr':
    case 'supra_a60':
    case 'mazda_rx3':
    case 'celica_lb':
      return 'spoke_5';
    case 'ae86_trueno':
    case 'silvia_s13':
    case 'chaser_gx61':
    case 'rx7_fb':
    case 'skyline_dr30':
    case 'datsun_240z':
    case 'hakosuka':
    case 'kenmeri_gtr':
    case 'toyota_2000gt':
    case 'bellett_gt':
    case 'cosmo_sport':
      return 'mesh_vintage';
    case 'galant_vr4':
    case 'datsun510':
    case 'bluebird_610':
      return 'rally_white';
    default:
      return 'steel_classic';
  }
}

const VOXEL_WHEEL_PATTERNS: Record<VoxelWheelStyle, string[]> = {
  steel_classic: [
    '.....TTTT.....',
    '...TTTTTTTT...',
    '..TTTTTTTTTT..',
    '.TTTRRRRRRTTT.',
    '.TTRSSSSSSRTT.',
    'TTRSDBBBBDSRTT',
    'TTRSBSHHSBSRTT',
    'TTRSBSHHSBSRTT',
    'TTRSDBBBBDSRTT',
    '.TTRSSSSSSRTT.',
    '.TTTRRRRRRTTT.',
    '..TTTTTTTTTT..',
    '...TTTTTTTT...',
    '.....TTTT.....',
  ],
  spoke_5: [
    '.....TTTT.....',
    '...TTTTTTTT...',
    '..TTTTTTTTTT..',
    '.TTSSSSSSSSTT.',
    '.TSDRDRRDRDST.',
    'TSDRDDDRRDDRST',
    'TSRRRRHHRRRRST',
    'TSDDDRHHRRDDST',
    'TSDRRDRRDRDRST',
    '.TSDDRDDDRDST.',
    '.TTSSSSSSSSTT.',
    '..TTTTTTTTTT..',
    '...TTTTTTTT...',
    '.....TTTT.....',
  ],
  mesh_vintage: [
    '.....TTTT.....',
    '...TTTTTTTT...',
    '..TTTTTTTTTT..',
    '.TTSSSSSSSSTT.',
    '.TSRDRDRDRDST.',
    'TSDRDRDRDRDRST',
    'TSRDRDHHDRDRST',
    'TSDRDRHHDRDRST',
    'TSRDRDRDRDRDST',
    '.TSDRDRDRDRST.',
    '.TTSSSSSSSSTT.',
    '..TTTTTTTTTT..',
    '...TTTTTTTT...',
    '.....TTTT.....',
  ],
  rally_white: [
    '.....TTTT.....',
    '...TTTTTTTT...',
    '..TTTTTTTTTT..',
    '.TTRRRRRRRRTTT',
    '.TRRDRDRDRDRT.',
    'TRRDDRDRDRDDRT',
    'TRRRRRHHRRRRRT',
    'TRRRRRHHRRRRRT',
    'TRRDDRDRDRDDRT',
    '.TRRDRDRDRDRT.',
    '.TTRRRRRRRRTTT',
    '..TTTTTTTTTT..',
    '...TTTTTTTT...',
    '.....TTTT.....',
  ],
};

/** Чёткое симметричное воксельное колесо 14×14 с 4 стилями дисков под эпоху и модель */
function buildVoxelWheel(
  rW: number,
  wW: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  darkMat: THREE.Material,
  chromeMat: THREE.Material,
  wheelStyle: VoxelWheelStyle = 'steel_classic',
): THREE.Group {
  const spin = new THREE.Group();
  const cleanPattern = VOXEL_WHEEL_PATTERNS[wheelStyle];
  const N = cleanPattern.length;
  const wvs = (rW * 2) / N;
  const c = (N - 1) * 0.5;

  const tireGeo = new THREE.BoxGeometry(wW, wvs, wvs);
  const rimGeo = new THREE.BoxGeometry(wW + wvs * 0.25, wvs, wvs);
  const dishGeo = new THREE.BoxGeometry(wW + wvs * 0.42, wvs, wvs);
  const hubGeo = new THREE.BoxGeometry(wW + wvs * 0.7, wvs, wvs);

  const mergeGroup = (coords: [number, number][], geo: THREE.BufferGeometry, mat: THREE.Material) => {
    if (coords.length === 0) return;
    const basePos = geo.attributes.position.array as Float32Array;
    const baseNorm = geo.attributes.normal.array as Float32Array;
    const baseIdx = geo.index!.array;
    const pos = new Float32Array(basePos.length * coords.length);
    const norm = new Float32Array(baseNorm.length * coords.length);
    const indices = new Uint32Array(baseIdx.length * coords.length);
    const vPer = basePos.length / 3;
    coords.forEach(([wy, wz], i) => {
      const pOff = i * basePos.length;
      for (let j = 0; j < basePos.length; j += 3) {
        pos[pOff + j] = basePos[j];
        pos[pOff + j + 1] = basePos[j + 1] + wy;
        pos[pOff + j + 2] = basePos[j + 2] + wz;
        norm[pOff + j] = baseNorm[j];
        norm[pOff + j + 1] = baseNorm[j + 1];
        norm[pOff + j + 2] = baseNorm[j + 2];
      }
      const iOff = i * baseIdx.length;
      const vOff = i * vPer;
      for (let j = 0; j < baseIdx.length; j++) indices[iOff + j] = baseIdx[j] + vOff;
    });
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    spin.add(mesh);
  };

  const tC: [number, number][] = [];
  const rC: [number, number][] = [];
  const sC: [number, number][] = [];
  const dC: [number, number][] = [];
  const hC: [number, number][] = [];

  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const ch = cleanPattern[row][col];
      if (ch === '.') continue;
      const wy = (c - row) * wvs;
      const wz = (col - c) * wvs;
      if (ch === 'T') tC.push([wy, wz]);
      else if (ch === 'R') rC.push([wy, wz]);
      else if (ch === 'S') sC.push([wy, wz]);
      else if (ch === 'D' || ch === 'B') dC.push([wy, wz]);
      else if (ch === 'H') hC.push([wy, wz]);
    }
  }
  mergeGroup(tC, tireGeo, tireMat);
  mergeGroup(rC, rimGeo, rimMat);
  mergeGroup(sC, dishGeo, chromeMat);
  mergeGroup(dC, rimGeo, darkMat);
  mergeGroup(hC, hubGeo, chromeMat);
  tireGeo.dispose();
  rimGeo.dispose();
  dishGeo.dispose();
  hubGeo.dispose();
  return spin;
}

/** Сборка всех 32 уникальных воксельных машин Японии по реальным пропорциям чертежей */
function sculptCarByStyle(g: VoxelCarGrid, car: CarBaseSpecs): {
  frontBumperY: number;
  rearBumperY: number;
  frontPlateY: number;
  rearPlateY: number;
  hasPickupBed?: boolean;
  bumperStyle: 'chrome' | 'integrated' | 'split_chrome';
  secondaryDefault: string;
} {
  const halfL = car.lengthM * 0.5;
  const halfW = car.widthM * 0.5;
  const halfWB = car.wheelbaseM * 0.5;
  const H = car.heightM;
  const rW = car.wheelRadiusM;
  const archR = rW * 1.13;
  let frontBumperY = 0.34;
  let rearBumperY = 0.36;
  let frontPlateY = 0.23;
  let rearPlateY = 0.56;
  let secondaryDefault = '#d8dce2';
  let hasPickupBed = false;
  let bumperStyle: 'chrome' | 'integrated' | 'split_chrome' = 'chrome';

  switch (car.bodyStyle) {
    case 'datsun_120': {
      // 1955 Datsun 120 Pickup (L=3.79, W=1.47, H=1.54, WB=2.20): настоящая полноразмерная кабина + сплошная рама под зазором!
      g.sculptLowerBody({
        zStart: -halfL + 0.05,
        zEnd: halfL - 0.05,
        deckCurve: [
          [-1.0, 0.72],
          [-0.86, 0.85],
          [-0.36, 0.89],
          [0.16, 0.86],
          [1.0, 0.85],
        ],
        botCurve: [
          [-1.0, 0.30],
          [-0.78, 0.26],
          [0.78, 0.26],
          [1.0, 0.31],
        ],
        widthCurve: [
          [-1.0, 0.86],
          [-0.80, 0.98],
          [-0.50, 1.0],
          [-0.12, 0.95],
          [0.24, 0.98],
          [0.92, 0.96],
          [1.0, 0.90],
        ],
        roundFenders: 0.075,
        tumblehomeTop: 0.05,
        rockerTuck: 0.04,
        noseRound: 0.07,
        hoodCrown: 0.03,
      });
      // Выпуклый классический капот 50-х с тонким хром-гребнем
      g.sculptLowerBody({
        zStart: -halfL + 0.14,
        zEnd: -0.68,
        deckCurve: [
          [-1.0, 0.84],
          [-0.70, 0.93],
          [-0.36, 0.95],
        ],
        botCurve: [
          [-1.0, 0.72],
          [-0.36, 0.78],
        ],
        widthCurve: [
          [-1.0, 0.42],
          [-0.36, 0.56],
        ],
        roundFenders: 0.04,
        tumblehomeTop: 0.04,
        noseRound: 0.06,
      });
      g.boxM(-0.02, 0.02, 0.94, 0.98, -halfL + 0.20, -0.72, 3);
      // Открытый грузовой кузов (сплошная тёмная стальная рама снизу y=0.26..0.44!)
      g.boxM(-halfW + 0.12, halfW - 0.12, 0.44, 0.98, 0.42, halfL - 0.14, 0);
      g.boxM(-halfW + 0.12, halfW - 0.12, 0.38, 0.44, 0.42, halfL - 0.14, 13);
      for (let i = -3; i <= 3; i++) {
        g.boxM(i * 0.14 - 0.02, i * 0.14 + 0.02, 0.44, 0.47, 0.44, halfL - 0.16, 2);
      }
      // Внутренние арки в грузовом кузове
      g.symBoxM(halfW - 0.34, halfW - 0.12, 0.44, 0.68, halfWB - 0.34, halfWB + 0.34, 1);
      // Стальные подножки между крыльями
      g.symBoxM(halfW * 0.94, halfW + 0.02, 0.27, 0.32, -0.74, 0.26, 2);
      // Деликатный технологический зазор МЕЖДУ кабиной и кузовом (НЕ режет раму снизу!)
      g.symBoxM(halfW * 0.72, halfW + 0.02, 0.44, 0.89, 0.34, 0.39, 0);
      g.boxM(-halfW * 0.72, halfW * 0.72, 0.44, 0.89, 0.34, 0.39, 2);
      // Высокая вертикальная хром-решётка (7 прутьев)
      g.addFrontGrilleMask(0.36, 0.38, 0.72, 2);
      for (let i = -3; i <= 3; i++) {
        g.boxM(i * 0.095 - 0.015, i * 0.095 + 0.015, 0.40, 0.70, -halfL + 0.05, -halfL + 0.11, 3);
      }
      g.boxM(-0.37, 0.37, 0.70, 0.74, -halfL + 0.05, -halfL + 0.11, 3);
      g.boxM(-0.37, 0.37, 0.36, 0.40, -halfL + 0.05, -halfL + 0.11, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      // Нормальная полноразмерная одноместная кабина (длина 1.02 м вместо узкой 0.62 м!)
      g.buildCabin({
        zFrontBase: -0.70,
        zFrontTop: -0.34,
        zRearTop: 0.28,
        zRearBase: 0.34,
        yBase: 0.87,
        yRoof: H - 0.06,
        crown: 0.075,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.78,
        isPickupCab: true,
        hasVentDivider: true,
        frontRound: 1.15,
      });
      g.addSymRoundLamp(halfW * 0.72, 0.56, 0.095, true, 5);
      g.addSymRoundLamp(halfW * 0.74, 0.50, 0.068, false, 6);
      g.addFenderMirrors(halfW * 0.72, 0.86, -1.24);
      g.addSideTrim(0.75, -1.32, 0.32, 3);
      g.addSideTrim(0.76, 0.40, halfL - 0.10, 3);
      g.addDoorHandle(0.75, 0.04);
      g.addExhaust(-0.36, 0.26, false);
      frontBumperY = 0.31;
      rearBumperY = 0.33;
      frontPlateY = 0.22;
      rearPlateY = 0.52;
      hasPickupBed = true;
      break;
    }

    case 'publica_p10': {
      // 1961 Toyota Publica P10 (L=3.52, W=1.415, H=1.38, WB=2.13): пропорциональный милый 2-дверный седан ранних 60-х
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.66],
          [-0.86, 0.78],
          [-0.38, 0.81],
          [0.44, 0.81],
          [0.86, 0.76],
          [1.0, 0.69],
        ],
        botCurve: [
          [-1.0, 0.27],
          [-0.78, 0.21],
          [0.78, 0.21],
          [1.0, 0.28],
        ],
        widthCurve: [
          [-1.0, 0.84],
          [-0.82, 0.96],
          [-0.42, 1.0],
          [0.45, 0.99],
          [0.84, 0.94],
          [1.0, 0.82],
        ],
        roundFenders: 0.055,
        tumblehomeTop: 0.038,
        rockerTuck: 0.038,
        noseRound: 0.06,
        hoodCrown: 0.025,
      });
      g.addFrontGrilleMask(0.42, 0.40, 0.56, 2);
      g.boxM(-0.40, 0.40, 0.46, 0.50, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-0.04, 0.04, 0.44, 0.52, -halfL + 0.02, -halfL + 0.08, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.26);
      g.carveArch(halfWB, archR, rW, halfW - 0.26);
      g.buildCabin({
        zFrontBase: -0.62,
        zFrontTop: -0.24,
        zRearTop: 0.76,
        zRearBase: 1.18,
        yBase: 0.80,
        yRoof: H - 0.05,
        crown: 0.065,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.77,
        pillarBZn: 0.22,
        pillarCThick: 0.12,
        hasVentDivider: true,
        frontRound: 1.15,
        rearRound: 1.15,
      });
      g.addSymRoundLamp(halfW * 0.68, 0.56, 0.088, true, 5);
      g.addSymRoundLamp(halfW * 0.68, 0.54, 0.068, false, 6);
      g.addFenderMirrors(halfW * 0.70, 0.79, -1.04);
      g.addSideTrim(0.68, -halfL + 0.14, halfL - 0.14, 3);
      g.addDoorHandle(0.71, 0.10);
      g.addExhaust(-0.30, 0.22, false);
      frontBumperY = 0.29;
      rearBumperY = 0.30;
      frontPlateY = 0.20;
      rearPlateY = 0.50;
      break;
    }

    case 'sports800': {
      // 1965 Toyota Sports 800 (L=3.58, W=1.465, H=1.175, WB=2.00): ультранизкий обтекаемый тарга-фастбек
      secondaryDefault = '#d8dce2';
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.52],
          [-0.84, 0.68],
          [-0.28, 0.73],
          [0.35, 0.74],
          [0.82, 0.68],
          [1.0, 0.55],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.78, 0.19],
          [0.78, 0.19],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.76],
          [-0.78, 0.94],
          [-0.45, 1.0],
          [0.38, 0.98],
          [0.80, 0.88],
          [1.0, 0.72],
        ],
        roundFenders: 0.075,
        tumblehomeTop: 0.055,
        rockerTuck: 0.045,
        noseRound: 0.08,
        hoodCrown: 0.03,
      });
      g.addFrontGrilleMask(0.32, 0.31, 0.42, 2);
      g.boxM(-0.28, 0.28, 0.35, 0.38, -halfL + 0.03, -halfL + 0.09, 3);
      g.addSideTrim(0.56, -0.78, -0.58, 2, 2);
      g.carveArch(-halfWB, archR, rW, halfW - 0.26);
      g.carveArch(halfWB, archR, rW, halfW - 0.26);
      g.buildCabin({
        zFrontBase: -0.44,
        zFrontTop: -0.02,
        zRearTop: 0.44,
        zRearBase: 1.32,
        yBase: 0.72,
        yRoof: H - 0.04,
        crown: 0.05,
        baseHalfW: halfW * 0.86,
        topHalfW: halfW * 0.70,
        roofKind: 12,
        pillarKind: 12,
        pillarCThick: 0.09,
        isTarga: true,
        frontRound: 1.15,
        rearRound: 1.25,
      });
      g.addSymRoundLamp(halfW * 0.64, 0.50, 0.085, true, 5);
      g.addSymRoundLamp(halfW * 0.56, 0.48, 0.068, false, 6);
      g.addFenderMirrors(halfW * 0.66, 0.70, -1.04);
      g.addSideTrim(0.60, -0.52, 0.62, 3);
      g.addDoorHandle(0.63, 0.14);
      g.addExhaust(-0.28, 0.20, false);
      frontBumperY = 0.26;
      rearBumperY = 0.27;
      frontPlateY = 0.19;
      rearPlateY = 0.45;
      break;
    }

    case 'ke10': {
      // 1966 Toyota Corolla KE10 (L=3.845, W=1.485, H=1.38, WB=2.285): аккуратный 3-объёмный седан
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.73],
          [-0.90, 0.81],
          [-0.36, 0.83],
          [0.54, 0.83],
          [0.92, 0.80],
          [1.0, 0.74],
        ],
        botCurve: [
          [-1.0, 0.26],
          [-0.82, 0.20],
          [0.82, 0.20],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.92],
          [-0.86, 0.99],
          [0.86, 0.99],
          [1.0, 0.90],
        ],
        roundFenders: 0.03,
        tumblehomeTop: 0.028,
        rockerTuck: 0.035,
        noseRound: 0.035,
      });
      g.addFrontGrilleMask(halfW * 0.88, 0.42, 0.64, 2);
      g.boxM(-0.36, 0.36, 0.51, 0.55, -halfL + 0.03, -halfL + 0.08, 3);
      g.boxM(-0.05, 0.05, 0.49, 0.57, -halfL + 0.02, -halfL + 0.07, 3);
      g.symBoxM(halfW * 0.54, halfW * 0.84, 0.42, 0.64, -halfL + 0.03, -halfL + 0.07, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.62,
        zFrontTop: -0.22,
        zRearTop: 0.88,
        zRearBase: 1.32,
        yBase: 0.82,
        yRoof: H - 0.04,
        crown: 0.042,
        baseHalfW: halfW * 0.92,
        topHalfW: halfW * 0.81,
        pillarBZn: 0.24,
        pillarCThick: 0.13,
        hasVentDivider: true,
      });
      g.addSymRoundLamp(halfW * 0.69, 0.53, 0.085, true, 5);
      g.symBoxM(halfW * 0.44, halfW * 0.84, 0.48, 0.62, halfL - 0.06, halfL, 3);
      g.symBoxM(halfW * 0.48, halfW * 0.80, 0.51, 0.59, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.48, halfW * 0.56, 0.51, 0.59, halfL - 0.05, halfL, 8);
      g.addFenderMirrors(halfW * 0.74, 0.82, -1.22);
      g.addSideTrim(0.71, -halfL + 0.08, halfL - 0.08, 3);
      g.addDoorHandle(0.74, 0.14);
      g.addExhaust(-0.34, 0.22, false);
      frontBumperY = 0.30;
      rearBumperY = 0.32;
      frontPlateY = 0.21;
      rearPlateY = 0.54;
      break;
    }

    case 'datsun510': {
      // 1968 Datsun 510 (L=4.12, W=1.56, H=1.40, WB=2.42): клин-седан, Supersonic Line, 4 фары, жабры C-стойки
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.75],
          [-0.90, 0.82],
          [-0.36, 0.84],
          [0.54, 0.85],
          [0.92, 0.81],
          [1.0, 0.76],
        ],
        botCurve: [
          [-1.0, 0.26],
          [-0.84, 0.20],
          [0.84, 0.20],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.94],
          [-0.88, 1.0],
          [0.88, 1.0],
          [1.0, 0.94],
        ],
        roundFenders: 0.02,
        tumblehomeTop: 0.025,
        rockerTuck: 0.032,
        browRake: 0.07,
        noseRound: 0.02,
      });
      g.addSideTrim(0.24, -0.82, 0.82, 2, 2);
      g.addFrontGrilleMask(halfW * 0.90, 0.42, 0.66, 2);
      g.boxM(-0.025, 0.025, 0.42, 0.66, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-0.06, 0.06, 0.50, 0.58, -halfL + 0.02, -halfL + 0.07, 9);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.64, 0.68, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.40, 0.44, -halfL + 0.03, -halfL + 0.09, 3);
      g.addRearPanelMask(halfW * 0.90, 0.46, 0.66, 2);
      g.symBoxM(halfW * 0.34, halfW * 0.84, 0.49, 0.62, halfL - 0.06, halfL, 3);
      g.symBoxM(halfW * 0.38, halfW * 0.80, 0.52, 0.60, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.38, halfW * 0.48, 0.52, 0.60, halfL - 0.05, halfL, 8);
      g.symBoxM(halfW * 0.72, halfW * 0.80, 0.52, 0.60, halfL - 0.05, halfL, 7);
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.64,
        zFrontTop: -0.22,
        zRearTop: 0.90,
        zRearBase: 1.38,
        yBase: 0.83,
        yRoof: H - 0.04,
        crown: 0.038,
        baseHalfW: halfW * 0.93,
        topHalfW: halfW * 0.82,
        pillarBZn: 0.28,
        pillarCThick: 0.20,
        hasVentDivider: true,
        hasCPillarVent: true,
      });
      g.addSymRoundLamp(halfW * 0.76, 0.54, 0.072, true, 5);
      g.addSymRoundLamp(halfW * 0.51, 0.54, 0.072, true, 5);
      g.addFenderMirrors(halfW * 0.76, 0.83, -1.38);
      g.addSideTrim(0.73, -halfL + 0.06, halfL - 0.06, 3);
      g.addDoorHandle(0.76, 0.16);
      g.addDoorHandle(0.76, 0.82);
      g.addExhaust(-0.38, 0.23, false);
      frontBumperY = 0.32;
      rearBumperY = 0.34;
      frontPlateY = 0.22;
      rearPlateY = 0.56;
      break;
    }

    case 'subaru_360': {
      // 1958 Subaru 360 (L=2.99, W=1.30, H=1.38, WB=1.80): настоящий округлый «жучок» с большим куполом, НЕ пирамидка!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.54],
          [-0.82, 0.72],
          [-0.45, 0.79],
          [0.45, 0.79],
          [0.84, 0.71],
          [1.0, 0.54],
        ],
        botCurve: [
          [-1.0, 0.25],
          [-0.74, 0.20],
          [0.74, 0.20],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.76],
          [-0.74, 0.96],
          [-0.30, 1.0],
          [0.35, 1.0],
          [0.78, 0.92],
          [1.0, 0.72],
        ],
        roundFenders: 0.08,
        tumblehomeTop: 0.055,
        rockerTuck: 0.04,
        noseRound: 0.10,
        hoodCrown: 0.04,
      });
      g.addFrontGrilleMask(0.28, 0.34, 0.44, 2);
      g.boxM(-0.34, 0.34, 0.37, 0.41, -halfL + 0.03, -halfL + 0.09, 3);
      // Жабры охлаждения заднего мотора (RR)
      g.addSideTrim(0.64, halfL - 0.74, halfL - 0.40, 2);
      g.addSideTrim(0.56, halfL - 0.70, halfL - 0.40, 2);
      g.addRearPanelMask(0.26, 0.52, 0.62, 2);
      g.carveArch(-halfWB, archR, rW, halfW - 0.21);
      g.carveArch(halfWB, archR, rW, halfW - 0.21);
      // Огромный округлый «пузырь» крыши — ровно как у реального Subaru 360 Ladybug!
      g.buildCabin({
        zFrontBase: -0.78,
        zFrontTop: -0.30,
        zRearTop: 0.58,
        zRearBase: 1.12,
        yBase: 0.77,
        yRoof: H - 0.12,
        crown: 0.13,
        baseHalfW: halfW * 0.93,
        topHalfW: halfW * 0.79,
        pillarBZn: 0.18,
        pillarCThick: 0.11,
        frontRound: 1.45,
        rearRound: 1.45,
      });
      g.addSymRoundLamp(halfW * 0.64, 0.54, 0.088, true, 5);
      g.addSymRoundLamp(halfW * 0.62, 0.48, 0.056, false, 6);
      g.addFenderMirrors(halfW * 0.66, 0.72, -0.92);
      g.addSideTrim(0.60, -halfL + 0.22, halfL - 0.22, 3);
      g.addDoorHandle(0.65, 0.04);
      g.addExhaust(-0.22, 0.22, false);
      frontBumperY = 0.26;
      rearBumperY = 0.28;
      frontPlateY = 0.18;
      rearPlateY = 0.42;
      break;
    }

    case 'crown_rs': {
      // 1955 Toyota Crown RS (L=4.285, W=1.68, H=1.525, WB=2.53): широкий представительный седан 50-х с «улыбкой»
      g.sculptLowerBody({
        zStart: -halfL + 0.05,
        zEnd: halfL - 0.05,
        deckCurve: [
          [-1.0, 0.76],
          [-0.86, 0.87],
          [-0.36, 0.90],
          [0.54, 0.90],
          [0.92, 0.86],
          [1.0, 0.76],
        ],
        botCurve: [
          [-1.0, 0.30],
          [-0.82, 0.23],
          [0.82, 0.23],
          [1.0, 0.31],
        ],
        widthCurve: [
          [-1.0, 0.88],
          [-0.84, 0.98],
          [0.84, 0.99],
          [1.0, 0.88],
        ],
        roundFenders: 0.07,
        tumblehomeTop: 0.048,
        rockerTuck: 0.04,
        noseRound: 0.07,
        hoodCrown: 0.03,
      });
      g.addFrontGrilleMask(0.56, 0.40, 0.62, 2);
      g.boxM(-0.56, 0.56, 0.48, 0.53, -halfL + 0.04, -halfL + 0.10, 3);
      for (let i = -4; i <= 4; i++) {
        g.boxM(i * 0.115 - 0.015, i * 0.115 + 0.015, 0.41, 0.61, -halfL + 0.04, -halfL + 0.10, 3);
      }
      g.boxM(-0.57, 0.57, 0.60, 0.64, -halfL + 0.04, -halfL + 0.10, 3);
      g.boxM(-0.57, 0.57, 0.38, 0.42, -halfL + 0.04, -halfL + 0.10, 3);
      g.symBoxM(halfW * 0.78, halfW * 0.90, 0.84, 0.93, halfL - 0.92, halfL - 0.10, 1);
      g.symBoxM(halfW * 0.80, halfW * 0.88, 0.93, 0.96, halfL - 0.88, halfL - 0.12, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.30);
      g.carveArch(halfWB, archR, rW, halfW - 0.30);
      g.buildCabin({
        zFrontBase: -0.68,
        zFrontTop: -0.26,
        zRearTop: 0.96,
        zRearBase: 1.44,
        yBase: 0.89,
        yRoof: H - 0.06,
        crown: 0.07,
        baseHalfW: halfW * 0.91,
        topHalfW: halfW * 0.80,
        pillarBZn: 0.28,
        pillarCThick: 0.16,
        hasVentDivider: true,
        frontRound: 1.15,
      });
      g.addSymRoundLamp(halfW * 0.74, 0.60, 0.095, true, 5);
      g.addSymRoundLamp(halfW * 0.76, 0.56, 0.068, false, 6);
      g.addFenderMirrors(halfW * 0.74, 0.88, -1.36);
      g.addSideTrim(0.76, -halfL + 0.16, halfL - 0.16, 3);
      g.addDoorHandle(0.80, 0.14);
      g.addDoorHandle(0.80, 0.82);
      g.addExhaust(-0.40, 0.25, false);
      frontBumperY = 0.33;
      rearBumperY = 0.35;
      frontPlateY = 0.23;
      rearPlateY = 0.56;
      break;
    }

    case 'bluebird_310': {
      // 1959 Datsun Bluebird 310 (L=3.86, W=1.495, H=1.48, WB=2.28): высокий компактный седан 50-х
      g.sculptLowerBody({
        zStart: -halfL + 0.05,
        zEnd: halfL - 0.05,
        deckCurve: [
          [-1.0, 0.72],
          [-0.86, 0.83],
          [-0.36, 0.86],
          [0.54, 0.86],
          [0.92, 0.82],
          [1.0, 0.72],
        ],
        botCurve: [
          [-1.0, 0.28],
          [-0.80, 0.22],
          [0.80, 0.22],
          [1.0, 0.29],
        ],
        widthCurve: [
          [-1.0, 0.88],
          [-0.82, 0.98],
          [0.82, 0.98],
          [1.0, 0.88],
        ],
        roundFenders: 0.055,
        tumblehomeTop: 0.042,
        rockerTuck: 0.035,
        noseRound: 0.06,
        hoodCrown: 0.025,
      });
      g.addFrontGrilleMask(0.46, 0.42, 0.60, 2);
      g.boxM(-0.44, 0.44, 0.46, 0.50, -halfL + 0.04, -halfL + 0.10, 3);
      g.boxM(-0.44, 0.44, 0.54, 0.58, -halfL + 0.04, -halfL + 0.10, 3);
      g.boxM(-0.04, 0.04, 0.47, 0.57, -halfL + 0.03, -halfL + 0.08, 9);
      g.symBoxM(halfW * 0.72, halfW * 0.86, 0.46, 0.72, halfL - 0.07, halfL, 3);
      g.symBoxM(halfW * 0.75, halfW * 0.83, 0.49, 0.69, halfL - 0.06, halfL, 6);
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.60,
        zFrontTop: -0.22,
        zRearTop: 0.86,
        zRearBase: 1.30,
        yBase: 0.85,
        yRoof: H - 0.06,
        crown: 0.06,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.80,
        pillarBZn: 0.26,
        pillarCThick: 0.14,
        hasVentDivider: true,
        frontRound: 1.12,
      });
      g.addSymRoundLamp(halfW * 0.74, 0.56, 0.090, true, 5);
      g.addFenderMirrors(halfW * 0.72, 0.85, -1.24);
      g.addSideTrim(0.73, -halfL + 0.14, halfL - 0.14, 3);
      g.addDoorHandle(0.76, 0.14);
      g.addDoorHandle(0.76, 0.76);
      g.addExhaust(-0.34, 0.24, false);
      frontBumperY = 0.31;
      rearBumperY = 0.32;
      frontPlateY = 0.22;
      rearPlateY = 0.54;
      break;
    }

    case 'honda_s600': {
      // 1964 Honda S600 (L=3.30, W=1.40, H=1.20, WB=2.00): пропорциональный открытый родстер
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.62],
          [-0.84, 0.73],
          [-0.24, 0.76],
          [0.38, 0.76],
          [0.90, 0.72],
          [1.0, 0.64],
        ],
        botCurve: [
          [-1.0, 0.25],
          [-0.78, 0.19],
          [0.78, 0.19],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.84],
          [-0.82, 0.98],
          [-0.45, 1.0],
          [0.45, 0.99],
          [0.86, 0.92],
          [1.0, 0.82],
        ],
        roundFenders: 0.055,
        tumblehomeTop: 0.038,
        rockerTuck: 0.038,
        noseRound: 0.06,
      });
      g.boxM(-halfW + 0.13, halfW - 0.13, 0.42, 0.84, -0.36, 0.74, 0);
      g.boxM(-halfW + 0.13, halfW - 0.13, 0.36, 0.42, -0.36, 0.74, 13);
      g.boxM(-halfW + 0.15, halfW - 0.15, 0.56, 0.74, -0.46, -0.26, 2);
      g.boxM(0.22, 0.38, 0.66, 0.84, -0.26, -0.20, 2);
      g.symBoxM(0.14, 0.46, 0.42, 0.52, 0.04, 0.46, 13);
      g.symBoxM(0.14, 0.46, 0.48, 0.88, 0.40, 0.54, 13);
      g.boxM(-halfW + 0.15, halfW - 0.15, 0.74, 0.84, 0.66, 0.86, 2);
      const yWB = 0.76;
      const yWT = H - 0.03;
      const wh = yWT - yWB;
      for (let iy = g.toIY(yWB); iy <= g.toIY(yWT); iy++) {
        const y = g.fromIY(iy);
        const t = Math.max(0, Math.min(1, (y - yWB) / wh));
        const z = -0.38 + 0.28 * t;
        const hw = halfW * 0.88 - 0.06 * t;
        g.boxM(-hw, hw, y - 0.015, y + 0.015, z - 0.015, z + 0.015, t > 0.90 ? 3 : 4);
        g.symBoxM(hw - 0.03, hw + 0.015, y - 0.015, y + 0.015, z - 0.018, z + 0.018, 3);
      }
      g.addFrontGrilleMask(0.38, 0.35, 0.50, 2);
      g.boxM(-0.37, 0.37, 0.41, 0.45, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-0.04, 0.04, 0.39, 0.47, -halfL + 0.02, -halfL + 0.08, 9);
      g.carveArch(-halfWB, archR, rW, halfW - 0.24);
      g.carveArch(halfWB, archR, rW, halfW - 0.24);
      g.addSymRoundLamp(halfW * 0.68, 0.52, 0.088, true, 5);
      g.addSymRoundLamp(halfW * 0.66, 0.48, 0.066, false, 6);
      g.addFenderMirrors(halfW * 0.68, 0.74, -1.04);
      g.addSideTrim(0.64, -halfL + 0.12, halfL - 0.12, 3);
      g.addDoorHandle(0.67, 0.18);
      g.addExhaust(-0.28, 0.22, false);
      frontBumperY = 0.27;
      rearBumperY = 0.29;
      frontPlateY = 0.19;
      rearPlateY = 0.46;
      break;
    }

    case 'bellett_gt': {
      // 1964 Isuzu Bellett 1600 GT (L=4.03, W=1.495, H=1.39, WB=2.35): матово-чёрный капот и квадро-фары
      secondaryDefault = '#1e2228';
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.68],
          [-0.86, 0.78],
          [-0.32, 0.82],
          [0.50, 0.82],
          [0.88, 0.78],
          [1.0, 0.69],
        ],
        botCurve: [
          [-1.0, 0.26],
          [-0.80, 0.20],
          [0.80, 0.20],
          [1.0, 0.27],
        ],
        widthCurve: [
          [-1.0, 0.88],
          [-0.84, 0.99],
          [0.84, 0.98],
          [1.0, 0.88],
        ],
        roundFenders: 0.045,
        tumblehomeTop: 0.035,
        rockerTuck: 0.035,
        noseRound: 0.05,
        hoodCrown: 0.02,
      });
      for (let iz = g.toIZ(-halfL + 0.18); iz <= g.toIZ(-0.56); iz++) {
        for (let ix = g.toIX(-halfW * 0.64); ix <= g.toIX(halfW * 0.64); ix++) {
          for (let iy = g.NY - 1; iy >= 0; iy--) {
            if (g.get(ix, iy, iz) === 1) {
              g.set(ix, iy, iz, 2);
              break;
            }
          }
        }
      }
      g.addFrontGrilleMask(halfW * 0.88, 0.42, 0.62, 2);
      g.boxM(-0.32, 0.32, 0.50, 0.54, -halfL + 0.03, -halfL + 0.09, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.58,
        zFrontTop: -0.14,
        zRearTop: 0.78,
        zRearBase: 1.36,
        yBase: 0.81,
        yRoof: H - 0.04,
        crown: 0.045,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.78,
        pillarBZn: 0.28,
        pillarCThick: 0.16,
      });
      g.addSymRoundLamp(halfW * 0.74, 0.52, 0.072, true, 5);
      g.addSymRoundLamp(halfW * 0.48, 0.52, 0.072, true, 5);
      g.addSymRoundLamp(halfW * 0.70, 0.52, 0.056, false, 6);
      g.addSymRoundLamp(halfW * 0.48, 0.52, 0.056, false, 6);
      g.addFenderMirrors(halfW * 0.72, 0.80, -1.28);
      g.addSideTrim(0.69, -halfL + 0.10, halfL - 0.10, 3);
      g.addDoorHandle(0.72, 0.16);
      g.addExhaust(-0.34, 0.22, true);
      frontBumperY = 0.29;
      rearBumperY = 0.31;
      frontPlateY = 0.20;
      rearPlateY = 0.52;
      break;
    }

    case 'skyline_s54': {
      // 1965 Prince Skyline 2000GT-B (L=4.235, W=1.495, H=1.425, WB=2.59): длинный нос, просторный седан, красная полоса GT-B
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.72],
          [-0.88, 0.82],
          [-0.24, 0.85],
          [0.54, 0.85],
          [0.92, 0.81],
          [1.0, 0.73],
        ],
        botCurve: [
          [-1.0, 0.26],
          [-0.82, 0.20],
          [0.82, 0.20],
          [1.0, 0.27],
        ],
        widthCurve: [
          [-1.0, 0.90],
          [-0.86, 0.99],
          [0.86, 0.99],
          [1.0, 0.90],
        ],
        roundFenders: 0.035,
        tumblehomeTop: 0.03,
        rockerTuck: 0.035,
        noseRound: 0.04,
        hoodCrown: 0.015,
      });
      g.addFrontGrilleMask(halfW * 0.90, 0.42, 0.64, 2);
      for (let i = 0; i < 3; i++) {
        g.boxM(-0.30, 0.30, 0.45 + i * 0.07, 0.48 + i * 0.07, -halfL + 0.03, -halfL + 0.09, 3);
      }
      g.boxM(-0.04, 0.04, 0.49, 0.58, -halfL + 0.02, -halfL + 0.08, 9);
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.52,
        zFrontTop: -0.08,
        zRearTop: 0.94,
        zRearBase: 1.40,
        yBase: 0.84,
        yRoof: H - 0.04,
        crown: 0.042,
        baseHalfW: halfW * 0.91,
        topHalfW: halfW * 0.80,
        pillarBZn: 0.36,
        pillarCThick: 0.14,
        hasVentDivider: true,
      });
      g.addSymRoundLamp(halfW * 0.74, 0.53, 0.072, true, 5);
      g.addSymRoundLamp(halfW * 0.49, 0.53, 0.072, true, 5);
      g.addSymRoundLamp(halfW * 0.72, 0.53, 0.060, false, 6);
      g.addSymRoundLamp(halfW * 0.49, 0.53, 0.060, false, 6);
      g.addFenderMirrors(halfW * 0.72, 0.83, -1.44);
      g.addSideTrim(0.68, -halfL + 0.08, halfL - 0.08, 9, 1);
      g.addSideTrim(0.73, -halfL + 0.08, halfL - 0.08, 3);
      g.addDoorHandle(0.76, 0.24);
      g.addDoorHandle(0.76, 0.86);
      g.addExhaust(-0.34, 0.22, true);
      frontBumperY = 0.30;
      rearBumperY = 0.32;
      frontPlateY = 0.21;
      rearPlateY = 0.53;
      break;
    }

    case 'cosmo_sport': {
      // 1967 Mazda Cosmo Sport (L=4.14, W=1.595, H=1.165, WB=2.20): ультранизкий космолёт с острым носом
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.48],
          [-0.82, 0.66],
          [-0.26, 0.72],
          [0.36, 0.73],
          [0.84, 0.68],
          [1.0, 0.56],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.78, 0.18],
          [0.78, 0.18],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.80],
          [-0.80, 0.96],
          [-0.45, 1.0],
          [0.45, 0.99],
          [0.84, 0.90],
          [1.0, 0.78],
        ],
        roundFenders: 0.075,
        tumblehomeTop: 0.055,
        rockerTuck: 0.045,
        browRake: 0.085,
        noseRound: 0.09,
        hoodCrown: 0.025,
      });
      g.addFrontGrilleMask(halfW * 0.68, 0.27, 0.39, 2);
      g.boxM(-halfW * 0.66, halfW * 0.66, 0.32, 0.35, -halfL + 0.04, -halfL + 0.10, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      g.buildCabin({
        zFrontBase: -0.44,
        zFrontTop: 0.00,
        zRearTop: 0.58,
        zRearBase: 1.12,
        yBase: 0.71,
        yRoof: H - 0.04,
        crown: 0.04,
        baseHalfW: halfW * 0.84,
        topHalfW: halfW * 0.69,
        pillarCThick: 0.10,
        frontRound: 1.15,
        rearRound: 1.2,
      });
      g.addSymRoundLamp(halfW * 0.68, 0.49, 0.088, true, 5);
      g.addSymRoundLamp(halfW * 0.66, 0.48, 0.068, false, 6);
      g.addSymRoundLamp(halfW * 0.42, 0.48, 0.068, false, 6);
      g.addFenderMirrors(halfW * 0.70, 0.68, -1.24);
      g.addSideTrim(0.57, -halfL + 0.20, halfL - 0.16, 3);
      g.addDoorHandle(0.62, 0.20);
      g.addExhaust(-0.34, 0.21, true);
      frontBumperY = 0.25;
      rearBumperY = 0.26;
      frontPlateY = 0.17;
      rearPlateY = 0.46;
      break;
    }

    case 'toyota_2000gt': {
      // 1967 Toyota 2000GT (L=4.175, W=1.60, H=1.16, WB=2.33): длинноносый GT-фастбек, T-решётка, жабры, центральный двойной выхлоп
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.50],
          [-0.84, 0.66],
          [-0.16, 0.73],
          [0.44, 0.73],
          [0.86, 0.69],
          [1.0, 0.58],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.80, 0.18],
          [0.80, 0.18],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.76],
          [-0.78, 0.96],
          [-0.42, 1.0],
          [0.36, 0.98],
          [0.82, 0.90],
          [1.0, 0.78],
        ],
        roundFenders: 0.075,
        tumblehomeTop: 0.055,
        rockerTuck: 0.04,
        noseRound: 0.10,
        hoodCrown: 0.03,
      });
      g.addFrontGrilleMask(halfW * 0.42, 0.29, 0.42, 2);
      g.boxM(-halfW * 0.42, halfW * 0.42, 0.39, 0.43, -halfL + 0.04, -halfL + 0.10, 3);
      g.symBoxM(halfW * 0.52, halfW * 0.72, 0.42, 0.49, -halfL + 0.06, -halfL + 0.16, 7);
      g.addSideTrim(0.56, -0.78, -0.52, 3);
      g.addSideTrim(0.50, -0.76, -0.52, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      g.buildCabin({
        zFrontBase: -0.22,
        zFrontTop: 0.18,
        zRearTop: 0.62,
        zRearBase: 1.56,
        yBase: 0.72,
        yRoof: H - 0.04,
        crown: 0.045,
        baseHalfW: halfW * 0.85,
        topHalfW: halfW * 0.68,
        pillarCThick: 0.10,
        rearRound: 1.25,
      });
      g.addSymRoundLamp(halfW * 0.54, 0.42, 0.072, true, 5, true);
      g.addSymRoundLamp(halfW * 0.62, 0.48, 0.068, false, 6);
      g.addSymRoundLamp(halfW * 0.40, 0.48, 0.068, false, 6);
      g.addFenderMirrors(halfW * 0.66, 0.69, -1.36);
      g.addSideTrim(0.59, -0.44, 0.72, 3);
      g.addDoorHandle(0.64, 0.34);
      g.addExhaust(0.0, 0.21, true);
      frontBumperY = 0.29;
      rearBumperY = 0.28;
      frontPlateY = 0.20;
      rearPlateY = 0.48;
      bumperStyle = 'split_chrome';
      break;
    }

    case 'hilux_68': {
      // 1968 Toyota Hilux RN10 (L=4.215, W=1.58, H=1.565, WB=2.54): полноценная кабина 1.14 м + сплошная рама под зазором!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.79],
          [-0.90, 0.86],
          [-0.30, 0.88],
          [0.18, 0.86],
          [1.0, 0.86],
        ],
        botCurve: [
          [-1.0, 0.30],
          [-0.82, 0.25],
          [0.82, 0.25],
          [1.0, 0.30],
        ],
        widthCurve: [
          [-1.0, 0.94],
          [-0.88, 1.0],
          [0.88, 1.0],
          [1.0, 0.94],
        ],
        roundFenders: 0.02,
        tumblehomeTop: 0.025,
        rockerTuck: 0.03,
        noseRound: 0.02,
      });
      // Открытый грузовой кузов со сплошной стальной рамой снизу (y=0.25..0.44)!
      g.boxM(-halfW + 0.12, halfW - 0.12, 0.44, 0.98, 0.48, halfL - 0.14, 0);
      g.boxM(-halfW + 0.12, halfW - 0.12, 0.38, 0.44, 0.48, halfL - 0.14, 13);
      for (let i = -3; i <= 3; i++) {
        g.boxM(i * 0.15 - 0.02, i * 0.15 + 0.02, 0.44, 0.47, 0.50, halfL - 0.16, 2);
      }
      g.symBoxM(halfW - 0.34, halfW - 0.12, 0.44, 0.70, halfWB - 0.36, halfWB + 0.36, 1);
      // Реалистичный шов между кабиной и кузовом (НЕ режет стальную раму внизу!)
      g.symBoxM(halfW * 0.74, halfW + 0.02, 0.44, 0.90, 0.39, 0.44, 0);
      g.boxM(-halfW * 0.74, halfW * 0.74, 0.44, 0.90, 0.39, 0.44, 2);
      g.addFrontGrilleMask(halfW * 0.90, 0.44, 0.68, 2);
      g.boxM(-0.32, 0.32, 0.50, 0.54, -halfL + 0.04, -halfL + 0.10, 3);
      g.boxM(-0.32, 0.32, 0.58, 0.62, -halfL + 0.04, -halfL + 0.10, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      // Полноразмерная кабина Hilux RN10 (длина 1.10 м!)
      g.buildCabin({
        zFrontBase: -0.72,
        zFrontTop: -0.34,
        zRearTop: 0.30,
        zRearBase: 0.38,
        yBase: 0.87,
        yRoof: H - 0.05,
        crown: 0.04,
        baseHalfW: halfW * 0.92,
        topHalfW: halfW * 0.82,
        isPickupCab: true,
        hasVentDivider: true,
      });
      g.addSymRoundLamp(halfW * 0.76, 0.56, 0.074, true, 5);
      g.addSymRoundLamp(halfW * 0.51, 0.56, 0.074, true, 5);
      g.addSymRoundLamp(halfW * 0.76, 0.54, 0.064, false, 6);
      g.addFenderMirrors(halfW * 0.76, 0.87, -1.42);
      g.addSideTrim(0.76, -halfL + 0.08, 0.36, 3);
      g.addSideTrim(0.76, 0.46, halfL - 0.08, 3);
      g.addDoorHandle(0.76, 0.08);
      g.addExhaust(-0.40, 0.25, false);
      frontBumperY = 0.32;
      rearBumperY = 0.34;
      frontPlateY = 0.23;
      rearPlateY = 0.54;
      hasPickupBed = true;
      break;
    }

    case 'datsun_240z': {
      // 1969 Datsun 240Z (L=4.115, W=1.63, H=1.285, WB=2.305): длинный капот, глубокие ниши фар, фастбек, дактейл
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.56],
          [-0.84, 0.72],
          [-0.20, 0.77],
          [0.44, 0.78],
          [0.88, 0.74],
          [1.0, 0.64],
        ],
        botCurve: [
          [-1.0, 0.25],
          [-0.80, 0.19],
          [0.80, 0.19],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.84],
          [-0.82, 0.98],
          [-0.44, 1.0],
          [0.44, 1.0],
          [0.86, 0.92],
          [1.0, 0.84],
        ],
        roundFenders: 0.055,
        tumblehomeTop: 0.042,
        rockerTuck: 0.038,
        browRake: 0.06,
        noseRound: 0.07,
        hoodCrown: 0.025,
      });
      g.boxM(-0.34, 0.34, 0.75, 0.81, -halfL + 0.34, -0.28, 1);
      g.addFrontGrilleMask(halfW * 0.60, 0.29, 0.45, 2);
      g.boxM(-halfW * 0.58, halfW * 0.58, 0.34, 0.37, -halfL + 0.04, -halfL + 0.10, 12);
      g.boxM(-halfW * 0.58, halfW * 0.58, 0.40, 0.43, -halfL + 0.04, -halfL + 0.10, 12);
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.18, 0.25, -halfL + 0.05, -halfL + 0.18, 2);
      g.addRearPanelMask(halfW * 0.88, 0.42, 0.62, 2);
      g.symBoxM(halfW * 0.32, halfW * 0.80, 0.46, 0.59, halfL - 0.06, halfL, 3);
      g.symBoxM(halfW * 0.36, halfW * 0.76, 0.49, 0.57, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.54, halfW * 0.58, 0.49, 0.57, halfL - 0.05, halfL, 3);
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.68, 0.78, halfL - 0.18, halfL - 0.06, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.28,
        zFrontTop: 0.16,
        zRearTop: 0.70,
        zRearBase: 1.56,
        yBase: 0.77,
        yRoof: H - 0.04,
        crown: 0.042,
        baseHalfW: halfW * 0.88,
        topHalfW: halfW * 0.74,
        pillarCThick: 0.15,
        rearRound: 1.2,
      });
      g.addSymRoundLamp(halfW * 0.72, 0.49, 0.088, true, 5, true);
      g.addFenderMirrors(halfW * 0.72, 0.75, -1.42);
      g.addSideTrim(0.64, -halfL + 0.18, halfL - 0.12, 3);
      g.addDoorHandle(0.69, 0.34);
      g.addExhaust(-0.36, 0.22, true);
      frontBumperY = 0.28;
      rearBumperY = 0.30;
      frontPlateY = 0.18;
      rearPlateY = 0.48;
      break;
    }

    case 'hakosuka':
    default: {
      // 1969 Nissan Skyline GT-R (PGC10 / Hakosuka, L=4.395, W=1.61, H=1.385, WB=2.64)
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.76],
          [-0.90, 0.83],
          [-0.26, 0.85],
          [0.54, 0.855],
          [0.92, 0.82],
          [1.0, 0.77],
        ],
        botCurve: [
          [-1.0, 0.26],
          [-0.84, 0.20],
          [0.84, 0.20],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.94],
          [-0.88, 1.0],
          [0.88, 1.0],
          [1.0, 0.94],
        ],
        roundFenders: 0.02,
        tumblehomeTop: 0.028,
        rockerTuck: 0.032,
        browRake: 0.06,
        noseRound: 0.02,
      });
      g.boxM(-0.44, 0.44, 0.83, 0.875, -halfL + 0.22, -0.60, 1);
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.18, 0.25, -halfL + 0.04, -halfL + 0.18, 2);
      g.addSideTrim(0.24, -0.84, 0.84, 2, 2);
      g.addFrontGrilleMask(halfW * 0.91, 0.43, 0.67, 2);
      g.boxM(-halfW * 0.91, halfW * 0.91, 0.65, 0.69, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-halfW * 0.91, halfW * 0.91, 0.41, 0.45, -halfL + 0.03, -halfL + 0.09, 3);
      g.symBoxM(0.24, 0.28, 0.43, 0.67, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(0.06, 0.16, 0.52, 0.59, -halfL + 0.02, -halfL + 0.07, 9);
      g.addRearPanelMask(halfW * 0.90, 0.45, 0.66, 2);
      g.symBoxM(halfW * 0.34, halfW * 0.84, 0.48, 0.62, halfL - 0.06, halfL, 3);
      g.symBoxM(halfW * 0.38, halfW * 0.80, 0.51, 0.59, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.38, halfW * 0.48, 0.51, 0.59, halfL - 0.05, halfL, 8);
      g.symBoxM(halfW * 0.72, halfW * 0.80, 0.51, 0.59, halfL - 0.05, halfL, 7);
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.78, 0.86, halfL - 0.18, halfL - 0.06, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      g.buildCabin({
        zFrontBase: -0.60,
        zFrontTop: -0.12,
        zRearTop: 0.98,
        zRearBase: 1.46,
        yBase: 0.84,
        yRoof: H - 0.04,
        crown: 0.036,
        baseHalfW: halfW * 0.92,
        topHalfW: halfW * 0.81,
        pillarBZn: 0.28,
        pillarCThick: 0.22,
        hasVentDivider: true,
        hasCPillarVent: true,
      });
      g.addSymRoundLamp(halfW * 0.76, 0.55, 0.074, true, 5);
      g.addSymRoundLamp(halfW * 0.51, 0.55, 0.074, true, 5);
      g.addFenderMirrors(halfW * 0.76, 0.84, -1.62);
      g.addSideTrim(0.73, -halfL + 0.06, halfL - 0.06, 3);
      g.addDoorHandle(0.76, 0.16);
      g.addDoorHandle(0.76, 0.84);
      g.addExhaust(-0.38, 0.23, true);
      frontBumperY = 0.33;
      rearBumperY = 0.35;
      frontPlateY = 0.22;
      rearPlateY = 0.55;
      break;
    }

    // === ЭПОХА III (1972–1977): «Классика 70-х» ===

    case 'civic_sb1': {
      // 1974 Honda Civic 1200 RS (SB1, L=3.55, W=1.505, H=1.32, WB=2.20): компактный угловатый хэтчбек
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.69],
          [-0.90, 0.76],
          [-0.32, 0.79],
          [0.58, 0.80],
          [0.94, 0.77],
          [1.0, 0.72],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.82, 0.19],
          [0.82, 0.19],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.90],
          [-0.86, 1.0],
          [0.86, 1.0],
          [1.0, 0.90],
        ],
        roundFenders: 0.03,
        tumblehomeTop: 0.034,
        rockerTuck: 0.036,
        browRake: 0.03,
        noseRound: 0.03,
      });
      // Чёрная решётка соты Civic + спорт-полоска RS + передняя губа
      g.boxM(-halfW * 0.84, halfW * 0.84, 0.17, 0.24, -halfL + 0.04, -halfL + 0.15, 2);
      g.addFrontGrilleMask(halfW * 0.88, 0.42, 0.63, 2);
      g.boxM(-halfW * 0.56, halfW * 0.56, 0.51, 0.54, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(0.08, 0.20, 0.50, 0.56, -halfL + 0.02, -halfL + 0.07, 9);
      // Чёрная вставка на двери багажника + прямоугольные фонари Civic SB1
      g.addRearPanelMask(halfW * 0.86, 0.42, 0.62, 2);
      g.symBoxM(halfW * 0.36, halfW * 0.80, 0.46, 0.58, halfL - 0.06, halfL, 3);
      g.symBoxM(halfW * 0.40, halfW * 0.76, 0.49, 0.56, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.66, halfW * 0.76, 0.49, 0.56, halfL - 0.05, halfL, 7);
      // Колёсные арки и крутая хэтчбек-кабина
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.58,
        zFrontTop: -0.18,
        zRearTop: 1.08,
        zRearBase: halfL - 0.18,
        yBase: 0.78,
        yRoof: H - 0.04,
        crown: 0.036,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.79,
        pillarBZn: 0.22,
        pillarCThick: 0.18,
        hasVentDivider: false,
      });
      g.addSymRoundLamp(halfW * 0.70, 0.53, 0.082, true, 5);
      g.addSymRoundLamp(halfW * 0.70, 0.34, 0.042, true, 7);
      g.addFenderMirrors(halfW * 0.74, 0.77, -1.24);
      g.addSideTrim(0.64, -halfL + 0.10, halfL - 0.10, 2, 2);
      g.addSideTrim(0.69, -halfL + 0.12, halfL - 0.12, 3, 1);
      g.addDoorHandle(0.71, 0.18);
      g.addExhaust(-0.34, 0.22, false);
      frontBumperY = 0.30;
      rearBumperY = 0.32;
      frontPlateY = 0.20;
      rearPlateY = 0.51;
      secondaryDefault = '#1f2328';
      break;
    }

    case 'mazda_rx3': {
      // 1972 Mazda Savanna RX-3 (S124A, L=4.065, W=1.595, H=1.35, WB=2.31): клиновидный нос, 4 фары, сдвоенные шестигранные фонари
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.65],
          [-0.88, 0.76],
          [-0.26, 0.80],
          [0.48, 0.81],
          [0.90, 0.76],
          [1.0, 0.69],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.82, 0.19],
          [0.82, 0.19],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.90],
          [-0.84, 1.0],
          [0.84, 1.0],
          [1.0, 0.92],
        ],
        roundFenders: 0.04,
        tumblehomeTop: 0.036,
        rockerTuck: 0.034,
        browRake: 0.075,
        noseRound: 0.035,
        hoodCrown: 0.022,
      });
      // Фирменный передний фартук + глубокая чёрная маска с 4 круглыми фарами
      g.boxM(-0.34, 0.34, 0.78, 0.83, -halfL + 0.34, -0.44, 1);
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.17, 0.24, -halfL + 0.04, -halfL + 0.18, 2);
      g.addFrontGrilleMask(halfW * 0.90, 0.39, 0.63, 2);
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.61, 0.64, -halfL + 0.03, -halfL + 0.08, 3);
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.38, 0.41, -halfL + 0.03, -halfL + 0.08, 3);
      g.boxM(-0.08, 0.08, 0.48, 0.55, -halfL + 0.02, -halfL + 0.07, 9);
      // Фирменные парные фонари RX-3 (2 красных блока с каждой стороны + чёрная панель)
      g.addRearPanelMask(halfW * 0.88, 0.43, 0.63, 2);
      g.symBoxM(halfW * 0.30, halfW * 0.50, 0.47, 0.59, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.56, halfW * 0.78, 0.47, 0.59, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.78, halfW * 0.84, 0.49, 0.57, halfL - 0.05, halfL, 7);
      // Лёгкий задний спойлер-кромка
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.74, 0.80, halfL - 0.16, halfL - 0.05, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      g.buildCabin({
        zFrontBase: -0.44,
        zFrontTop: 0.04,
        zRearTop: 0.76,
        zRearBase: 1.44,
        yBase: 0.80,
        yRoof: H - 0.04,
        crown: 0.038,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarCThick: 0.20,
        rearRound: 0.9,
      });
      g.addSymRoundLamp(halfW * 0.74, 0.51, 0.072, true, 5, true);
      g.addSymRoundLamp(halfW * 0.49, 0.51, 0.072, true, 5, true);
      g.addFenderMirrors(halfW * 0.74, 0.77, -1.42);
      g.addSideTrim(0.68, -halfL + 0.08, halfL - 0.08, 3);
      g.addDoorHandle(0.71, 0.26);
      g.addExhaust(-0.34, 0.22, true);
      frontBumperY = 0.29;
      rearBumperY = 0.31;
      frontPlateY = 0.19;
      rearPlateY = 0.52;
      secondaryDefault = '#1f2328';
      break;
    }

    case 'bluebird_610': {
      // 1972 Datsun Bluebird-U 1800 SSS (P610, L=4.215, W=1.60, H=1.39, WB=2.50): плавный профиль Coke-bottle
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.72],
          [-0.90, 0.81],
          [-0.28, 0.835],
          [0.46, 0.855],
          [0.88, 0.82],
          [1.0, 0.76],
        ],
        botCurve: [
          [-1.0, 0.25],
          [-0.84, 0.19],
          [0.84, 0.19],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.92],
          [-0.82, 1.0],
          [-0.20, 0.97],
          [0.36, 1.0],
          [0.84, 0.98],
          [1.0, 0.92],
        ],
        roundFenders: 0.042,
        tumblehomeTop: 0.036,
        rockerTuck: 0.036,
        browRake: 0.055,
        noseRound: 0.035,
      });
      g.addFrontGrilleMask(halfW * 0.90, 0.42, 0.65, 2);
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.63, 0.66, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.40, 0.43, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-0.24, 0.24, 0.51, 0.54, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(0.02, 0.14, 0.50, 0.56, -halfL + 0.02, -halfL + 0.07, 9);
      // Широкие SSS-фонари 610 с разделителем и белым ходом
      g.addRearPanelMask(halfW * 0.88, 0.45, 0.65, 2);
      g.symBoxM(halfW * 0.30, halfW * 0.82, 0.48, 0.61, halfL - 0.06, halfL, 3);
      g.symBoxM(halfW * 0.34, halfW * 0.78, 0.51, 0.58, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.34, halfW * 0.44, 0.51, 0.58, halfL - 0.05, halfL, 8);
      g.symBoxM(halfW * 0.68, halfW * 0.78, 0.51, 0.58, halfL - 0.05, halfL, 7);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      g.buildCabin({
        zFrontBase: -0.54,
        zFrontTop: -0.06,
        zRearTop: 0.90,
        zRearBase: 1.40,
        yBase: 0.83,
        yRoof: H - 0.04,
        crown: 0.038,
        baseHalfW: halfW * 0.91,
        topHalfW: halfW * 0.78,
        pillarBZn: 0.26,
        pillarCThick: 0.21,
        hasVentDivider: true,
      });
      g.addSymRoundLamp(halfW * 0.74, 0.53, 0.073, true, 5);
      g.addSymRoundLamp(halfW * 0.49, 0.53, 0.073, true, 5);
      g.addFenderMirrors(halfW * 0.75, 0.82, -1.50);
      g.addSideTrim(0.71, -halfL + 0.08, halfL - 0.08, 3);
      g.addDoorHandle(0.73, 0.14);
      g.addDoorHandle(0.73, 0.78);
      g.addExhaust(-0.36, 0.23, true);
      frontBumperY = 0.32;
      rearBumperY = 0.34;
      frontPlateY = 0.21;
      rearPlateY = 0.54;
      secondaryDefault = '#d8dce2';
      break;
    }

    case 'hilux_rn20': {
      // 1973 Toyota Hilux RN20 (L=4.34, W=1.58, H=1.57, WB=2.58): более широкий 70s пикап + сплошная рама под зазором!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.81],
          [-0.90, 0.88],
          [-0.26, 0.90],
          [0.18, 0.88],
          [1.0, 0.88],
        ],
        botCurve: [
          [-1.0, 0.30],
          [-0.82, 0.25],
          [0.82, 0.25],
          [1.0, 0.30],
        ],
        widthCurve: [
          [-1.0, 0.95],
          [-0.88, 1.0],
          [0.88, 1.0],
          [1.0, 0.95],
        ],
        roundFenders: 0.022,
        tumblehomeTop: 0.026,
        rockerTuck: 0.028,
        noseRound: 0.02,
      });
      // Открытый грузовой кузов со сплошной стальной рамой снизу (y=0.25..0.44)!
      g.boxM(-halfW + 0.12, halfW - 0.12, 0.44, 0.98, 0.48, halfL - 0.14, 0);
      g.boxM(-halfW + 0.12, halfW - 0.12, 0.38, 0.44, 0.48, halfL - 0.14, 13);
      for (let i = -3; i <= 3; i++) {
        g.boxM(i * 0.15 - 0.02, i * 0.15 + 0.02, 0.44, 0.47, 0.50, halfL - 0.16, 2);
      }
      g.symBoxM(halfW - 0.34, halfW - 0.12, 0.44, 0.72, halfWB - 0.36, halfWB + 0.36, 1);
      // Шов между кабиной и кузовом (НЕ режет стальную раму внизу!)
      g.symBoxM(halfW * 0.74, halfW + 0.02, 0.44, 0.92, 0.39, 0.44, 0);
      g.boxM(-halfW * 0.74, halfW * 0.74, 0.44, 0.92, 0.39, 0.44, 2);
      // Чёрная широкая решётка RN20 с хром-рамкой и поперечинами
      g.addFrontGrilleMask(halfW * 0.92, 0.45, 0.70, 2);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.68, 0.71, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.43, 0.46, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-0.36, 0.36, 0.52, 0.55, -halfL + 0.04, -halfL + 0.10, 3);
      g.boxM(-0.36, 0.36, 0.60, 0.63, -halfL + 0.04, -halfL + 0.10, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.74,
        zFrontTop: -0.34,
        zRearTop: 0.30,
        zRearBase: 0.38,
        yBase: 0.89,
        yRoof: H - 0.05,
        crown: 0.038,
        baseHalfW: halfW * 0.92,
        topHalfW: halfW * 0.82,
        isPickupCab: true,
        hasVentDivider: true,
      });
      g.addSymRoundLamp(halfW * 0.76, 0.57, 0.076, true, 5);
      g.addSymRoundLamp(halfW * 0.50, 0.57, 0.076, true, 5);
      g.symBoxM(halfW * 0.72, halfW * 0.84, 0.48, 0.64, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.72, halfW * 0.84, 0.64, 0.70, halfL - 0.05, halfL, 7);
      g.addFenderMirrors(halfW * 0.77, 0.89, -1.48);
      g.addSideTrim(0.78, -halfL + 0.08, 0.36, 3);
      g.addSideTrim(0.78, 0.46, halfL - 0.08, 3);
      g.addDoorHandle(0.78, 0.08);
      g.addExhaust(-0.40, 0.25, false);
      frontBumperY = 0.33;
      rearBumperY = 0.35;
      frontPlateY = 0.24;
      rearPlateY = 0.56;
      hasPickupBed = true;
      secondaryDefault = '#e5e0d3';
      break;
    }

    case 'celica_lb': {
      // 1973 Toyota Celica 2000GT LB (RA25, L=4.215, W=1.62, H=1.28, WB=2.425): культовый лифтбек и 3 вертикальных фонаря!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.58],
          [-0.86, 0.72],
          [-0.22, 0.765],
          [0.44, 0.78],
          [0.88, 0.73],
          [1.0, 0.64],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.80, 0.18],
          [0.80, 0.18],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.88],
          [-0.82, 0.99],
          [-0.30, 1.0],
          [0.36, 1.0],
          [0.86, 0.94],
          [1.0, 0.88],
        ],
        roundFenders: 0.048,
        tumblehomeTop: 0.042,
        rockerTuck: 0.038,
        browRake: 0.075,
        noseRound: 0.045,
        hoodCrown: 0.024,
      });
      // Чёрный капотный гребень GT + передняя губа + утопленная решётка с 4 круглыми фарами
      g.boxM(-0.30, 0.30, 0.74, 0.80, -halfL + 0.38, -0.34, 1);
      g.boxM(-halfW * 0.84, halfW * 0.84, 0.17, 0.24, -halfL + 0.04, -halfL + 0.18, 2);
      g.addFrontGrilleMask(halfW * 0.88, 0.35, 0.57, 2);
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.55, 0.58, -halfL + 0.03, -halfL + 0.08, 3);
      g.boxM(-0.22, 0.22, 0.44, 0.47, -halfL + 0.03, -halfL + 0.08, 12);
      // Легендарные «бананы» RA25 — 3 вертикальных красных секции с каждой стороны!
      g.addRearPanelMask(halfW * 0.88, 0.39, 0.60, 2);
      for (const barX of [0.36, 0.53, 0.70]) {
        g.symBoxM(halfW * barX, halfW * (barX + 0.11), 0.42, 0.57, halfL - 0.05, halfL, 6);
      }
      // Задний дактейл на кромке лифтбека
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.67, 0.75, halfL - 0.18, halfL - 0.05, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.34,
        zFrontTop: 0.14,
        zRearTop: 0.76,
        zRearBase: halfL - 0.34,
        yBase: 0.76,
        yRoof: H - 0.04,
        crown: 0.040,
        baseHalfW: halfW * 0.88,
        topHalfW: halfW * 0.74,
        pillarCThick: 0.18,
        rearRound: 1.0,
      });
      g.addSymRoundLamp(halfW * 0.72, 0.46, 0.072, true, 5, true);
      g.addSymRoundLamp(halfW * 0.48, 0.46, 0.072, true, 5, true);
      g.addFenderMirrors(halfW * 0.74, 0.74, -1.46);
      g.addSideTrim(0.65, -halfL + 0.10, halfL - 0.10, 3);
      g.addDoorHandle(0.71, 0.30);
      g.addExhaust(-0.36, 0.22, true);
      frontBumperY = 0.28;
      rearBumperY = 0.30;
      frontPlateY = 0.18;
      rearPlateY = 0.48;
      secondaryDefault = '#1f2328';
      break;
    }

    case 'kenmeri_gtr': {
      // 1973 Nissan Skyline GT-R (Kenmeri KPGC110, L=4.46, W=1.695, H=1.38, WB=2.61): широкое фастбек-купе + 4 круглых фонаря!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.74],
          [-0.90, 0.82],
          [-0.26, 0.85],
          [0.44, 0.865],
          [0.88, 0.82],
          [1.0, 0.76],
        ],
        botCurve: [
          [-1.0, 0.25],
          [-0.84, 0.19],
          [0.84, 0.19],
          [1.0, 0.26],
        ],
        widthCurve: [
          [-1.0, 0.93],
          [-0.82, 1.0],
          [-0.18, 0.97],
          [0.36, 1.0],
          [0.86, 0.97],
          [1.0, 0.92],
        ],
        roundFenders: 0.044,
        tumblehomeTop: 0.036,
        rockerTuck: 0.032,
        browRake: 0.072,
        noseRound: 0.032,
        hoodCrown: 0.022,
      });
      // Передняя губа + агрессивная чёрная сетка с 4 фарами и красным шильдиком GT-R
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.17, 0.24, -halfL + 0.04, -halfL + 0.18, 2);
      g.boxM(-0.42, 0.42, 0.82, 0.87, -halfL + 0.26, -0.50, 1);
      g.addFrontGrilleMask(halfW * 0.92, 0.41, 0.65, 2);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.63, 0.67, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.39, 0.43, -halfL + 0.03, -halfL + 0.09, 3);
      g.boxM(0.06, 0.18, 0.50, 0.57, -halfL + 0.02, -halfL + 0.07, 9);
      // Расширители крыльев (чёрные фендеры KPGC110)
      g.symBoxM(halfW - 0.06, halfW + 0.02, 0.26, 0.62, -halfWB - 0.38, -halfWB + 0.38, 2);
      g.symBoxM(halfW - 0.06, halfW + 0.02, 0.26, 0.64, halfWB - 0.40, halfWB + 0.40, 2);
      // Чёрная задняя панель с культовыми 4 БОЛЬШИМИ круглыми фонарями GT-R (2+2!)
      g.addRearPanelMask(halfW * 0.90, 0.42, 0.67, 2);
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.77, 0.84, halfL - 0.18, halfL - 0.05, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.30);
      g.carveArch(halfWB, archR, rW, halfW - 0.30);
      g.buildCabin({
        zFrontBase: -0.50,
        zFrontTop: -0.02,
        zRearTop: 0.92,
        zRearBase: halfL - 0.44,
        yBase: 0.84,
        yRoof: H - 0.04,
        crown: 0.038,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.77,
        pillarCThick: 0.24,
        rearRound: 0.8,
        hasCPillarVent: true,
      });
      g.addSymRoundLamp(halfW * 0.75, 0.53, 0.076, true, 5, true);
      g.addSymRoundLamp(halfW * 0.49, 0.53, 0.076, true, 5, true);
      // Культовые 4 круглых задних фонаря Kenmeri!
      g.addSymRoundLamp(halfW * 0.74, 0.54, 0.095, false, 6, true);
      g.addSymRoundLamp(halfW * 0.44, 0.54, 0.095, false, 6, true);
      g.addFenderMirrors(halfW * 0.76, 0.83, -1.62);
      g.addSideTrim(0.72, -halfL + 0.08, halfL - 0.08, 3);
      g.addDoorHandle(0.76, 0.28);
      g.addExhaust(-0.40, 0.23, true);
      frontBumperY = 0.32;
      rearBumperY = 0.34;
      frontPlateY = 0.21;
      rearPlateY = 0.54;
      secondaryDefault = '#1e2228';
      break;
    }

    case 'city_turbo2': {
      // 1983 Honda City Turbo II «Bulldog» (L=3.42, W=1.625, H=1.47, WB=2.22): высокий широкий хот-хэтч с горбом интеркулера!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.56],
          [-0.86, 0.72],
          [-0.36, 0.80],
          [0.35, 0.83],
          [0.92, 0.83],
          [1.0, 0.74],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.84, 0.18],
          [0.84, 0.18],
          [1.0, 0.24],
        ],
        widthCurve: [
          [-1.0, 0.91],
          [-0.80, 1.0],
          [-0.25, 0.98],
          [0.45, 1.0],
          [0.88, 0.96],
          [1.0, 0.91],
        ],
        roundFenders: 0.022,
        tumblehomeTop: 0.026,
        rockerTuck: 0.022,
        browRake: 0.025,
        noseRound: 0.024,
        hoodCrown: 0.016,
      });
      // Массивные квадратные расширители Bulldog + чёрные юбки по низу и пороги
      g.symBoxM(halfW - 0.07, halfW + 0.03, 0.24, 0.62, -halfWB - 0.34, -halfWB + 0.34, 1);
      g.symBoxM(halfW - 0.07, halfW + 0.03, 0.24, 0.64, halfWB - 0.35, halfWB + 0.35, 1);
      g.boxM(-halfW * 0.92, halfW * 0.92, 0.17, 0.29, -halfL + 0.04, -halfL + 0.22, 2);
      g.boxM(-halfW * 0.92, halfW * 0.92, 0.17, 0.28, halfL - 0.20, halfL - 0.04, 2);
      g.addSideTrim(0.26, -halfWB + 0.34, halfWB - 0.34, 2, 2);
      // Фирменный горб капота под интеркулер + воздухозаборник
      g.boxM(-0.34, 0.34, 0.72, 0.86, -halfL + 0.22, -0.52, 1);
      g.boxM(-0.22, 0.22, 0.80, 0.86, -halfL + 0.18, -halfL + 0.28, 2);
      // Чёрная маска решётки + окантовка + красная эмблема TURBO II
      g.addFrontGrilleMask(halfW * 0.90, 0.42, 0.66, 2);
      g.boxM(-0.26, 0.26, 0.56, 0.59, -halfL + 0.03, -halfL + 0.08, 12);
      g.boxM(0.08, 0.20, 0.47, 0.52, -halfL + 0.03, -halfL + 0.07, 9);
      // Прямоугольные высокие задние фонари + чёрная накладка багажника
      g.addRearPanelMask(halfW * 0.88, 0.43, 0.68, 2);
      g.symBoxM(halfW * 0.64, halfW * 0.86, 0.45, 0.66, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.64, halfW * 0.86, 0.58, 0.64, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.66, halfW * 0.80, 0.45, 0.50, halfL - 0.05, halfL, 8);
      g.carveArch(-halfWB, archR, rW, halfW - 0.27);
      g.carveArch(halfWB, archR, rW, halfW - 0.27);
      g.buildCabin({
        zFrontBase: -0.56,
        zFrontTop: -0.20,
        zRearTop: halfL - 0.26,
        zRearBase: halfL - 0.10,
        yBase: 0.81,
        yRoof: H - 0.04,
        crown: 0.030,
        baseHalfW: halfW * 0.91,
        topHalfW: halfW * 0.81,
        pillarBZn: 0.34,
        pillarCThick: 0.15,
        pillarKind: 2,
        flushBeltChrome: false,
      });
      // Компактный спойлер на кромке крыши хэтчбека
      g.boxM(-halfW * 0.78, halfW * 0.78, H - 0.08, H - 0.03, halfL - 0.28, halfL - 0.12, 2);
      // Круглые фары + янтарные поворотники в углах
      g.addSymRoundLamp(halfW * 0.68, 0.54, 0.078, true, 5, true);
      g.symBoxM(halfW * 0.82, halfW * 0.92, 0.46, 0.54, -halfL + 0.04, -halfL + 0.12, 7);
      // Чёрные дверные зеркала 80-х + молдинг + ручки + спортивный выхлоп
      g.symBoxM(halfW * 0.90, halfW + 0.03, 0.84, 0.93, -0.34, -0.24, 2);
      g.addSideTrim(0.56, -halfL + 0.14, halfL - 0.12, 2);
      g.addDoorHandle(0.68, 0.26);
      g.addExhaust(-0.34, 0.22, false);
      frontBumperY = 0.29;
      rearBumperY = 0.30;
      frontPlateY = 0.22;
      rearPlateY = 0.52;
      secondaryDefault = '#1f2328';
      bumperStyle = 'integrated';
      break;
    }

    case 'rx7_fb': {
      // 1978 Mazda Savanna RX-7 (SA22C/FB, L=4.285, W=1.675, H=1.26, WB=2.42): низкий острый клин, закрытые фары и стеклянный хэтч!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.44],
          [-0.86, 0.62],
          [-0.45, 0.72],
          [0.05, 0.74],
          [0.62, 0.76],
          [0.92, 0.72],
          [1.0, 0.62],
        ],
        botCurve: [
          [-1.0, 0.23],
          [-0.82, 0.17],
          [0.82, 0.17],
          [1.0, 0.23],
        ],
        widthCurve: [
          [-1.0, 0.86],
          [-0.82, 0.99],
          [-0.25, 1.0],
          [0.42, 0.99],
          [0.88, 0.94],
          [1.0, 0.88],
        ],
        roundFenders: 0.042,
        tumblehomeTop: 0.036,
        rockerTuck: 0.034,
        browRake: 0.088,
        noseRound: 0.046,
        hoodCrown: 0.020,
      });
      // Нижняя тёмная губа и воздухозаборник с доп. лампами под клином
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.16, 0.26, -halfL + 0.04, -halfL + 0.22, 2);
      g.symBoxM(halfW * 0.46, halfW * 0.68, 0.22, 0.28, -halfL + 0.04, -halfL + 0.10, 5);
      g.symBoxM(halfW * 0.70, halfW * 0.82, 0.23, 0.28, -halfL + 0.04, -halfL + 0.10, 7);
      // Посадочные ниши под анимированные «слепые» фары RX-7 FB
      g.symBoxM(halfW * 0.50, halfW * 0.78, 0.58, 0.64, -halfL + 0.16, -halfL + 0.34, 2);
      // Чёрный боковой молдинг SA22C
      g.addSideTrim(0.49, -halfL + 0.12, halfL - 0.10, 2);
      // Дымчатая задняя панель с широкими прямоугольными фонарями
      g.addRearPanelMask(halfW * 0.88, 0.39, 0.58, 2);
      g.symBoxM(halfW * 0.44, halfW * 0.84, 0.42, 0.55, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.72, halfW * 0.84, 0.48, 0.55, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.46, halfW * 0.56, 0.43, 0.48, halfL - 0.05, halfL, 8);
      // Лёгкий дактейл на кромке багажника
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.66, 0.73, halfL - 0.16, halfL - 0.04, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.32,
        zFrontTop: 0.14,
        zRearTop: 0.68,
        zRearBase: halfL - 0.24,
        yBase: 0.73,
        yRoof: H - 0.04,
        crown: 0.036,
        baseHalfW: halfW * 0.88,
        topHalfW: halfW * 0.74,
        pillarCThick: 0.10,
        pillarKind: 2,
        rearRound: 0.72,
        flushBeltChrome: false,
      });
      g.symBoxM(halfW * 0.86, halfW + 0.02, 0.78, 0.85, -0.14, -0.04, 2);
      g.addDoorHandle(0.66, 0.34);
      g.addExhaust(-0.36, 0.21, true);
      frontBumperY = 0.29;
      rearBumperY = 0.31;
      frontPlateY = 0.24;
      rearPlateY = 0.48;
      secondaryDefault = '#20242a';
      bumperStyle = 'integrated';
      break;
    }

    case 'chaser_gx61': {
      // 1982 Toyota Chaser Avante (GX61, L=4.64, W=1.69, H=1.385, WB=2.645): гранёный двухцветный 4-дверный хардтоп-седан!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.71],
          [-0.90, 0.80],
          [-0.24, 0.82],
          [0.44, 0.835],
          [0.92, 0.80],
          [1.0, 0.73],
        ],
        botCurve: [
          [-1.0, 0.25],
          [-0.86, 0.18],
          [0.86, 0.18],
          [1.0, 0.25],
        ],
        widthCurve: [
          [-1.0, 0.94],
          [-0.86, 1.0],
          [-0.20, 1.0],
          [0.42, 1.0],
          [0.88, 0.97],
          [1.0, 0.93],
        ],
        roundFenders: 0.020,
        tumblehomeTop: 0.028,
        rockerTuck: 0.024,
        browRake: 0.032,
        noseRound: 0.022,
        hoodCrown: 0.014,
      });
      // Классическая двухцветная нижняя серебристая полоса GX61 + хром-молдинг по границе
      g.addSideTrim(0.22, -halfL + 0.10, halfL - 0.10, 12, 6);
      g.addSideTrim(0.46, -halfL + 0.08, halfL - 0.08, 3, 1);
      // Строгая решётка Chaser с тонкими хром-ламелями и широкими прямоугольными фарами
      g.addFrontGrilleMask(halfW * 0.92, 0.43, 0.67, 2);
      g.boxM(-halfW * 0.44, halfW * 0.44, 0.50, 0.53, -halfL + 0.03, -halfL + 0.08, 3);
      g.boxM(-halfW * 0.44, halfW * 0.44, 0.58, 0.61, -halfL + 0.03, -halfL + 0.08, 3);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.66, 0.69, -halfL + 0.03, -halfL + 0.08, 3);
      g.symBoxM(halfW * 0.48, halfW * 0.86, 0.46, 0.63, -halfL + 0.03, -halfL + 0.09, 5);
      g.symBoxM(halfW * 0.86, halfW * 0.94, 0.47, 0.62, -halfL + 0.04, -halfL + 0.12, 7);
      // Широкие горизонтальные задние фонари GX61 с чёрной каймой и хромом
      g.addRearPanelMask(halfW * 0.92, 0.43, 0.67, 2);
      g.symBoxM(halfW * 0.34, halfW * 0.88, 0.47, 0.63, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.72, halfW * 0.88, 0.56, 0.63, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.36, halfW * 0.50, 0.47, 0.54, halfL - 0.05, halfL, 8);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.65, 0.68, halfL - 0.05, halfL, 3);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.58,
        zFrontTop: -0.14,
        zRearTop: 0.90,
        zRearBase: 1.24,
        yBase: 0.82,
        yRoof: H - 0.04,
        crown: 0.028,
        baseHalfW: halfW * 0.91,
        topHalfW: halfW * 0.79,
        pillarBZn: 0.26,
        pillarCThick: 0.16,
      });
      g.addFenderMirrors(halfW * 0.78, 0.81, -1.68);
      g.addDoorHandle(0.70, 0.08);
      g.addDoorHandle(0.70, 0.78);
      g.addExhaust(-0.42, 0.22, true);
      frontBumperY = 0.32;
      rearBumperY = 0.33;
      frontPlateY = 0.25;
      rearPlateY = 0.54;
      secondaryDefault = '#b8bfc7';
      bumperStyle = 'integrated';
      break;
    }

    case 'supra_a60': {
      // 1981 Toyota Celica XX / Supra (MA61, L=4.66, W=1.72, H=1.315, WB=2.615): широкий клин GT с чёрными фендерами и спойлером!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.50],
          [-0.86, 0.68],
          [-0.38, 0.75],
          [0.14, 0.77],
          [0.64, 0.79],
          [0.92, 0.75],
          [1.0, 0.66],
        ],
        botCurve: [
          [-1.0, 0.22],
          [-0.84, 0.17],
          [0.84, 0.17],
          [1.0, 0.23],
        ],
        widthCurve: [
          [-1.0, 0.91],
          [-0.82, 1.0],
          [-0.22, 0.99],
          [0.38, 1.0],
          [0.88, 0.95],
          [1.0, 0.90],
        ],
        roundFenders: 0.028,
        tumblehomeTop: 0.032,
        rockerTuck: 0.028,
        browRake: 0.072,
        noseRound: 0.030,
        hoodCrown: 0.018,
      });
      // Фирменные широкие чёрные расширители MA61 + губа + боковая юбка
      g.symBoxM(halfW - 0.08, halfW + 0.03, 0.24, 0.64, -halfWB - 0.40, -halfWB + 0.40, 2);
      g.symBoxM(halfW - 0.08, halfW + 0.03, 0.24, 0.66, halfWB - 0.42, halfWB + 0.42, 2);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.16, 0.26, -halfL + 0.04, -halfL + 0.20, 2);
      g.addSideTrim(0.24, -halfWB + 0.40, halfWB - 0.40, 2, 2);
      // Посадочные ниши под анимированные «слепые» фары Supra A60
      g.symBoxM(halfW * 0.50, halfW * 0.80, 0.59, 0.66, -halfL + 0.16, -halfL + 0.34, 2);
      g.boxM(-halfW * 0.48, halfW * 0.48, 0.42, 0.49, -halfL + 0.03, -halfL + 0.12, 2);
      g.symBoxM(halfW * 0.42, halfW * 0.68, 0.25, 0.31, -halfL + 0.04, -halfL + 0.10, 5);
      g.symBoxM(halfW * 0.70, halfW * 0.86, 0.26, 0.31, -halfL + 0.04, -halfL + 0.12, 7);
      // Широкая тёмная задняя панель MA61 с раздельными прямоугольными фонарями
      g.addRearPanelMask(halfW * 0.92, 0.41, 0.62, 2);
      g.symBoxM(halfW * 0.38, halfW * 0.88, 0.44, 0.59, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.74, halfW * 0.88, 0.51, 0.59, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.40, halfW * 0.52, 0.44, 0.50, halfL - 0.05, halfL, 8);
      // Задний козырёк-жалюзи над стеклом + спойлер на крышке багажника
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.72, 0.78, halfL - 0.16, halfL - 0.04, 2);
      g.carveArch(-halfWB, archR, rW, halfW - 0.30);
      g.carveArch(halfWB, archR, rW, halfW - 0.30);
      g.buildCabin({
        zFrontBase: -0.44,
        zFrontTop: 0.04,
        zRearTop: 0.78,
        zRearBase: halfL - 0.26,
        yBase: 0.76,
        yRoof: H - 0.04,
        crown: 0.032,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.36,
        pillarCThick: 0.16,
        pillarKind: 2,
        rearRound: 0.82,
        flushBeltChrome: false,
      });
      // Верхний козырёк-крыло Celica XX
      g.boxM(-halfW * 0.74, halfW * 0.74, H - 0.08, H - 0.02, 0.72, 0.96, 2);
      g.symBoxM(halfW * 0.88, halfW + 0.02, 0.80, 0.88, -0.26, -0.14, 2);
      g.addSideTrim(0.50, -halfL + 0.14, halfL - 0.14, 2);
      g.addDoorHandle(0.68, 0.32);
      g.addExhaust(-0.44, 0.21, true);
      frontBumperY = 0.31;
      rearBumperY = 0.33;
      frontPlateY = 0.23;
      rearPlateY = 0.50;
      secondaryDefault = '#1e2228';
      bumperStyle = 'integrated';
      break;
    }

    case 'skyline_dr30': {
      // 1983 Nissan Skyline RS-Turbo (DR30 «Tekkamen», L=4.595, W=1.675, H=1.36, WB=2.615): легендарный красно-чёрный кузов и «Железная маска»!
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.68],
          [-0.90, 0.78],
          [-0.24, 0.81],
          [0.44, 0.825],
          [0.92, 0.79],
          [1.0, 0.72],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.86, 0.18],
          [0.86, 0.18],
          [1.0, 0.24],
        ],
        widthCurve: [
          [-1.0, 0.93],
          [-0.84, 1.0],
          [-0.20, 0.99],
          [0.40, 1.0],
          [0.88, 0.96],
          [1.0, 0.92],
        ],
        roundFenders: 0.018,
        tumblehomeTop: 0.028,
        rockerTuck: 0.022,
        browRake: 0.036,
        noseRound: 0.018,
        hoodCrown: 0.012,
      });
      // Культовая двухцветная окраска RS-Turbo (чёрный/графитовый низ до молдинга + красная полоса/молдинг)
      g.addSideTrim(0.20, -halfL + 0.06, halfL - 0.06, 11, 7);
      g.addSideTrim(0.49, -halfL + 0.06, halfL - 0.06, 2, 1);
      // Гладкая «Железная маска» Tekkamen: узкие прямоугольные фары и 3 прорези охлаждения!
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.48, 0.65, -halfL + 0.04, -halfL + 0.12, 1);
      g.boxM(-halfW * 0.36, halfW * 0.36, 0.56, 0.60, -halfL + 0.03, -halfL + 0.08, 2);
      g.boxM(-halfW * 0.36, halfW * 0.36, 0.49, 0.53, -halfL + 0.03, -halfL + 0.08, 2);
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.16, 0.27, -halfL + 0.04, -halfL + 0.22, 2);
      g.symBoxM(halfW * 0.44, halfW * 0.84, 0.51, 0.62, -halfL + 0.03, -halfL + 0.09, 5);
      g.symBoxM(halfW * 0.84, halfW * 0.92, 0.51, 0.62, -halfL + 0.04, -halfL + 0.12, 7);
      // Задняя чёрная панель с культовыми 4 БОЛЬШИМИ круглыми фонарями Skyline!
      g.addRearPanelMask(halfW * 0.92, 0.43, 0.67, 2);
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.78, 0.84, halfL - 0.20, halfL - 0.04, 2);
      g.carveArch(-halfWB, archR, rW, halfW - 0.30);
      g.carveArch(halfWB, archR, rW, halfW - 0.30);
      g.buildCabin({
        zFrontBase: -0.52,
        zFrontTop: -0.06,
        zRearTop: 0.88,
        zRearBase: halfL - 0.42,
        yBase: 0.81,
        yRoof: H - 0.04,
        crown: 0.026,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.78,
        pillarBZn: 0.34,
        pillarCThick: 0.20,
        pillarKind: 2,
        flushBeltChrome: false,
      });
      // 4 круглых стоп-сигнала Skyline DR30
      g.addSymRoundLamp(halfW * 0.73, 0.55, 0.094, false, 6, true);
      g.addSymRoundLamp(halfW * 0.43, 0.55, 0.094, false, 6, true);
      g.symBoxM(halfW * 0.88, halfW + 0.02, 0.82, 0.90, -0.34, -0.22, 2);
      g.addDoorHandle(0.68, 0.32);
      g.addExhaust(-0.42, 0.22, true);
      frontBumperY = 0.32;
      rearBumperY = 0.33;
      frontPlateY = 0.24;
      rearPlateY = 0.54;
      secondaryDefault = '#232830';
      bumperStyle = 'integrated';
      break;
    }

    case 'ae86_trueno': {
      // 1984 Toyota Sprinter Trueno (AE86 GT-Apex): двухцветная «панда» со встроенными чёрными бамперами и слепыми фарами
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.53],
          [-0.90, 0.61],
          [-0.82, 0.65],
          [-0.30, 0.73],
          [0.32, 0.76],
          [0.88, 0.74],
          [1.0, 0.65],
        ],
        botCurve: [
          [-1.0, 0.22],
          [-0.84, 0.18],
          [0.84, 0.18],
          [1.0, 0.24],
        ],
        widthCurve: [
          [-1.0, 0.91],
          [-0.84, 1.0],
          [-0.18, 1.0],
          [0.44, 0.99],
          [0.88, 0.95],
          [1.0, 0.90],
        ],
        roundFenders: 0.022,
        tumblehomeTop: 0.030,
        rockerTuck: 0.024,
        browRake: 0.044,
        noseRound: 0.020,
        hoodCrown: 0.014,
      });
      // Классическая двухцветная раскраска «панда»: тёмный низ + тонкая белая полоса + чёрный молдинг
      g.paintLowerBand(0.18, 0.37, 11);
      g.addSideTrim(0.45, -halfL + 0.04, halfL - 0.04, 2, 1);
      // Чёрные окантовки колёсных арок Trueno
      g.symBoxM(halfW - 0.05, halfW + 0.015, 0.26, 0.58, -halfWB - 0.35, -halfWB + 0.35, 2);
      g.symBoxM(halfW - 0.05, halfW + 0.015, 0.26, 0.58, halfWB - 0.36, halfWB + 0.36, 2);
      // Встроенный передний чёрный бампер и сплошная утопленная полоса решётки + угловых габаритов заподлицо с носом
      g.boxM(-halfW * 0.88, halfW * 0.88, 0.18, 0.36, -halfL + 0.04, -halfL + 0.18, 2);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.37, 0.42, -halfL + 0.05, -halfL + 0.12, 1);
      g.boxM(-halfW * 0.70, halfW * 0.70, 0.42, 0.49, -halfL + 0.06, -halfL + 0.14, 2);
      g.symBoxM(halfW * 0.70, halfW * 0.89, 0.42, 0.49, -halfL + 0.06, -halfL + 0.14, 7);
      // Поворотники в чёрном бампере (заподлицо)
      g.symBoxM(halfW * 0.46, halfW * 0.68, 0.30, 0.35, -halfL + 0.04, -halfL + 0.10, 7);
      // Задняя панель хэтчбека Sprinter Trueno с широкими фонарями
      g.addRearPanelMask(halfW * 0.90, 0.42, 0.62, 2);
      g.symBoxM(halfW * 0.36, halfW * 0.86, 0.45, 0.59, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.72, halfW * 0.86, 0.52, 0.59, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.38, halfW * 0.50, 0.45, 0.51, halfL - 0.05, halfL, 8);
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.71, 0.76, halfL - 0.16, halfL - 0.04, 2);
      g.carveArch(-halfWB, archR, rW, halfW - 0.28);
      g.carveArch(halfWB, archR, rW, halfW - 0.28);
      g.buildCabin({
        zFrontBase: -0.44,
        zFrontTop: -0.02,
        zRearTop: 0.92,
        zRearBase: halfL - 0.22,
        yBase: 0.75,
        yRoof: H - 0.04,
        crown: 0.028,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.77,
        pillarBZn: 0.34,
        pillarCThick: 0.15,
        pillarKind: 2,
        rearRound: 0.78,
        flushBeltChrome: false,
      });
      g.symBoxM(halfW * 0.86, halfW + 0.02, 0.79, 0.86, -0.26, -0.14, 2);
      g.addDoorHandle(0.66, 0.28);
      g.addExhaust(-0.36, 0.21, true);
      frontBumperY = 0.28;
      rearBumperY = 0.30;
      frontPlateY = 0.24;
      rearPlateY = 0.49;
      secondaryDefault = '#1e2228';
      bumperStyle = 'integrated';
      break;
    }

    case 'rx7_fc': {
      // 1985 Mazda Savanna RX-7 (FC3S): белый клин с интегрированными бамперами, ноздрёй интеркулера и тонким чёрным молдингом
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.44],
          [-0.86, 0.63],
          [-0.40, 0.73],
          [0.14, 0.75],
          [0.64, 0.77],
          [0.92, 0.73],
          [1.0, 0.64],
        ],
        botCurve: [
          [-1.0, 0.22],
          [-0.82, 0.17],
          [0.82, 0.17],
          [1.0, 0.23],
        ],
        widthCurve: [
          [-1.0, 0.90],
          [-0.80, 1.0],
          [-0.22, 0.99],
          [0.42, 1.0],
          [0.88, 0.95],
          [1.0, 0.90],
        ],
        roundFenders: 0.036,
        tumblehomeTop: 0.034,
        rockerTuck: 0.030,
        browRake: 0.078,
        noseRound: 0.038,
        hoodCrown: 0.018,
      });
      // Фирменная ноздря интеркулера FC3S на капоте
      g.boxM(-0.24, 0.24, 0.72, 0.81, -1.08, -0.68, 1);
      g.boxM(-0.20, 0.20, 0.74, 0.79, -1.12, -1.04, 2);
      // Низкий воздухозаборник в белом бампере, тонкий чёрный молдинг по кругу и утопленные узкие фонари
      g.boxM(-halfW * 0.48, halfW * 0.48, 0.22, 0.29, -halfL + 0.04, -halfL + 0.12, 2);
      g.symBoxM(halfW * 0.56, halfW * 0.72, 0.22, 0.28, -halfL + 0.04, -halfL + 0.10, 2);
      g.addSideTrim(0.42, -halfL + 0.04, halfL - 0.04, 2, 1);
      g.boxM(-halfW * 0.90, halfW * 0.90, 0.40, 0.44, -halfL + 0.05, -halfL + 0.10, 2);
      g.symBoxM(halfW * 0.50, halfW * 0.72, 0.45, 0.50, -halfL + 0.07, -halfL + 0.13, 4);
      g.symBoxM(halfW * 0.54, halfW * 0.72, 0.34, 0.39, -halfL + 0.05, -halfL + 0.10, 7);
      // Дымчатая широкая задняя панель FC3S с двумя большими красными блоками
      g.addRearPanelMask(halfW * 0.90, 0.40, 0.60, 2);
      g.symBoxM(halfW * 0.34, halfW * 0.86, 0.44, 0.57, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.70, halfW * 0.86, 0.50, 0.57, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.36, halfW * 0.48, 0.44, 0.50, halfL - 0.05, halfL, 8);
      g.boxM(-halfW * 0.80, halfW * 0.80, 0.69, 0.75, halfL - 0.18, halfL - 0.04, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.34,
        zFrontTop: 0.14,
        zRearTop: 0.74,
        zRearBase: halfL - 0.22,
        yBase: 0.74,
        yRoof: H - 0.04,
        crown: 0.036,
        baseHalfW: halfW * 0.88,
        topHalfW: halfW * 0.74,
        pillarCThick: 0.10,
        pillarKind: 2,
        rearRound: 0.74,
        flushBeltChrome: false,
      });
      g.symBoxM(halfW * 0.86, halfW + 0.02, 0.78, 0.86, -0.16, -0.05, 2);
      g.addDoorHandle(0.66, 0.34);
      g.addExhaust(-0.42, 0.21, true);
      frontBumperY = 0.29;
      rearBumperY = 0.32;
      frontPlateY = 0.24;
      rearPlateY = 0.48;
      secondaryDefault = '#1e232a';
      bumperStyle = 'integrated';
      break;
    }

    case 'silvia_s13': {
      // 1988 Nissan Silvia K's (S13): двухцветное мятно-серебристое купе с узкими проекторными фарами
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.56],
          [-0.88, 0.70],
          [-0.32, 0.76],
          [0.34, 0.78],
          [0.88, 0.76],
          [1.0, 0.68],
        ],
        botCurve: [
          [-1.0, 0.22],
          [-0.84, 0.17],
          [0.84, 0.17],
          [1.0, 0.23],
        ],
        widthCurve: [
          [-1.0, 0.90],
          [-0.84, 1.0],
          [-0.22, 1.0],
          [0.42, 1.0],
          [0.88, 0.95],
          [1.0, 0.90],
        ],
        roundFenders: 0.030,
        tumblehomeTop: 0.030,
        rockerTuck: 0.026,
        browRake: 0.058,
        noseRound: 0.032,
        hoodCrown: 0.015,
      });
      // Двухцветная окраска S13: серебристый низ и нижний бампер до y=0.38
      g.paintLowerBand(0.17, 0.37, 11);
      // Гладкая морда S13 с утопленными узкими проекторными фарами и стеклом-решёткой
      g.boxM(-halfW * 0.38, halfW * 0.38, 0.46, 0.54, -halfL + 0.08, -halfL + 0.14, 4);
      g.symBoxM(halfW * 0.40, halfW * 0.76, 0.46, 0.54, -halfL + 0.08, -halfL + 0.14, 5);
      g.symBoxM(halfW * 0.76, halfW * 0.90, 0.46, 0.54, -halfL + 0.09, -halfL + 0.17, 7);
      // Узкий чёрный прорез решётки в бампере + оранжевые поворотники + нижний воздухозаборник
      g.boxM(-halfW * 0.82, halfW * 0.82, 0.36, 0.40, -halfL + 0.05, -halfL + 0.11, 2);
      g.symBoxM(halfW * 0.52, halfW * 0.78, 0.34, 0.39, -halfL + 0.05, -halfL + 0.10, 7);
      g.boxM(-halfW * 0.50, halfW * 0.50, 0.21, 0.29, -halfL + 0.05, -halfL + 0.14, 2);
      // Широкая монолитная задняя оптика S13
      g.addRearPanelMask(halfW * 0.90, 0.42, 0.62, 2);
      g.boxM(-halfW * 0.86, halfW * 0.86, 0.46, 0.58, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.72, halfW * 0.86, 0.52, 0.58, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.34, halfW * 0.48, 0.46, 0.51, halfL - 0.05, halfL, 8);
      g.boxM(-halfW * 0.76, halfW * 0.76, 0.74, 0.80, halfL - 0.18, halfL - 0.05, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.46,
        zFrontTop: -0.02,
        zRearTop: 0.76,
        zRearBase: halfL - 0.48,
        yBase: 0.77,
        yRoof: H - 0.04,
        crown: 0.030,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.32,
        pillarCThick: 0.16,
        pillarKind: 2,
        flushBeltChrome: false,
      });
      g.symBoxM(halfW * 0.86, halfW + 0.02, 0.80, 0.87, -0.28, -0.16, 1);
      g.addDoorHandle(0.68, 0.28);
      g.addExhaust(-0.42, 0.21, true);
      frontBumperY = 0.29;
      rearBumperY = 0.32;
      frontPlateY = 0.24;
      rearPlateY = 0.50;
      secondaryDefault = '#cfd4d9';
      bumperStyle = 'integrated';
      break;
    }

    case 'galant_vr4': {
      // 1987 Mitsubishi Galant VR-4 (E39A): раллийный AWD-седан с жёлтыми туманками Hella, интеркулером и жабрами на капоте
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.70],
          [-0.90, 0.81],
          [-0.24, 0.84],
          [0.46, 0.86],
          [0.92, 0.82],
          [1.0, 0.74],
        ],
        botCurve: [
          [-1.0, 0.24],
          [-0.86, 0.18],
          [0.86, 0.18],
          [1.0, 0.24],
        ],
        widthCurve: [
          [-1.0, 0.94],
          [-0.84, 1.0],
          [-0.20, 1.0],
          [0.44, 1.0],
          [0.88, 0.97],
          [1.0, 0.93],
        ],
        roundFenders: 0.022,
        tumblehomeTop: 0.028,
        rockerTuck: 0.024,
        browRake: 0.040,
        noseRound: 0.024,
        hoodCrown: 0.015,
      });
      // Две фирменные вентиляционные прорези на капоте VR-4
      g.symBoxM(0.14, 0.38, 0.82, 0.86, -1.35, -1.04, 2);
      // Встроенный раллийный бампер: крупный алюминиевый интеркулер и круглые жёлтые ПТФ
      g.boxM(-halfW * 0.42, halfW * 0.42, 0.21, 0.35, -halfL + 0.04, -halfL + 0.14, 12);
      g.symBoxM(halfW * 0.46, halfW * 0.70, 0.24, 0.34, -halfL + 0.04, -halfL + 0.12, 2);
      g.addSymRoundLamp(halfW * 0.56, 0.29, 0.056, true, 14, true);
      // Тёмная решётка, утопленные прямоугольные фары (не торчат!), пара жёлтых фар Hella и красная эмблема
      g.addFrontGrilleMask(halfW * 0.90, 0.47, 0.61, 2);
      g.symBoxM(halfW * 0.46, halfW * 0.82, 0.49, 0.60, -halfL + 0.08, -halfL + 0.15, 5);
      g.symBoxM(halfW * 0.82, halfW * 0.92, 0.49, 0.60, -halfL + 0.09, -halfL + 0.16, 7);
      g.addSymRoundLamp(0.24, 0.51, 0.082, true, 14, true);
      g.boxM(-0.04, 0.04, 0.52, 0.57, -halfL + 0.07, -halfL + 0.11, 9);
      g.addSideTrim(0.47, -halfL + 0.08, halfL - 0.08, 2);
      // Широкая задняя оптика Galant + аккуратный спойлер на багажнике
      g.addRearPanelMask(halfW * 0.92, 0.44, 0.66, 2);
      g.symBoxM(halfW * 0.32, halfW * 0.88, 0.48, 0.62, halfL - 0.05, halfL, 6);
      g.symBoxM(halfW * 0.72, halfW * 0.88, 0.55, 0.62, halfL - 0.05, halfL, 7);
      g.symBoxM(halfW * 0.36, halfW * 0.50, 0.48, 0.54, halfL - 0.05, halfL, 8);
      g.boxM(-halfW * 0.84, halfW * 0.84, 0.84, 0.90, halfL - 0.16, halfL - 0.06, 1);
      g.carveArch(-halfWB, archR, rW, halfW - 0.29);
      g.carveArch(halfWB, archR, rW, halfW - 0.29);
      g.buildCabin({
        zFrontBase: -0.56,
        zFrontTop: -0.10,
        zRearTop: 0.90,
        zRearBase: 1.32,
        yBase: 0.84,
        yRoof: H - 0.04,
        crown: 0.030,
        baseHalfW: halfW * 0.91,
        topHalfW: halfW * 0.79,
        pillarBZn: 0.26,
        pillarCThick: 0.16,
        pillarKind: 2,
        flushBeltChrome: false,
      });
      g.symBoxM(halfW * 0.88, halfW + 0.02, 0.85, 0.93, -0.34, -0.22, 1);
      g.addDoorHandle(0.71, 0.08);
      g.addDoorHandle(0.71, 0.80);
      g.addExhaust(-0.42, 0.22, true);
      frontBumperY = 0.34;
      rearBumperY = 0.35;
      frontPlateY = 0.27;
      rearPlateY = 0.54;
      secondaryDefault = '#262b33';
      bumperStyle = 'integrated';
      break;
    }

    case 'skyline_r32_gtr': {
      // 1989 Nissan Skyline GT-R (BNR32): интегрированный бампер с сеткой интеркулера, узкие проекторы и антикрыло
      g.sculptLowerBody({
        zStart: -halfL + 0.04,
        zEnd: halfL - 0.04,
        deckCurve: [
          [-1.0, 0.64],
          [-0.88, 0.76],
          [-0.28, 0.80],
          [0.36, 0.82],
          [0.90, 0.79],
          [1.0, 0.70],
        ],
        botCurve: [
          [-1.0, 0.22],
          [-0.84, 0.17],
          [0.84, 0.17],
          [1.0, 0.23],
        ],
        widthCurve: [
          [-1.0, 0.93],
          [-0.82, 1.0],
          [-0.24, 0.98],
          [0.38, 1.0],
          [0.88, 0.96],
          [1.0, 0.92],
        ],
        roundFenders: 0.032,
        tumblehomeTop: 0.032,
        rockerTuck: 0.026,
        browRake: 0.052,
        noseRound: 0.032,
        hoodCrown: 0.016,
      });
      // Интегрированный передний бампер GT-R с большим тёмным проёмом интеркулера и прорезями N1
      g.boxM(-halfW * 0.44, halfW * 0.44, 0.19, 0.35, -halfL + 0.04, -halfL + 0.12, 2);
      g.boxM(-halfW * 0.38, halfW * 0.38, 0.21, 0.32, -halfL + 0.09, -halfL + 0.15, 12);
      g.symBoxM(halfW * 0.52, halfW * 0.82, 0.22, 0.34, -halfL + 0.04, -halfL + 0.12, 2);
      // Тонкая решётка R32 GT-R с 2 ламелями, красной эмблемой на носу и УЗКИМИ утопленными фарами
      g.boxM(-halfW * 0.36, halfW * 0.36, 0.49, 0.58, -halfL + 0.07, -halfL + 0.14, 2);
      g.boxM(-halfW * 0.36, halfW * 0.36, 0.52, 0.55, -halfL + 0.06, -halfL + 0.10, 1);
      g.boxM(-0.04, 0.04, 0.61, 0.65, -halfL + 0.12, -halfL + 0.18, 9);
      g.symBoxM(halfW * 0.38, halfW * 0.78, 0.49, 0.57, -halfL + 0.07, -halfL + 0.14, 5);
      g.symBoxM(halfW * 0.78, halfW * 0.90, 0.49, 0.57, -halfL + 0.08, -halfL + 0.16, 7);
      // Заднее антикрыло Godzilla на двух стойках
      g.symBoxM(halfW * 0.56, halfW * 0.68, 0.78, 0.96, halfL - 0.28, halfL - 0.12, 1);
      g.boxM(-halfW * 0.74, halfW * 0.74, 0.95, 1.01, halfL - 0.30, halfL - 0.06, 1);
      // Тёмная задняя панель и 4 культовых круглых фонаря R32
      g.addRearPanelMask(halfW * 0.92, 0.42, 0.64, 2);
      g.carveArch(-halfWB, archR, rW, halfW - 0.31);
      g.carveArch(halfWB, archR, rW, halfW - 0.31);
      g.buildCabin({
        zFrontBase: -0.50,
        zFrontTop: -0.04,
        zRearTop: 0.84,
        zRearBase: halfL - 0.46,
        yBase: 0.80,
        yRoof: H - 0.04,
        crown: 0.030,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.77,
        pillarBZn: 0.32,
        pillarCThick: 0.17,
        pillarKind: 2,
        flushBeltChrome: false,
      });
      g.addSymRoundLamp(halfW * 0.71, 0.53, 0.095, false, 6, true);
      g.addSymRoundLamp(halfW * 0.42, 0.53, 0.095, false, 6, true);
      g.symBoxM(halfW * 0.88, halfW + 0.02, 0.82, 0.90, -0.32, -0.20, 1);
      g.addDoorHandle(0.69, 0.32);
      g.addExhaust(-0.46, 0.21, true);
      frontBumperY = 0.34;
      rearBumperY = 0.33;
      frontPlateY = 0.27;
      rearPlateY = 0.52;
      secondaryDefault = '#262b33';
      bumperStyle = 'integrated';
      break;
    }
  }

  return {
    frontBumperY,
    rearBumperY,
    frontPlateY,
    rearPlateY,
    hasPickupBed,
    bumperStyle,
    secondaryDefault,
  };
}

/**
 * Основная точка входа для высокодетализированных воксельных 3D-машин (vs = 0.04 м).
 * Exposed-face culling + baked per-vertex Ambient Occlusion (AO) + динамические покраска/свет/обвесы/14×14 колёса.
 */
export function buildVoxelCarMesh(car: CarBaseSpecs, visual: VisualCustomization): CarMeshRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const g = new VoxelCarGrid(car, 0.04);
  const meta = sculptCarByStyle(g, car);

  let frontBmp: { zEdge: number };
  let rearBmp: { zEdge: number };
  if (meta.bumperStyle === 'chrome') {
    frontBmp = g.addBumper(true, meta.frontBumperY, g.halfW * 0.96, true);
    rearBmp = g.addBumper(false, meta.rearBumperY, g.halfW * 0.96, true);
    g.symBoxM(
      g.halfW * 0.44,
      g.halfW * 0.58,
      meta.frontBumperY - 0.08,
      meta.frontBumperY - 0.045,
      frontBmp.zEdge + 0.03,
      frontBmp.zEdge + 0.12,
      7,
    );
  } else {
    // Для интегрированных бамперов 80-х и клыков 2000GT находим реальный передний/задний край кузова
    const fIZ = g.frontMostIZ(g.NX >> 1, g.toIY(meta.frontBumperY));
    const rIZ = g.rearMostIZ(g.NX >> 1, g.toIY(meta.rearBumperY));
    frontBmp = { zEdge: fIZ >= 0 ? g.fromIZ(fIZ) - g.vs * 0.5 : -g.halfL };
    rearBmp = { zEdge: rIZ >= 0 ? g.fromIZ(rIZ) + g.vs * 0.5 : g.halfL };
    if (meta.bumperStyle === 'split_chrome') {
      // Узкие боковые хромированные клыки Toyota 2000GT (без сплошной перекладины поверх решётки)
      g.symBoxM(g.halfW * 0.56, g.halfW * 0.88, meta.frontBumperY - 0.01, meta.frontBumperY + 0.03, frontBmp.zEdge - 0.02, frontBmp.zEdge + 0.08, 3);
      g.symBoxM(g.halfW * 0.50, g.halfW * 0.84, meta.rearBumperY - 0.01, meta.rearBumperY + 0.03, rearBmp.zEdge - 0.08, rearBmp.zEdge + 0.02, 3);
    }
  }

  // === СБОРКА МЕШЕЙ С ВЫКИДЫВАНИЕМ СКРЫТЫХ ГРАНЕЙ И BAKED PER-VERTEX AO ===
  const buckets = new Map<VK, { pos: number[]; norm: number[]; col: number[] }>();
  const getBucket = (k: VK) => {
    let b = buckets.get(k);
    if (!b) {
      b = { pos: [], norm: [], col: [] };
      buckets.set(k, b);
    }
    return b;
  };
  const isOpaque = (ix: number, iy: number, iz: number) => g.get(ix, iy, iz) !== 0;

  const faces: {
    n: [number, number, number];
    corners: [number, number, number][];
    u: [number, number, number];
    v: [number, number, number];
  }[] = [
    { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], u: [0, 0, -1], v: [0, 1, 0] },
    { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], u: [1, 0, 0], v: [0, 0, -1] },
    { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], u: [1, 0, 0], v: [0, 0, 1] },
    { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], u: [1, 0, 0], v: [0, 1, 0] },
    { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], u: [-1, 0, 0], v: [0, 1, 0] },
  ];

  const aoCurve = [1.0, 0.85, 0.70, 0.56];
  const { NX, NY, NZ, vs, offX, offZ } = g;

  for (let z = 0; z < NZ; z++) {
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const k = g.get(x, y, z);
        if (k === 0) continue;
        const b = getBucket(k);
        for (const f of faces) {
          const nx = x + f.n[0];
          const ny = y + f.n[1];
          const nz = z + f.n[2];
          if (isOpaque(nx, ny, nz)) continue;
          const ao: number[] = [];
          const vp: [number, number, number][] = [];
          for (let ci = 0; ci < 4; ci++) {
            const c = f.corners[ci];
            const su = ci === 0 || ci === 3 ? -1 : 1;
            const sv = ci < 2 ? -1 : 1;
            const s1 = isOpaque(nx + f.u[0] * su, ny + f.u[1] * su, nz + f.u[2] * su) ? 1 : 0;
            const s2 = isOpaque(nx + f.v[0] * sv, ny + f.v[1] * sv, nz + f.v[2] * sv) ? 1 : 0;
            const cr = isOpaque(
              nx + f.u[0] * su + f.v[0] * sv,
              ny + f.u[1] * su + f.v[1] * sv,
              nz + f.u[2] * su + f.v[2] * sv,
            )
              ? 1
              : 0;
            const occ = s1 && s2 ? 3 : s1 + s2 + cr;
            ao.push(aoCurve[occ]);
            vp.push([offX + (x + c[0]) * vs, (y + c[1]) * vs, offZ + (z + c[2]) * vs]);
          }
          const order = ao[0] + ao[2] > ao[1] + ao[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
          for (const oi of order) {
            b.pos.push(vp[oi][0], vp[oi][1], vp[oi][2]);
            b.norm.push(f.n[0], f.n[1], f.n[2]);
            b.col.push(ao[oi], ao[oi], ao[oi]);
          }
        }
      }
    }
  }

  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 32;
  paintCanvas.height = 32;
  const paintTexture = new THREE.CanvasTexture(paintCanvas);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.primaryColor),
    roughness: 0.56,
    metalness: 0.08,
    clearcoat: 0.14,
    clearcoatRoughness: 0.35,
    vertexColors: true,
    flatShading: true,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.twoTone ? visual.secondaryColor : meta.secondaryDefault),
    roughness: 0.58,
    metalness: 0.12,
    vertexColors: true,
    flatShading: true,
  });
  // Матово-сатиновое тёмное стекло БЕЗ зеркального clearcoat — убирает белые полосы на ступеньках лобового стекла!
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1622,
    roughness: 0.44,
    metalness: 0.10,
    clearcoat: 0.0,
    vertexColors: true,
    flatShading: true,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.headlightColor),
    emissive: new THREE.Color(visual.headlightColor),
    emissiveIntensity: 0.32,
    roughness: 0.22,
    vertexColors: true,
  });
  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0xb81c18,
    emissive: 0xd9261f,
    emissiveIntensity: 0.22,
    roughness: 0.32,
    vertexColors: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2027, roughness: 0.88, vertexColors: true });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.92, vertexColors: true });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.26, metalness: 0.82, vertexColors: true });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.36, metalness: 0.62, vertexColors: true });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xe3841f, emissive: 0x8f4300, emissiveIntensity: 0.26, vertexColors: true });
  const revMat = new THREE.MeshStandardMaterial({ color: 0xebedf0, vertexColors: true });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: 0xc92a24, roughness: 0.45, vertexColors: true });
  const plateBackMat = new THREE.MeshStandardMaterial({ color: 0xefe9d9, roughness: 0.65, vertexColors: true });
  const yellowFogMat = new THREE.MeshStandardMaterial({
    color: 0xf2c92b,
    emissive: 0xc29208,
    emissiveIntensity: 0.36,
    roughness: 0.25,
    vertexColors: true,
  });

  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(visual.rimColor), roughness: 0.4, metalness: 0.52 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.92 });
  const wheelDarkMat = new THREE.MeshStandardMaterial({ color: 0x20252d, roughness: 0.86 });
  const wheelChromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.24, metalness: 0.82 });
  const kitPaintMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(visual.primaryColor), roughness: 0.56, metalness: 0.08, flatShading: true });

  const matMap: Record<Exclude<VK, 0>, THREE.Material> = {
    1: paintMat,
    2: darkMat,
    3: chromeMat,
    4: glassMat,
    5: headlightMat,
    6: brakeLightsMat,
    7: amberMat,
    8: revMat,
    9: redAccentMat,
    10: plateBackMat,
    11: secondaryMat,
    12: aluMat,
    13: interiorMat,
    14: yellowFogMat,
  };

  buckets.forEach((b, k) => {
    if (k === 0 || b.pos.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    const mesh = new THREE.Mesh(geo, matMap[k]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bodyGroup.add(mesh);
  });

  // Пиксельные японские номера спереди и сзади
  const plateTex = makePixelPlateTexture(car.year);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.55 });
  const frontDecal = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.135, 0.016), plateMat);
  frontDecal.position.set(0, meta.frontPlateY, frontBmp.zEdge - 0.012);
  const rearIZ = g.rearMostIZ(g.NX >> 1, g.toIY(meta.rearPlateY));
  const rearZ = rearIZ >= 0 ? g.fromIZ(rearIZ) + vs * 0.5 : g.halfL;
  const rearDecal = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.145, 0.016), plateMat);
  rearDecal.position.set(0, meta.rearPlateY, rearZ + 0.010);
  bodyGroup.add(frontDecal, rearDecal);

  // Свет фар и неон
  const headlightSpotL = new THREE.SpotLight(0xfff1cf, 0, 68, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotL.position.set(-g.halfW * 0.65, 0.58, -g.halfL - 0.05);
  headlightSpotL.target.position.set(-g.halfW * 0.45, -0.8, -g.halfL - 28);
  const headlightSpotR = new THREE.SpotLight(0xfff1cf, 0, 68, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotR.position.set(g.halfW * 0.65, 0.58, -g.halfL - 0.05);
  headlightSpotR.target.position.set(g.halfW * 0.45, -0.8, -g.halfL - 28);
  bodyGroup.add(headlightSpotL, headlightSpotL.target, headlightSpotR, headlightSpotR.target);

  const neonLight = new THREE.PointLight(visual.neonColor, 0, 6.5, 1.8);
  neonLight.position.set(0, 0.12, 0);
  const neonBarMat = new THREE.MeshBasicMaterial({ color: visual.neonColor });
  bodyGroup.add(neonLight);

  // Опциональные воксельные обвесы (совместимость с гаражом)
  const kitGroups = {
    street_lip: new THREE.Group(),
    gt_wing: new THREE.Group(),
    wide_rally: new THREE.Group(),
  };
  const vLip = new THREE.Mesh(new THREE.BoxGeometry(g.halfW * 1.82, 0.075, 0.14), wheelDarkMat);
  vLip.position.set(0, 0.20, frontBmp.zEdge + 0.06);
  kitGroups.street_lip.add(vLip);
  if (!meta.hasPickupBed) {
    const vDuck = new THREE.Mesh(new THREE.BoxGeometry(g.halfW * 1.72, 0.09, 0.10), kitPaintMat);
    vDuck.position.set(0, meta.rearPlateY + 0.26, rearBmp.zEdge - 0.10);
    kitGroups.gt_wing.add(vDuck);
  }
  const halfWB = car.wheelbaseM * 0.5;
  [-halfWB, halfWB].forEach((az) =>
    [-1, 1].forEach((s) => {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.06, car.wheelRadiusM * 2.15), wheelDarkMat);
      fl.position.set(s * (g.halfW + 0.02), car.wheelRadiusM * 1.15 + 0.04, az);
      kitGroups.wide_rally.add(fl);
    }),
  );
  bodyGroup.add(kitGroups.street_lip, kitGroups.gt_wing, kitGroups.wide_rally);

  // === КОЛЁСА (14×14 симметричные вращающиеся воксельные диски) ===
  const halfTrack = car.trackWidthM * 0.5;
  const rW = car.wheelRadiusM;
  const wheelPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfWB],
    [halfTrack, -halfWB],
    [-halfTrack, halfWB],
    [halfTrack, halfWB],
  ];

  const wheelStyle = getVoxelWheelStyle(car.bodyStyle);
  wheelCoords.forEach(([wx, wz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, rW, wz);
    const spin = buildVoxelWheel(rW, car.wheelWidthM, tireMat, rimMat, wheelDarkMat, wheelChromeMat, wheelStyle);
    pivot.add(spin);
    root.add(pivot);
    wheelPivots.push(pivot);
    wheelSpins.push(spin);
  });

  let triangleCount = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const geo = (obj as THREE.Mesh).geometry;
      if (geo?.index) triangleCount += geo.index.count / 3;
      else if (geo?.attributes?.position) triangleCount += geo.attributes.position.count / 3;
    }
  });
  triangleCount = Math.round(triangleCount);

  const envMats = [paintMat, secondaryMat, chromeMat, aluMat, rimMat, wheelChromeMat, kitPaintMat];

  const applyVisual = (
    vis: VisualCustomization,
    rideHeight: number,
    frontCamber: number,
    rearCamber: number,
  ) => {
    paintMat.color.set(vis.primaryColor);
    kitPaintMat.color.set(vis.primaryColor);
    secondaryMat.color.set(vis.twoTone ? vis.secondaryColor : meta.secondaryDefault);
    paintMat.roughness = vis.paintFinish === 'matte' ? 0.86 : vis.paintFinish === 'chrome' ? 0.18 : 0.56;
    paintMat.metalness = vis.paintFinish === 'chrome' ? 0.78 : vis.paintFinish === 'metallic' ? 0.42 : 0.08;
    paintMat.clearcoat = vis.paintFinish === 'matte' ? 0 : 0.14;

    rimMat.color.set(vis.rimColor);
    headlightMat.color.set(vis.headlightColor);
    headlightMat.emissive.set(vis.headlightColor);
    headlightSpotL.color.set(vis.headlightColor);
    headlightSpotR.color.set(vis.headlightColor);

    kitGroups.street_lip.visible =
      vis.aeroKit === 'street_lip' || vis.aeroKit === 'gt_wing' || vis.aeroKit === 'wide_rally';
    kitGroups.gt_wing.visible = vis.aeroKit === 'gt_wing' || vis.aeroKit === 'wide_rally';
    kitGroups.wide_rally.visible = vis.aeroKit === 'wide_rally';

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
      const offY = wheelOffsetsY[i] ?? 0;
      wheelPivots[i].position.y = rW + offY;
      wheelPivots[i].rotation.y = i < 2 ? -steerRad : 0;
      wheelSpins[i].rotation.x = wheelRots[i] ?? 0;
    }
  };

  const setEnvMap = (env: THREE.Texture | null) => {
    for (const m of envMats) {
      m.envMap = env;
      m.needsUpdate = true;
    }
  };

  const setVisualDamage = (amount: number) => {
    paintMat.clearcoatRoughness = Math.min(0.85, 0.35 + amount * 0.45);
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
  const popupSpecs: Partial<Record<CarBaseSpecs['bodyStyle'], { x: number; z: number; w: number; d: number; h: number; openRad?: number }>> = {
    toyota_2000gt: { x: g.halfW * 0.56, z: -g.halfL + 0.36, w: 0.24, d: 0.18, h: 0.10, openRad: 0.66 },
    rx7_fb: { x: g.halfW * 0.64, z: -g.halfL + 0.34, w: 0.28, d: 0.19, h: 0.12, openRad: 0.68 },
    supra_a60: { x: g.halfW * 0.65, z: -g.halfL + 0.34, w: 0.30, d: 0.19, h: 0.12, openRad: 0.68 },
    ae86_trueno: { x: g.halfW * 0.64, z: -g.halfL + 0.25, w: 0.34, d: 0.18, h: 0.11, openRad: 0.66 },
    rx7_fc: { x: g.halfW * 0.65, z: -g.halfL + 0.34, w: 0.29, d: 0.19, h: 0.12, openRad: 0.68 },
  };
  const popupPivots: THREE.Group[] = [];
  const popupSpec = popupSpecs[car.bodyStyle];
  const popupOpenRad = popupSpec?.openRad ?? 0.68;
  if (popupSpec) {
    // Вычисляем высоту кромки капота по занятому верхнему вокселю в зоне крышки,
    // чтобы закрытая крышка лежала заподлицо в цвет кузова над нишей фары.
    const lidY =
      Math.max(
        g.topOccupiedY(popupSpec.x, popupSpec.z - popupSpec.d * 0.25),
        g.topOccupiedY(popupSpec.x, popupSpec.z - popupSpec.d * 0.65),
      ) + 0.004;
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * popupSpec.x, lidY, popupSpec.z);
      const podLid = new THREE.Mesh(
        new THREE.BoxGeometry(popupSpec.w + 0.018, 0.024, popupSpec.d + 0.016),
        kitPaintMat,
      );
      podLid.position.set(0, 0.012, -popupSpec.d * 0.5);
      const podHousing = new THREE.Mesh(
        new THREE.BoxGeometry(popupSpec.w, popupSpec.h - 0.014, popupSpec.d - 0.020),
        wheelDarkMat,
      );
      podHousing.position.set(0, -popupSpec.h * 0.5 - 0.002, -(popupSpec.d - 0.012) * 0.5);
      const podLens = new THREE.Mesh(
        new THREE.BoxGeometry(popupSpec.w - 0.044, popupSpec.h - 0.040, 0.022),
        headlightMat,
      );
      // Компенсируем угол открытия, чтобы фара светила вперёд и не торчала при закрытой крышке
      podLens.position.set(0, -popupSpec.h * 0.5 - 0.002, -popupSpec.d + 0.009);
      podLens.rotation.x = -0.24;
      pivot.add(podHousing, podLid, podLens);
      bodyGroup.add(pivot);
      popupPivots.push(pivot);
    });
  }

  let popupAngle = 0;

  const updateFeatures = (dt: number, headlightsOn: boolean, _isRaining: boolean, _speedKmh: number) => {
    const targetPopup = headlightsOn ? popupOpenRad : 0;
    popupAngle += (targetPopup - popupAngle) * Math.min(1, dt * 5.2);
    for (const p of popupPivots) {
      p.rotation.x = popupAngle;
    }
  };

  return {
    root,
    bodyGroup,
    wheelPivots,
    wheelSpins,
    strutMeshes: [],
    armMeshes: [],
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
    kitGroups,
    triangleCount,
    applyVisual,
    updateSuspensionVisuals,
    updateFeatures,
    setEnvMap,
    setVisualDamage,
    dispose,
  };
}
