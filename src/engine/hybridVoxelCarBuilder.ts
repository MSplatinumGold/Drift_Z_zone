import * as THREE from 'three';
import { CarBaseSpecs, VisualCustomization } from '../types/game';
import type { CarMeshRig } from './carBuilder';

/** Коды материалов для гибридной воксельной сетки кузова */
type HVK = 0 | 1 | 2 | 3 | 5 | 6 | 7 | 8 | 9 | 11 | 12 | 13;
// 0=пусто, 1=основной кузов, 2=тёмный мат/резина/бампер, 3=хром/металл,
// 5=фара (эмиссив), 6=стоп-сигнал, 7=поворотник янтарный, 8=задний ход,
// 9=красный акцент, 11=второй цвет (двухцветный низ «панда»), 12=алюминий/интеркулер, 13=салон

function sampleCurve(pts: [number, number][], t: number): number {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) {
      const [t0, v0] = pts[i - 1];
      const [t1, v1] = pts[i];
      const u = (t - t0) / Math.max(1e-6, t1 - t0);
      return v0 + (v1 - v0) * u;
    }
  }
  return pts[pts.length - 1][1];
}

/**
 * Компактная высокоточная воксельная сетка с переменным шагом `vs` под конкретную модель
 * (0.025 м для AE86, 0.028 м для R32 GT-R) и greedy meshing с сохранением baked per-vertex AO.
 */
class HybridVoxelGrid {
  public readonly vs: number;
  public readonly NX: number;
  public readonly NY: number;
  public readonly NZ: number;
  public readonly offX: number;
  public readonly offZ: number;
  public readonly halfL: number;
  public readonly halfW: number;
  public readonly grid: Uint8Array;

  constructor(car: CarBaseSpecs, vs: number) {
    this.vs = vs;
    this.NX = Math.ceil((car.widthM + 0.14) / vs / 2) * 2;
    this.NY = Math.ceil((car.heightM + 0.10) / vs);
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

  public get(ix: number, iy: number, iz: number): HVK {
    if (ix < 0 || iy < 0 || iz < 0 || ix >= this.NX || iy >= this.NY || iz >= this.NZ) return 0;
    return this.grid[ix + this.NX * (iy + this.NY * iz)] as HVK;
  }

  public set(ix: number, iy: number, iz: number, k: HVK): void {
    if (ix < 0 || iy < 0 || iz < 0 || ix >= this.NX || iy >= this.NY || iz >= this.NZ) return;
    this.grid[ix + this.NX * (iy + this.NY * iz)] = k;
  }

  public boxM(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    k: HVK,
  ): void {
    const ix0 = Math.max(0, this.toIX(Math.min(x0, x1)));
    const ix1 = Math.min(this.NX - 1, this.toIX(Math.max(x0, x1)));
    const iy0 = Math.max(0, this.toIY(Math.min(y0, y1)));
    const iy1 = Math.min(this.NY - 1, this.toIY(Math.max(y0, y1)));
    const iz0 = Math.max(0, this.toIZ(Math.min(z0, z1)));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(Math.max(z0, z1)));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          this.set(ix, iy, iz, k);
        }
      }
    }
  }

  /** Замена только уже занятых вокселей указанного типа внутри диапазона (для чистых полос и масок) */
  public paintBand(
    y0: number,
    y1: number,
    k: HVK,
    zStart = -this.halfL,
    zEnd = this.halfL,
    onlyKind: HVK | null = 1,
  ): void {
    const iy0 = Math.max(0, this.toIY(y0));
    const iy1 = Math.min(this.NY - 1, this.toIY(y1));
    const iz0 = Math.max(0, this.toIZ(zStart));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(zEnd));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = 0; ix < this.NX; ix++) {
          const cur = this.get(ix, iy, iz);
          if (cur !== 0 && (onlyKind === null || cur === onlyKind)) {
            this.set(ix, iy, iz, k);
          }
        }
      }
    }
  }

  /** Внешний край кузова в точке (x, y) со стороны переда или зада */
  public frontMostZ(x: number, y: number): number {
    const ix = Math.max(0, Math.min(this.NX - 1, this.toIX(x)));
    const iy = Math.max(0, Math.min(this.NY - 1, this.toIY(y)));
    for (let iz = 0; iz < this.NZ; iz++) {
      if (this.get(ix, iy, iz) !== 0) return this.offZ + iz * this.vs;
    }
    return -this.halfL;
  }

  public rearMostZ(x: number, y: number): number {
    const ix = Math.max(0, Math.min(this.NX - 1, this.toIX(x)));
    const iy = Math.max(0, Math.min(this.NY - 1, this.toIY(y)));
    for (let iz = this.NZ - 1; iz >= 0; iz--) {
      if (this.get(ix, iy, iz) !== 0) return this.offZ + (iz + 1) * this.vs;
    }
    return this.halfL;
  }

  public topOccupiedY(x: number, z: number): number {
    const ix = Math.max(0, Math.min(this.NX - 1, this.toIX(x)));
    const iz = Math.max(0, Math.min(this.NZ - 1, this.toIZ(z)));
    for (let iy = this.NY - 1; iy >= 0; iy--) {
      if (this.get(ix, iy, iz) !== 0) return (iy + 1) * this.vs;
    }
    return 0.65;
  }

  /** Точная скульптура нижнего кузова с профилями крыльев, бровки и плечевой линии */
  public sculptLowerBody(opts: {
    zStart: number;
    zEnd: number;
    deckCurve: [number, number][];
    botCurve: [number, number][];
    widthCurve: [number, number][];
    haunchCurve?: [number, number][]; // локальное расширение в районе арок (например, у R32 GT-R)
    tumblehomeTop?: number;
    rockerTuck?: number;
    roundFenders?: number;
    browRake?: number;
    noseRound?: number;
    hoodCrown?: number;
    kind?: HVK;
  }): void {
    const k = opts.kind ?? 1;
    const tTop = opts.tumblehomeTop ?? 0.032;
    const rTuck = opts.rockerTuck ?? 0.028;
    const rFend = opts.roundFenders ?? 0.024;
    const nRound = opts.noseRound ?? 0.024;
    const hCrown = opts.hoodCrown ?? 0.016;
    const iz0 = Math.max(0, this.toIZ(opts.zStart));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(opts.zEnd));

    for (let iz = iz0; iz <= iz1; iz++) {
      const z = this.fromIZ(iz);
      const zn = Math.max(-1, Math.min(1, z / this.halfL));
      const yTop = sampleCurve(opts.deckCurve, zn);
      const yBot = sampleCurve(opts.botCurve, zn);
      const wBase = sampleCurve(opts.widthCurve, zn) * this.halfW;
      const haunch = opts.haunchCurve ? sampleCurve(opts.haunchCurve, zn) : 0;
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
        // Плавная «бутылка колы» в средней части высоты над арками
        if (haunch !== 0) {
          const archBand = Math.exp(-(((yr - 0.54) / 0.32) ** 2));
          hw += haunch * archBand;
        }
        if (yr < 0.24) hw -= rTuck * ((0.24 - yr) / 0.24) ** 1.5;
        if (yr > 0.72) hw -= tTop * ((yr - 0.72) / 0.28) ** 1.4;
        if (rFend > 0 && yr > 0.84) {
          const f = (yr - 0.84) / 0.16;
          hw -= rFend * f * f;
        }
        if (nRound > 0) {
          const dEnd = Math.min(z - opts.zStart, opts.zEnd - z);
          if (dEnd < nRound * 1.5 && yr > 0.78) {
            const ef = 1 - Math.min(1, dEnd / (nRound * 1.5));
            hw -= nRound * ef * ef * 0.55;
          }
        }
        const ix0 = Math.max(0, this.toIX(-hw));
        const ix1 = Math.min(this.NX - 1, this.toIX(hw));
        for (let ix = ix0; ix <= ix1; ix++) {
          const xAbs = Math.abs(this.fromIX(ix));
          if (hCrown > 0 && y > yTop) {
            const xn = xAbs / Math.max(0.05, hw);
            const crownY = yTop + hCrown * Math.max(0, 1 - xn * xn);
            if (y > crownY) continue;
          }
          this.set(ix, iy, iz, k);
        }
      }
    }
  }

  /** Чистый круглый вырез колёсной арки с внутренней тёмной подкрыльной стенкой */
  public carveArch(zCenter: number, rArch: number, centerY: number, innerX: number): void {
    const iz0 = Math.max(0, this.toIZ(zCenter - rArch));
    const iz1 = Math.min(this.NZ - 1, this.toIZ(zCenter + rArch));
    const iy0 = Math.max(0, this.toIY(0));
    const iy1 = Math.min(this.NY - 1, this.toIY(centerY + rArch));
    const r2 = rArch * rArch;
    const rBack2 = (rArch + 0.03) * (rArch + 0.03);
    for (let iz = iz0; iz <= iz1; iz++) {
      const dz = this.fromIZ(iz) - zCenter;
      for (let iy = iy0; iy <= iy1; iy++) {
        const dy = Math.max(0, this.fromIY(iy) - centerY);
        const d2 = dz * dz + dy * dy;
        for (let ix = 0; ix < this.NX; ix++) {
          const xAbs = Math.abs(this.fromIX(ix));
          if (xAbs >= innerX && d2 <= r2) {
            this.set(ix, iy, iz, 0);
          } else if (xAbs >= innerX - this.vs * 1.6 && xAbs < innerX && d2 <= rBack2) {
            if (this.get(ix, iy, iz) !== 0) this.set(ix, iy, iz, 2);
          }
        }
      }
    }
  }

  /**
   * Сборка оптимизированных мешей по типам материалов с greedy meshing и baked per-vertex AO.
   * Объединяет соседние компланарные грани с одинаковым материалом и одинаковой четверкой AO.
   */
  public buildGreedyBuckets(): Map<HVK, { pos: number[]; norm: number[]; col: number[] }> {
    const buckets = new Map<HVK, { pos: number[]; norm: number[]; col: number[] }>();
    const getBucket = (k: HVK) => {
      let b = buckets.get(k);
      if (!b) {
        b = { pos: [], norm: [], col: [] };
        buckets.set(k, b);
      }
      return b;
    };
    const { NX, NY, NZ, vs, offX, offZ } = this;
    const dims = [NX, NY, NZ];
    const aoCurve = [1.0, 0.86, 0.72, 0.58];
    const isOpaque = (x: number, y: number, z: number) => this.get(x, y, z) !== 0;

    // 6 ориентаций: ось нормали d (0=X,1=Y,2=Z), знак s (+1/-1)
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3;
      const v = (d + 2) % 3;
      const wU = dims[u];
      const wV = dims[v];
      const wD = dims[d];
      const mask = new Int32Array(wU * wV);

      for (const s of [-1, 1] as const) {
        const normal: [number, number, number] = [0, 0, 0];
        normal[d] = s;

        for (let slice = 0; slice < wD; slice++) {
          mask.fill(0);
          for (let iv = 0; iv < wV; iv++) {
            for (let iu = 0; iu < wU; iu++) {
              const p = [0, 0, 0];
              p[d] = slice;
              p[u] = iu;
              p[v] = iv;
              const k = this.get(p[0], p[1], p[2]);
              if (k === 0) continue;
              const nP = [p[0] + normal[0], p[1] + normal[1], p[2] + normal[2]];
              if (isOpaque(nP[0], nP[1], nP[2])) continue;

              // Вычисляем AO на 4 углах (00, 10, 11, 01 в осях iu, iv)
              let aoCode = 0;
              for (let c = 0; c < 4; c++) {
                const du = c === 1 || c === 2 ? 1 : -1;
                const dv = c === 2 || c === 3 ? 1 : -1;
                const p1 = [nP[0], nP[1], nP[2]];
                p1[u] += du;
                const p2 = [nP[0], nP[1], nP[2]];
                p2[v] += dv;
                const p3 = [nP[0], nP[1], nP[2]];
                p3[u] += du;
                p3[v] += dv;
                const s1 = isOpaque(p1[0], p1[1], p1[2]) ? 1 : 0;
                const s2 = isOpaque(p2[0], p2[1], p2[2]) ? 1 : 0;
                const cr = isOpaque(p3[0], p3[1], p3[2]) ? 1 : 0;
                const occ = s1 && s2 ? 3 : s1 + s2 + cr;
                aoCode |= occ << (c * 2);
              }
              mask[iu + wU * iv] = (k << 8) | aoCode | (1 << 20);
            }
          }

          // Жадное объединение прямоугольников в маске
          for (let iv = 0; iv < wV; iv++) {
            for (let iu = 0; iu < wU; ) {
              const key = mask[iu + wU * iv];
              if (key === 0) {
                iu++;
                continue;
              }
              let ww = 1;
              while (iu + ww < wU && mask[iu + ww + wU * iv] === key) ww++;
              let hh = 1;
              outer: while (iv + hh < wV) {
                for (let x = 0; x < ww; x++) {
                  if (mask[iu + x + wU * (iv + hh)] !== key) break outer;
                }
                hh++;
              }
              for (let y = 0; y < hh; y++) {
                for (let x = 0; x < ww; x++) {
                  mask[iu + x + wU * (iv + y)] = 0;
                }
              }

              const k = ((key >> 8) & 0xfff) as HVK;
              const ao0 = aoCurve[key & 3];
              const ao1 = aoCurve[(key >> 2) & 3];
              const ao2 = aoCurve[(key >> 4) & 3];
              const ao3 = aoCurve[(key >> 6) & 3];

              const dPos = slice + (s > 0 ? 1 : 0);
              const base = [0, 0, 0];
              base[d] = dPos;
              base[u] = iu;
              base[v] = iv;
              const duVec = [0, 0, 0];
              duVec[u] = ww;
              const dvVec = [0, 0, 0];
              dvVec[v] = hh;

              const toWorld = (idx: [number, number, number]): [number, number, number] => [
                offX + idx[0] * vs,
                idx[1] * vs,
                offZ + idx[2] * vs,
              ];
              const c0 = toWorld([base[0], base[1], base[2]]);
              const c1 = toWorld([base[0] + duVec[0], base[1] + duVec[1], base[2] + duVec[2]]);
              const c2 = toWorld([
                base[0] + duVec[0] + dvVec[0],
                base[1] + duVec[1] + dvVec[1],
                base[2] + duVec[2] + dvVec[2],
              ]);
              const c3 = toWorld([base[0] + dvVec[0], base[1] + dvVec[1], base[2] + dvVec[2]]);

              const b = getBucket(k);
              // Проверяем ориентацию (u × v == d), чтобы для s > 0 был CCW-порядок наружу
              const tri = s > 0
                ? (ao0 + ao2 > ao1 + ao3 ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0])
                : (ao0 + ao2 > ao1 + ao3 ? [0, 2, 1, 0, 3, 2] : [1, 3, 2, 1, 0, 3]);
              const verts = [c0, c1, c2, c3];
              const aos = [ao0, ao1, ao2, ao3];
              for (const oi of tri) {
                b.pos.push(verts[oi][0], verts[oi][1], verts[oi][2]);
                b.norm.push(normal[0], normal[1], normal[2]);
                b.col.push(aos[oi], aos[oi], aos[oi]);
              }

              iu += ww;
            }
          }
        }
      }
    }
    return buckets;
  }
}

/** Вспомогательный билдер ориентированных гладких квадов с гарантированной внешней нормалью */
class QuadBuilder {
  public readonly pos: number[] = [];
  public readonly norm: number[] = [];
  public readonly uv: number[] = [];

  public addQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    hintNormal: [number, number, number],
  ): void {
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const acx = c[0] - a[0];
    const acy = c[1] - a[1];
    const acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const dot = nx * hintNormal[0] + ny * hintNormal[1] + nz * hintNormal[2];
    const verts = dot >= 0 ? [a, b, c, d] : [a, d, c, b];
    const uvs: [number, number][] = dot >= 0
      ? [[0, 0], [1, 0], [1, 1], [0, 1]]
      : [[0, 0], [0, 1], [1, 1], [1, 0]];
    if (dot < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const order = [0, 1, 2, 0, 2, 3];
    for (const i of order) {
      this.pos.push(verts[i][0], verts[i][1], verts[i][2]);
      this.norm.push(nx, ny, nz);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
  }

  public toGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return geo;
  }
}

/** Прямой отрезок-стойка (например, стойки A/B/C и ножки зеркал/антикрыла) */
function makeBeam(
  a: THREE.Vector3,
  b: THREE.Vector3,
  w: number,
  d: number,
  mat: THREE.Material,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Полукольцо окантовки колёсной арки (замена кирпичных прямоугольников) */
function makeArchFlare(
  rInner: number,
  rOuter: number,
  depth: number,
  mat: THREE.Material,
  arcStart = 0.08,
  arcEnd = Math.PI - 0.08,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const segs = 18;
  shape.moveTo(Math.cos(arcStart) * rOuter, Math.sin(arcStart) * rOuter);
  for (let i = 1; i <= segs; i++) {
    const a = arcStart + ((arcEnd - arcStart) * i) / segs;
    shape.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
  }
  for (let i = segs; i >= 0; i--) {
    const a = arcStart + ((arcEnd - arcStart) * i) / segs;
    shape.lineTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-depth * 0.5, 0, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Пиксельная текстура японского номера */
function makePlateTexture(year: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ede8d6';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#1b4730';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 56);
  ctx.fillStyle = '#163d28';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('品川 55', 64, 24);
  ctx.font = 'bold 28px monospace';
  const yy = String(year).slice(-2);
  ctx.fillText(`19-${yy}`, 64, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Чёткая текстура шильдика/эмблемы (TRUENO, GT-R, SKYLINE) */
function makeBadgeTexture(
  text: string,
  bg: string,
  fg: string,
  accent?: string,
  w = 128,
  h = 40,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (accent) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }
  ctx.fillStyle = fg;
  ctx.font = `bold ${Math.round(h * 0.58)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Боковое зеркало на наклонной ножке с тёмным стеклом */
function addSideMirror(
  parent: THREE.Group,
  xEdge: number,
  yBase: number,
  zPos: number,
  mat: THREE.Material,
  darkMat: THREE.Material,
  glassMat: THREE.Material,
): void {
  [-1, 1].forEach((side) => {
    const g = new THREE.Group();
    // Треугольное основание на углу двери
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.082, 0.095), darkMat);
    base.position.set(side * (xEdge + 0.008), yBase + 0.038, zPos);
    g.add(base);
    const stalk = makeBeam(
      new THREE.Vector3(side * (xEdge + 0.012), yBase + 0.025, zPos),
      new THREE.Vector3(side * (xEdge + 0.085), yBase + 0.052, zPos + 0.012),
      0.028,
      0.048,
      darkMat,
    );
    g.add(stalk);
    const capGeo = new THREE.BoxGeometry(0.118, 0.086, 0.115);
    const cap = new THREE.Mesh(capGeo, mat);
    cap.position.set(side * (xEdge + 0.112), yBase + 0.068, zPos + 0.018);
    cap.rotation.y = side * -0.14;
    cap.castShadow = true;
    cap.receiveShadow = true;
    g.add(cap);
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.062), glassMat);
    mirror.position.set(side * (xEdge + 0.112), yBase + 0.068, zPos + 0.077);
    mirror.rotation.y = side * -0.14;
    g.add(mirror);
    parent.add(g);
  });
}

/** Список кузовов с готовым гибридным воксельным прототипом (Эпохи V–VII) */
export const HYBRID_VOXEL_STYLES: ReadonlySet<CarBaseSpecs['bodyStyle']> = new Set([
  'ae86_trueno',
  'rx7_fc',
  'galant_vr4',
  'silvia_s13',
  'skyline_r32_gtr',
  'civic_eg6',
  'rx7_fd',
  'impreza_gc8',
  'honda_nsx',
  'skyline_r33_gtr',
  'civic_ek9',
  'silvia_s15',
  'lancer_evo6',
  'honda_s2000',
  'skyline_r34_gtr',
]);

/** Машины Эпохи VI строятся исключительно в новом гибридном вокселе */
export const ERA6_HYBRID_ONLY_STYLES: ReadonlySet<CarBaseSpecs['bodyStyle']> = new Set([
  'civic_eg6',
  'rx7_fd',
  'impreza_gc8',
  'honda_nsx',
  'skyline_r33_gtr',
]);

/** Машины Эпохи VII строятся исключительно в новом гибридном вокселе */
export const ERA7_HYBRID_ONLY_STYLES: ReadonlySet<CarBaseSpecs['bodyStyle']> = new Set([
  'civic_ek9',
  'silvia_s15',
  'lancer_evo6',
  'honda_s2000',
  'skyline_r34_gtr',
]);

/** Прозрачная декаль для надписей на кузове (Savanna RX-7, Turbo, K's) */
function makeTransparentBadgeTexture(
  text: string,
  fg: string,
  w = 256,
  h = 48,
  italic = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = fg;
  ctx.font = `${italic ? 'italic ' : ''}bold ${Math.round(h * 0.66)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Текстура защитной крышки/рассеивателя раллийных фар HELLA (жёлтая для VR-4, белая для GC8) */
function makeHellaCapTexture(bg = '#f2c71f'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#181a1f';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 46, 88, 36);
  ctx.fillStyle = '#181a1f';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HELLA', 64, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Гладкое многосоставное колесо (Watanabe 8-спиц, GT-R 5/6-спиц, Enkei rally, BBS mesh) с тормозным диском */
function buildHybridWheel(
  radius: number,
  width: number,
  style: 'watanabe_8' | 'gtr_5' | 'gtr_6' | 'rally_white' | 'mesh_bbs',
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  lipMat: THREE.Material,
  darkMat: THREE.Material,
  rotorMat: THREE.Material,
  caliperMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const rRim = radius * 0.67;

  // Шина с лёгкой фаской профиля
  const prof = [
    new THREE.Vector2(rRim - 0.008, -width * 0.45),
    new THREE.Vector2(radius * 0.90, -width * 0.50),
    new THREE.Vector2(radius, -width * 0.44),
    new THREE.Vector2(radius, width * 0.44),
    new THREE.Vector2(radius * 0.90, width * 0.50),
    new THREE.Vector2(rRim - 0.008, width * 0.45),
  ];
  const tireGeo = new THREE.LatheGeometry(prof, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  g.add(tire);

  // Внутренняя бочка и полированная полка обода
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rRim, rRim, width * 0.80, 24, 1, true),
    darkMat,
  );
  barrel.rotation.z = Math.PI / 2;
  g.add(barrel);

  const lipProf = [
    new THREE.Vector2(rRim * 0.90, 0),
    new THREE.Vector2(rRim * 1.03, 0),
    new THREE.Vector2(rRim * 1.03, 0.030),
    new THREE.Vector2(rRim * 0.93, 0.024),
  ];
  const lipGeo = new THREE.LatheGeometry(lipProf, 24);
  lipGeo.rotateZ(Math.PI / 2);
  [-1, 1].forEach((side) => {
    const lip = new THREE.Mesh(lipGeo, style === 'watanabe_8' ? lipMat : rimMat);
    lip.position.x = side * (width * 0.40);
    if (side < 0) lip.rotation.y = Math.PI;
    g.add(lip);
  });

  // Тормозной диск и суппорт за спицами
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(rRim * 0.72, rRim * 0.72, 0.026, 20),
    rotorMat,
  );
  rotor.rotation.z = Math.PI / 2;
  g.add(rotor);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.056, rRim * 0.42, rRim * 0.24), caliperMat);
  caliper.position.set(0, rRim * 0.36, -rRim * 0.40);
  g.add(caliper);

  // Центральная ступица и спицы на обеих сторонах диска
  const spokeCount =
    style === 'watanabe_8'
      ? 8
      : style === 'rally_white'
        ? 10
        : style === 'mesh_bbs'
          ? 12
          : style === 'gtr_6'
            ? 6
            : 5;
  [-1, 1].forEach((side) => {
    const faceX = side * (width * 0.34);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(rRim * 0.24, rRim * 0.26, 0.048, 16),
      rimMat,
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.x = faceX;
    g.add(hub);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(rRim * 0.13, rRim * 0.13, 0.056, 12),
      darkMat,
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = faceX;
    g.add(cap);

    if (style === 'mesh_bbs') {
      // Перекрестная сетка BBS (два смещённых кольца тонких спиц)
      for (let i = 0; i < spokeCount; i++) {
        const ang = (Math.PI * 2 * i) / spokeCount;
        const rMid = rRim * 0.56;
        for (const tilt of [-0.36, 0.36]) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.018, rRim * 0.72, 0.012), rimMat);
          spoke.position.set(faceX - side * 0.008, Math.cos(ang) * rMid, Math.sin(ang) * rMid);
          spoke.rotation.x = -ang + tilt;
          g.add(spoke);
        }
      }
      const meshRing = new THREE.Mesh(new THREE.TorusGeometry(rRim * 0.62, 0.012, 8, 24), lipMat);
      meshRing.rotation.y = Math.PI / 2;
      meshRing.position.x = faceX;
      g.add(meshRing);
    } else {
      for (let i = 0; i < spokeCount; i++) {
        const ang = (Math.PI * 2 * i) / spokeCount;
        const spokeW =
          style === 'watanabe_8'
            ? 0.028
            : style === 'rally_white'
              ? 0.022
              : style === 'gtr_6'
                ? 0.044
                : 0.048;
        const spokeD = style === 'gtr_5' || style === 'gtr_6' ? 0.028 : 0.024;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(spokeD, rRim * 0.76, spokeW), rimMat);
        const rMid = rRim * 0.56;
        spoke.position.set(faceX - side * 0.008, Math.cos(ang) * rMid, Math.sin(ang) * rMid);
        spoke.rotation.x = -ang;
        spoke.rotation.z = side * (style === 'gtr_5' || style === 'gtr_6' ? -0.10 : -0.04);
        g.add(spoke);
      }
    }
  });

  return g;
}

/** Гладкое многослойное остекление кабины без воксельных ступенек + тонкие стойки + салон */
function buildSmoothGreenhouse(
  parent: THREE.Group,
  opts: {
    zFrontBase: number;
    zFrontTop: number;
    zRearTop: number;
    zRearBase: number;
    yBase: number;
    yRoof: number;
    baseHalfW: number;
    topHalfW: number;
    pillarBZn?: number; // доля длины крыши для B-стойки
    pillarCWidth: number;
    rearQuarterBody?: boolean; // у AE86 и R32 характерная толстая C-стойка
    crown?: number;
  },
  paintMat: THREE.Material,
  glassMat: THREE.Material,
  sealMat: THREE.Material,
  _interiorMat: THREE.Material,
): void {
  const {
    zFrontBase,
    zFrontTop,
    zRearTop,
    zRearBase,
    yBase,
    yRoof,
    baseHalfW,
    topHalfW,
    pillarCWidth,
    crown = 0.024,
  } = opts;
  const sink = 0.032; // лёгкое заглубление в деку кузова против щелей
  const yB = yBase - sink;

  // 1) Гладкое лобовое стекло (с лёгкой окантовкой-резинкой)
  const frontGlass = new QuadBuilder();
  frontGlass.addQuad(
    [-baseHalfW * 0.96, yB, zFrontBase],
    [baseHalfW * 0.96, yB, zFrontBase],
    [topHalfW * 0.96, yRoof, zFrontTop],
    [-topHalfW * 0.96, yRoof, zFrontTop],
    [0, 0.6, -0.8],
  );
  parent.add(new THREE.Mesh(frontGlass.toGeometry(), glassMat));

  // 2) Гладкое заднее стекло
  const rearGlass = new QuadBuilder();
  rearGlass.addQuad(
    [baseHalfW * 0.95, yB, zRearBase],
    [-baseHalfW * 0.95, yB, zRearBase],
    [-topHalfW * 0.95, yRoof, zRearTop],
    [topHalfW * 0.95, yRoof, zRearTop],
    [0, 0.6, 0.8],
  );
  parent.add(new THREE.Mesh(rearGlass.toGeometry(), glassMat));

  // 3) Боковые стёкла (левое / правое) — монолитное гладкое стекло с резиной снизу и сверху
  const sideGlass = new QuadBuilder();
  const zSideRearBot = opts.rearQuarterBody ? zRearBase - 0.18 : zRearBase;
  const zSideRearTop = opts.rearQuarterBody ? zRearTop - 0.02 : zRearTop;
  [-1, 1].forEach((s) => {
    sideGlass.addQuad(
      [s * baseHalfW, yB, zFrontBase + 0.04],
      [s * baseHalfW, yB, zSideRearBot],
      [s * topHalfW, yRoof, zSideRearTop],
      [s * topHalfW, yRoof, zFrontTop + 0.02],
      [s, 0.25, 0],
    );
  });
  parent.add(new THREE.Mesh(sideGlass.toGeometry(), glassMat));

  // 4) Окрашенная крыша с мягким профилем-короной (не плоская плита)
  const roofShape = new THREE.Shape();
  const rLen = zRearTop - zFrontTop;
  roofShape.moveTo(-topHalfW - 0.015, 0);
  roofShape.quadraticCurveTo(0, crown + 0.026, topHalfW + 0.015, 0);
  roofShape.lineTo(topHalfW + 0.012, -0.028);
  roofShape.lineTo(-topHalfW - 0.012, -0.028);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: rLen + 0.02,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.010,
    bevelSegments: 2,
  });
  roofGeo.translate(0, yRoof - 0.002, zFrontTop - 0.01);
  const roof = new THREE.Mesh(roofGeo, paintMat);
  roof.castShadow = true;
  roof.receiveShadow = true;
  parent.add(roof);

  // 5) Чёрные резиновые уплотнители по периметру лобового/заднего и нижнему канту боковых стёкол
  [-1, 1].forEach((s) => {
    parent.add(
      makeBeam(
        new THREE.Vector3(s * (baseHalfW + 0.005), yBase + 0.006, zFrontBase + 0.02),
        new THREE.Vector3(s * (baseHalfW + 0.005), yBase + 0.006, zRearBase - 0.02),
        0.022,
        0.024,
        sealMat,
      ),
    );
    parent.add(
      makeBeam(
        new THREE.Vector3(s * (topHalfW + 0.004), yRoof - 0.006, zFrontTop + 0.02),
        new THREE.Vector3(s * (topHalfW + 0.004), yRoof - 0.006, zRearTop - 0.02),
        0.026,
        0.024,
        sealMat,
      ),
    );
    // Тонкие окрашенные A-стойки (верхняя точка утоплена в кромку крыши без торчащих углов)
    parent.add(
      makeBeam(
        new THREE.Vector3(s * baseHalfW, yB, zFrontBase + 0.008),
        new THREE.Vector3(s * (topHalfW - 0.004), yRoof - 0.016, zFrontTop + 0.016),
        0.042,
        0.044,
        paintMat,
      ),
    );
    // Центральная B-стойка (чёрный уплотнитель или окрашенная)
    const bFrac = opts.pillarBZn ?? 0.56;
    const zBTop = zFrontTop + (zRearTop - zFrontTop) * bFrac;
    const zBBot = zBTop - 0.04;
    parent.add(
      makeBeam(
        new THREE.Vector3(s * (baseHalfW + 0.003), yB, zBBot),
        new THREE.Vector3(s * (topHalfW + 0.001), yRoof - 0.012, zBTop),
        0.032,
        opts.rearQuarterBody ? 0.072 : 0.048,
        opts.rearQuarterBody ? paintMat : sealMat,
      ),
    );
    // Окрашенные C-стойки (утоплены в кромку крыши)
    parent.add(
      makeBeam(
        new THREE.Vector3(s * (baseHalfW + 0.001), yB, zRearBase - 0.055),
        new THREE.Vector3(s * (topHalfW - 0.004), yRoof - 0.018, zRearTop - 0.022),
        0.044,
        pillarCWidth,
        paintMat,
      ),
    );
  });
  // Верхняя/нижняя кромки-уплотнители лобового и заднего стекла
  parent.add(
    makeBeam(
      new THREE.Vector3(-baseHalfW * 0.96, yBase + 0.006, zFrontBase - 0.004),
      new THREE.Vector3(baseHalfW * 0.96, yBase + 0.006, zFrontBase - 0.004),
      0.024,
      0.026,
      sealMat,
    ),
  );
  parent.add(
    makeBeam(
      new THREE.Vector3(-topHalfW * 0.96, yRoof - 0.002, zFrontTop - 0.006),
      new THREE.Vector3(topHalfW * 0.96, yRoof - 0.002, zFrontTop - 0.006),
      0.026,
      0.026,
      sealMat,
    ),
  );
  parent.add(
    makeBeam(
      new THREE.Vector3(-baseHalfW * 0.95, yBase + 0.006, zRearBase + 0.004),
      new THREE.Vector3(baseHalfW * 0.95, yBase + 0.006, zRearBase + 0.004),
      0.024,
      0.026,
      sealMat,
    ),
  );
}

/**
 * Построение гибридных воксельных моделей для Эпох V–VII (1984–2001):
 *  - Эпоха V: `ae86_trueno` (0.025), `rx7_fc` (0.026), `galant_vr4` (0.028), `silvia_s13` (0.026), `skyline_r32_gtr` (0.028)
 *  - Эпоха VI: `civic_eg6` (0.025), `rx7_fd` (0.025), `impreza_gc8` (0.027), `honda_nsx` (0.026), `skyline_r33_gtr` (0.028)
 *  - Эпоха VII: `civic_ek9` (0.025), `silvia_s15` (0.026), `lancer_evo6` (0.027), `honda_s2000` (0.025), `skyline_r34_gtr` (0.028)
 * Кузов — высокодетализированный воксельный меш с greedy meshing и AO;
 * стёкла, стойки, арки, фары, фонари, зеркала, спойлер, декали и диски — гладкие многосоставные акценты.
 */
export function buildHybridVoxelCarMesh(car: CarBaseSpecs, visual: VisualCustomization): CarMeshRig {
  const bs = car.bodyStyle;
  const vs =
    bs === 'ae86_trueno' || bs === 'civic_eg6' || bs === 'rx7_fd' || bs === 'civic_ek9' || bs === 'honda_s2000'
      ? 0.025
      : bs === 'rx7_fc' || bs === 'silvia_s13' || bs === 'honda_nsx' || bs === 'silvia_s15'
        ? 0.026
        : bs === 'impreza_gc8' || bs === 'lancer_evo6'
          ? 0.027
          : 0.028;

  const isMetallicStock =
    bs === 'skyline_r32_gtr' ||
    bs === 'skyline_r33_gtr' ||
    bs === 'skyline_r34_gtr' ||
    bs === 'galant_vr4' ||
    bs === 'silvia_s13' ||
    bs === 'silvia_s15' ||
    bs === 'impreza_gc8';
  const baseMetal =
    bs === 'skyline_r34_gtr'
      ? 0.54
      : bs === 'skyline_r33_gtr'
        ? 0.50
        : bs === 'skyline_r32_gtr' || bs === 'galant_vr4'
          ? 0.45
          : bs === 'silvia_s15'
            ? 0.42
            : bs === 'impreza_gc8'
              ? 0.34
              : bs === 'silvia_s13'
                ? 0.28
                : 0.16;
  const baseRough =
    bs === 'skyline_r34_gtr' ||
    bs === 'skyline_r33_gtr' ||
    bs === 'rx7_fd' ||
    bs === 'honda_nsx' ||
    bs === 'civic_eg6' ||
    bs === 'civic_ek9' ||
    bs === 'honda_s2000' ||
    bs === 'silvia_s15' ||
    bs === 'lancer_evo6'
      ? 0.26
      : bs === 'skyline_r32_gtr' || bs === 'galant_vr4' || bs === 'impreza_gc8'
        ? 0.29
        : 0.36;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const g = new HybridVoxelGrid(car, vs);
  const { halfL, halfW } = g;
  const halfWB = car.wheelbaseM * 0.5;
  const halfTrack = car.trackWidthM * 0.5;
  const H = car.heightM;
  const rW = car.wheelRadiusM;
  const archR = rW + 0.048;

  const secondaryDefault =
    bs === 'silvia_s13'
      ? '#b8bfc7'
      : bs === 'ae86_trueno'
        ? '#1c2026'
        : '#262b33';

  // === МАТЕРИАЛЫ ===
  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 32;
  paintCanvas.height = 32;
  const paintTexture = new THREE.CanvasTexture(paintCanvas);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.primaryColor),
    roughness: baseRough,
    metalness: baseMetal,
    clearcoat: isMetallicStock ? 0.62 : 0.50,
    clearcoatRoughness: 0.16,
    vertexColors: true,
    flatShading: true,
  });
  // Невоксельные гладкие окрашенные элементы (крыша, стойки, зеркала, крышки фар, антикрыло)
  const smoothPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.primaryColor),
    roughness: Math.max(0.18, baseRough - 0.06),
    metalness: baseMetal,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.twoTone ? visual.secondaryColor : secondaryDefault),
    roughness: bs === 'silvia_s13' ? 0.34 : 0.62,
    metalness: bs === 'silvia_s13' ? 0.42 : 0.10,
    vertexColors: true,
    flatShading: true,
  });
  const smoothSecondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.twoTone ? visual.secondaryColor : secondaryDefault),
    roughness: bs === 'silvia_s13' ? 0.28 : 0.58,
    metalness: bs === 'silvia_s13' ? 0.46 : 0.10,
    clearcoat: bs === 'silvia_s13' ? 0.60 : 0.15,
  });
  const smoothDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.76,
    metalness: 0.12,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1b2027,
    roughness: 0.84,
    vertexColors: true,
  });
  const sealMat = new THREE.MeshStandardMaterial({
    color: 0x111419,
    roughness: 0.82,
    metalness: 0.08,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f26,
    roughness: 0.94,
    vertexColors: true,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x06090e,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.55,
  });
  const clearLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce6f2,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    clearcoat: 1.0,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.headlightColor),
    emissive: new THREE.Color(visual.headlightColor),
    emissiveIntensity: 0.45,
    roughness: 0.16,
  });
  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0xb81a18,
    emissive: 0xe3241c,
    emissiveIntensity: 0.30,
    roughness: 0.24,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdde3ea,
    roughness: 0.18,
    metalness: 0.90,
    vertexColors: true,
  });
  const smoothChromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e7ee,
    roughness: 0.16,
    metalness: 0.92,
  });
  const aluMat = new THREE.MeshStandardMaterial({
    color: 0xbec6d0,
    roughness: 0.32,
    metalness: 0.78,
    vertexColors: true,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xe3841f,
    emissive: 0x9c4800,
    emissiveIntensity: 0.28,
    roughness: 0.28,
  });
  const revMat = new THREE.MeshStandardMaterial({ color: 0xeef1f5, roughness: 0.26 });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: 0xc92a24, roughness: 0.36 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.rimColor),
    roughness: 0.32,
    metalness: 0.68,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0xd4d9df,
    roughness: 0.22,
    metalness: 0.86,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.92 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x8f97a3, roughness: 0.38, metalness: 0.80 });
  const yellowFogMat = new THREE.MeshStandardMaterial({
    color: 0xf2c71f,
    emissive: 0xc29208,
    emissiveIntensity: 0.38,
    roughness: 0.22,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color:
      bs === 'ae86_trueno'
        ? 0x4b525d
        : bs === 'galant_vr4' ||
            bs === 'honda_nsx' ||
            bs === 'civic_eg6' ||
            bs === 'civic_ek9' ||
            bs === 'lancer_evo6' ||
            bs === 'rx7_fd'
          ? 0x9c1e1e
          : bs === 'impreza_gc8' || bs === 'skyline_r33_gtr' || bs === 'skyline_r34_gtr'
            ? 0xb8922c
            : 0x262c36,
    roughness: 0.44,
    metalness: 0.58,
  });

  // Скульптура кузова конкретной модели + гладкие акценты
  const popupPivots: THREE.Group[] = [];
  let popupOpenRad = 0.64;
  let frontPlateY = 0.25;
  let rearPlateY = 0.50;
  let frontZEdge = -halfL + 0.04;
  let rearZEdge = halfL - 0.04;
  const extraDisposables: THREE.Texture[] = [];

  if (bs === 'ae86_trueno') {
    // === 1984 TOYOTA SPRINTER TRUENO (AE86 GT-Apex), vs = 0.025 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.53],
        [-0.90, 0.60],
        [-0.80, 0.65],
        [-0.26, 0.73],
        [0.34, 0.76],
        [0.90, 0.74],
        [1.0, 0.64],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.84, 0.17],
        [0.84, 0.17],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.92],
        [-0.84, 1.0],
        [-0.18, 0.99],
        [0.44, 1.0],
        [0.88, 0.95],
        [1.0, 0.90],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.60, 0.015],
        [0.0, -0.012],
        [0.58, 0.020],
        [1.0, 0.0],
      ],
      roundFenders: 0.020,
      tumblehomeTop: 0.028,
      rockerTuck: 0.022,
      browRake: 0.036,
      noseRound: 0.018,
      hoodCrown: 0.014,
    });
    // Классическая раскраска «панда»: тёмный низ + тонкая белая полоса + чёрный молдинг
    g.paintBand(0.16, 0.375, 11);
    g.paintBand(0.425, 0.465, 2);
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.28);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.28);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.50);

    // Гладкий интегрированный передний бампер, сплиттер, решётка и поворотники
    const fNoseTop = g.frontMostZ(0, 0.46);
    const fBumper = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.94, 0.16, 0.16),
      smoothDarkMat,
    );
    fBumper.position.set(0, 0.27, frontZEdge + 0.072);
    fBumper.castShadow = true;
    bodyGroup.add(fBumper);
    // Тонкая нижняя губа AE86
    const fLip = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.88, 0.035, 0.10),
      sealMat,
    );
    fLip.position.set(0, 0.185, frontZEdge + 0.045);
    bodyGroup.add(fLip);
    // Белая полоса между бампером и решёткой + чёрная окантовка решётки
    const wStrip = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.94, 0.042, 0.06),
      smoothPaintMat,
    );
    wStrip.position.set(0, 0.374, fNoseTop + 0.022);
    bodyGroup.add(wStrip);
    const grilleBox = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.38, 0.078, 0.04),
      sealMat,
    );
    grilleBox.position.set(0, 0.445, fNoseTop + 0.022);
    bodyGroup.add(grilleBox);
    // Горизонтальная ламель решётки
    const gSlat = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.34, 0.012, 0.048),
      smoothDarkMat,
    );
    gSlat.position.set(0, 0.445, fNoseTop + 0.022);
    bodyGroup.add(gSlat);
    // Шильдик TRUENO в решётке (как на 2.5D-рендере!)
    const truenoTex = makeBadgeTexture('TRUENO', '#11151b', '#f2f4f7', undefined, 160, 42);
    extraDisposables.push(truenoTex);
    const truenoBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.056),
      new THREE.MeshStandardMaterial({ map: truenoTex, roughness: 0.45 }),
    );
    truenoBadge.position.set(0, 0.445, fNoseTop - 0.002);
    truenoBadge.rotation.y = Math.PI;
    bodyGroup.add(truenoBadge);
    // Угловые янтарные габариты (flush) и нижние поворотники в бампере
    [-1, 1].forEach((s) => {
      const cornerBezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.078, 0.052), sealMat);
      cornerBezel.position.set(s * halfW * 0.83, 0.445, fNoseTop + 0.032);
      const cornerLens = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.056, 0.028), amberMat);
      cornerLens.position.set(s * halfW * 0.83, 0.445, fNoseTop + 0.009);
      bodyGroup.add(cornerBezel, cornerLens);

      const bmpTurn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.044, 0.024), amberMat);
      bmpTurn.position.set(s * halfW * 0.56, 0.315, frontZEdge - 0.006);
      bodyGroup.add(bmpTurn);
    });

    // Гладкие закруглённые чёрные накладки колёсных арок Trueno (без кирпичей!)
    [-halfWB, halfWB].forEach((az) =>
      [-1, 1].forEach((s) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.044, 0.038, smoothDarkMat);
        flare.position.set(s * (halfW - 0.006), rW + 0.012, az);
        bodyGroup.add(flare);
      }),
    );

    // Задняя хэтч-панель со встроенными составными фонарями и спойлером-губой
    const rPanel = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.88, 0.21, 0.042),
      smoothDarkMat,
    );
    rPanel.position.set(0, 0.515, rearZEdge - 0.012);
    bodyGroup.add(rPanel);
    [-1, 1].forEach((s) => {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.135, 0.026), brakeLightsMat);
      stop.position.set(s * halfW * 0.58, 0.515, rearZEdge + 0.008);
      const amber = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.068, 0.028), amberMat);
      amber.position.set(s * halfW * 0.78, 0.548, rearZEdge + 0.010);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.046, 0.028), revMat);
      rev.position.set(s * halfW * 0.44, 0.478, rearZEdge + 0.010);
      bodyGroup.add(stop, amber, rev);
    });
    const duckLip = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.66, 0.048, 0.12),
      smoothDarkMat,
    );
    duckLip.position.set(0, 0.745, halfL - 0.11);
    duckLip.rotation.x = -0.22;
    duckLip.castShadow = true;
    bodyGroup.add(duckLip);

    // Дверные ручки + личинки замков + выхлоп
    [-1, 1].forEach((s) => {
      const cup = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.13), sealMat);
      cup.position.set(s * (halfW + 0.002), 0.65, 0.28);
      const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.020, 10), smoothChromeMat);
      lock.rotation.z = Math.PI / 2;
      lock.position.set(s * (halfW + 0.004), 0.60, 0.29);
      bodyGroup.add(cup, lock);
    });
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.24, 14),
      smoothChromeMat,
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.36, 0.20, halfL - 0.05);
    bodyGroup.add(exhaust);

    // Гладкое остекление хэтчбека AE86 + тонкие стойки
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.44,
        zFrontTop: -0.02,
        zRearTop: 0.94,
        zRearBase: halfL - 0.20,
        yBase: 0.745,
        yRoof: H - 0.045,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.77,
        pillarBZn: 0.42,
        pillarCWidth: 0.115,
        rearQuarterBody: true,
        crown: 0.026,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.73, -0.34, smoothDarkMat, sealMat, glassMat);

    // Слепые фары AE86 строго у кромки капота (с компенсацией наклона линзы)
    const pW = 0.34;
    const pD = 0.18;
    const pH = 0.11;
    const pZ = -halfL + 0.24;
    const pX = halfW * 0.63;
    const lidY = Math.max(g.topOccupiedY(pX, pZ - pD * 0.25), g.topOccupiedY(pX, pZ - pD * 0.65)) + 0.004;
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * pX, lidY, pZ);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(pW + 0.018, 0.020, pD + 0.014), smoothPaintMat);
      lid.position.set(0, 0.010, -pD * 0.5);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(pW, pH - 0.014, pD - 0.018), smoothDarkMat);
      housing.position.set(0, -pH * 0.5 - 0.001, -(pD - 0.010) * 0.5);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(pW - 0.036, pH - 0.036, 0.020), headlightMat);
      lens.position.set(0, -pH * 0.5 - 0.001, -pD + 0.008);
      lens.rotation.x = -0.24;
      pivot.add(housing, lid, lens);
      bodyGroup.add(pivot);
      popupPivots.push(pivot);
    });
    popupOpenRad = 0.64;
    frontPlateY = 0.25;
    rearPlateY = 0.50;
  } else if (bs === 'rx7_fc') {
    // === 1985 MAZDA SAVANNA RX-7 (FC3S), vs = 0.026 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.43],
        [-0.86, 0.62],
        [-0.42, 0.72],
        [0.14, 0.74],
        [0.64, 0.76],
        [0.92, 0.73],
        [1.0, 0.63],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.82, 0.165],
        [0.82, 0.165],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.90],
        [-0.80, 1.0],
        [-0.22, 0.98],
        [0.42, 1.0],
        [0.88, 0.95],
        [1.0, 0.90],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.024],
        [0.0, -0.015],
        [0.58, 0.028],
        [1.0, 0.0],
      ],
      roundFenders: 0.032,
      tumblehomeTop: 0.032,
      rockerTuck: 0.028,
      browRake: 0.056,
      noseRound: 0.032,
      hoodCrown: 0.018,
    });
    // Тонкий чёрный молдинг по кругу кузова
    g.paintBand(0.40, 0.435, 2);
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.30);
    rearZEdge = g.rearMostZ(0, 0.50);

    // Плавные окрашенные кромки расширенных арок и пороги FC3S
    [-halfWB, halfWB].forEach((az) =>
      [-1, 1].forEach((s) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.030, 0.032, smoothPaintMat);
        flare.position.set(s * (halfW - 0.006), rW + 0.012, az);
        bodyGroup.add(flare);
      }),
    );
    [-1, 1].forEach((s) => {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.058, 0.072, halfWB * 1.44),
        smoothPaintMat,
      );
      skirt.position.set(s * (halfW - 0.010), 0.205, 0);
      bodyGroup.add(skirt);
    });

    // Фирменная смещённая ноздря интеркулера FC3S на капоте
    const scoopZ = -0.96;
    const scoopY = g.topOccupiedY(0, scoopZ) + 0.018;
    const scoopBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.072, 0.46), smoothPaintMat);
    scoopBody.position.set(0, scoopY, scoopZ);
    scoopBody.rotation.x = 0.08;
    scoopBody.castShadow = true;
    const scoopMouth = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.046, 0.04), sealMat);
    scoopMouth.position.set(0, scoopY + 0.004, scoopZ - 0.22);
    bodyGroup.add(scoopBody, scoopMouth);

    // Передний бампер FC3S: длинная низкая щель воздухозаборника, боковые прорези, узкие подфарники и янтарные поворотники
    const fIntake = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.12, 0.082, 0.055), sealMat);
    fIntake.position.set(0, 0.255, frontZEdge + 0.024);
    const fBar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.08, 0.014, 0.062), smoothPaintMat);
    fBar.position.set(0, 0.255, frontZEdge + 0.020);
    bodyGroup.add(fIntake, fBar);
    const fMidZ = g.frontMostZ(halfW * 0.56, 0.46);
    [-1, 1].forEach((s) => {
      const sideDuct = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.062, 0.044), sealMat);
      sideDuct.position.set(s * halfW * 0.72, 0.245, frontZEdge + 0.026);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.044, 0.042), sealMat);
      slit.position.set(s * halfW * 0.62, 0.472, fMidZ + 0.018);
      const slitLens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.022), clearLensMat);
      slitLens.position.set(s * halfW * 0.62, 0.472, fMidZ - 0.002);
      const bmpTurn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.044, 0.024), amberMat);
      bmpTurn.position.set(s * halfW * 0.66, 0.352, g.frontMostZ(halfW * 0.66, 0.35) - 0.004);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.14), amberMat);
      sideMarker.position.set(s * (halfW - 0.036), 0.365, -halfL + 0.36);
      bodyGroup.add(sideDuct, slit, slitLens, bmpTurn, sideMarker);
    });

    // Надпись Savanna RX-7 и Turbo на бортах (прозрачная декаль, как на рендере!)
    const savTex = makeTransparentBadgeTexture('Savanna RX-7', '#262b33', 320, 56, true);
    const turboTex = makeTransparentBadgeTexture('Turbo', '#2e343d', 128, 40, true);
    extraDisposables.push(savTex, turboTex);
    const savMat = new THREE.MeshStandardMaterial({ map: savTex, transparent: true, roughness: 0.45 });
    const turboMat = new THREE.MeshStandardMaterial({ map: turboTex, transparent: true, roughness: 0.45 });
    [-1, 1].forEach((s) => {
      const savDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.115), savMat);
      savDecal.position.set(s * (halfW + 0.002), 0.505, 0.72);
      savDecal.rotation.y = s * (Math.PI / 2);
      const turboDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.064), turboMat);
      turboDecal.position.set(s * (halfW + 0.002), 0.50, -0.72);
      turboDecal.rotation.y = s * (Math.PI / 2);
      const handleCup = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.056, 0.12), smoothPaintMat);
      handleCup.position.set(s * (halfW + 0.002), 0.67, 0.36);
      const handleSlot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.020, 0.078), sealMat);
      handleSlot.position.set(s * (halfW + 0.004), 0.67, 0.36);
      bodyGroup.add(savDecal, turboDecal, handleCup, handleSlot);
    });

    // Задняя дымчатая панель FC3S с широкими красными блоками
    const rPanel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.22, 0.044), smoothDarkMat);
    rPanel.position.set(0, 0.505, rearZEdge - 0.012);
    bodyGroup.add(rPanel);
    [-1, 1].forEach((s) => {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.145, 0.026), brakeLightsMat);
      stop.position.set(s * halfW * 0.60, 0.505, rearZEdge + 0.008);
      const amber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 0.028), amberMat);
      amber.position.set(s * halfW * 0.78, 0.542, rearZEdge + 0.010);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.028), revMat);
      rev.position.set(s * halfW * 0.44, 0.470, rearZEdge + 0.010);
      const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 14), smoothChromeMat);
      exh.rotation.x = Math.PI / 2;
      exh.position.set(s * 0.46, 0.205, halfL - 0.04);
      bodyGroup.add(stop, amber, rev, exh);
    });
    const rLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.66, 0.042, 0.11), smoothPaintMat);
    rLip.position.set(0, 0.73, halfL - 0.11);
    rLip.rotation.x = -0.18;
    bodyGroup.add(rLip);

    // Гладкое фастбек-остекление FC3S с широкими белыми C-стойками
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.44,
        zFrontTop: 0.02,
        zRearTop: 0.74,
        zRearBase: halfL - 0.22,
        yBase: 0.735,
        yRoof: H - 0.042,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.75,
        pillarBZn: 0.90,
        pillarCWidth: 0.18,
        rearQuarterBody: true,
        crown: 0.028,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.88, 0.72, -0.34, smoothDarkMat, sealMat, glassMat);

    // Слепые фары FC3S строго у кромки капота
    const pW = 0.30;
    const pD = 0.19;
    const pH = 0.115;
    const pZ = -halfL + 0.30;
    const pX = halfW * 0.64;
    const lidY = Math.max(g.topOccupiedY(pX, pZ - pD * 0.25), g.topOccupiedY(pX, pZ - pD * 0.65)) + 0.004;
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * pX, lidY, pZ);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(pW + 0.018, 0.020, pD + 0.014), smoothPaintMat);
      lid.position.set(0, 0.010, -pD * 0.5);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(pW, pH - 0.014, pD - 0.018), smoothDarkMat);
      housing.position.set(0, -pH * 0.5 - 0.001, -(pD - 0.010) * 0.5);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(pW - 0.038, pH - 0.038, 0.020), headlightMat);
      lens.position.set(0, -pH * 0.5 - 0.001, -pD + 0.008);
      lens.rotation.x = -0.24;
      pivot.add(housing, lid, lens);
      bodyGroup.add(pivot);
      popupPivots.push(pivot);
    });
    popupOpenRad = 0.64;
    frontPlateY = 0.24;
    rearPlateY = 0.49;
  } else if (bs === 'galant_vr4') {
    // === 1987 MITSUBISHI GALANT VR-4 (E39A), vs = 0.028 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.65],
        [-0.88, 0.77],
        [-0.32, 0.84],
        [0.34, 0.86],
        [0.90, 0.83],
        [1.0, 0.75],
      ],
      botCurve: [
        [-1.0, 0.23],
        [-0.84, 0.18],
        [0.84, 0.18],
        [1.0, 0.24],
      ],
      widthCurve: [
        [-1.0, 0.93],
        [-0.84, 1.0],
        [-0.20, 1.0],
        [0.44, 1.0],
        [0.88, 0.96],
        [1.0, 0.92],
      ],
      roundFenders: 0.020,
      tumblehomeTop: 0.026,
      rockerTuck: 0.022,
      browRake: 0.038,
      noseRound: 0.020,
      hoodCrown: 0.014,
    });
    g.paintBand(0.46, 0.495, 2);
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.56);

    // Плавные кромки арок и строгие боковые юбки седана
    [-halfWB, halfWB].forEach((az) =>
      [-1, 1].forEach((s) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.026, 0.028, smoothPaintMat);
        flare.position.set(s * (halfW - 0.006), rW + 0.012, az);
        bodyGroup.add(flare);
      }),
    );
    [-1, 1].forEach((s) => {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.056, 0.088, halfWB * 1.46),
        smoothPaintMat,
      );
      skirt.position.set(s * (halfW - 0.010), 0.22, 0);
      bodyGroup.add(skirt);
    });

    // Фирменные двойные жабры на капоте VR-4
    [-0.26, 0.26].forEach((vx) => {
      const ventZ = -1.04;
      const ventY = g.topOccupiedY(vx, ventZ) + 0.004;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.022, 0.28), sealMat);
      frame.position.set(vx, ventY, ventZ);
      frame.rotation.x = 0.06;
      bodyGroup.add(frame);
      for (let i = -1; i <= 1; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.026), smoothPaintMat);
        slat.position.set(vx, ventY + 0.008, ventZ + i * 0.07);
        bodyGroup.add(slat);
      }
    });

    // Большой открытый интеркулер + 2 пары круглых жёлтых ПТФ в бампере + нижний сплиттер
    const icRecess = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.78, 0.175, 0.055), sealMat);
    icRecess.position.set(0, 0.305, frontZEdge + 0.024);
    bodyGroup.add(icRecess);
    for (let row = 0; row < 5; row++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.72, 0.012, 0.022), smoothChromeMat);
      fin.position.set(0, 0.24 + row * 0.032, frontZEdge + 0.004);
      bodyGroup.add(fin);
    }
    const fHeadZ = g.frontMostZ(halfW * 0.54, 0.56);
    const hellaTex = makeHellaCapTexture();
    extraDisposables.push(hellaTex);
    const hellaCapMat = new THREE.MeshStandardMaterial({
      map: hellaTex,
      roughness: 0.32,
      emissive: 0x997300,
      emissiveIntensity: 0.18,
    });
    // Решётка с красным значком Mitsubishi и 2 культовыми жёлтыми фарами HELLA
    const gMask = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.70, 0.105, 0.052), sealMat);
    gMask.position.set(0, 0.555, fHeadZ + 0.022);
    const mBadge = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.024), redAccentMat);
    mBadge.position.set(0, 0.555, fHeadZ - 0.002);
    mBadge.rotation.z = Math.PI / 4;
    bodyGroup.add(gMask, mBadge);

    [-1, 1].forEach((s) => {
      // Две большие круглые жёлтые раллийные фары HELLA на решётке
      const hPod = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.068, 18), sealMat);
      hPod.rotation.x = Math.PI / 2;
      hPod.position.set(s * 0.21, 0.545, fHeadZ - 0.032);
      const hFace = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.014, 18), hellaCapMat);
      hFace.rotation.x = Math.PI / 2;
      hFace.position.set(s * 0.21, 0.545, fHeadZ - 0.065);
      bodyGroup.add(hPod, hFace);

      // Двойные круглые жёлтые ПТФ в боковых нишах бампера
      const fogBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.105, 0.048), sealMat);
      fogBox.position.set(s * halfW * 0.68, 0.305, frontZEdge + 0.022);
      bodyGroup.add(fogBox);
      [-0.062, 0.062].forEach((ox) => {
        const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 14), yellowFogMat);
        fog.rotation.x = Math.PI / 2;
        fog.position.set(s * halfW * 0.68 + ox, 0.305, frontZEdge + 0.002);
        bodyGroup.add(fog);
      });

      // Широкие прямоугольные фары Galant VR-4 под прозрачной линзой + угловой поворотник
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.102, 0.056), smoothDarkMat);
      hlBox.position.set(s * halfW * 0.58, 0.555, fHeadZ + 0.022);
      const hlBulb = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.072, 0.024), headlightMat);
      hlBulb.position.set(s * halfW * 0.58, 0.555, fHeadZ + 0.006);
      const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.092, 0.018), clearLensMat);
      hlLens.position.set(s * halfW * 0.58, 0.555, fHeadZ - 0.006);
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.098, 0.056), amberMat);
      corner.position.set(s * halfW * 0.86, 0.555, fHeadZ + 0.032);
      bodyGroup.add(hlBox, hlBulb, hlLens, corner);

      // 4 дверные ручки седана + личинки замков
      [0.08, 0.82].forEach((dz) => {
        const cup = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.125), sealMat);
        cup.position.set(s * (halfW + 0.002), 0.72, dz);
        bodyGroup.add(cup);
      });
    });

    // Задняя панель седана VR-4 + широкие фонари + раллийный спойлер
    const rPanel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.20, 0.044), smoothDarkMat);
    rPanel.position.set(0, 0.56, rearZEdge - 0.012);
    bodyGroup.add(rPanel);
    [-1, 1].forEach((s) => {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.135, 0.026), brakeLightsMat);
      stop.position.set(s * halfW * 0.60, 0.56, rearZEdge + 0.008);
      const amber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 0.028), amberMat);
      amber.position.set(s * halfW * 0.78, 0.594, rearZEdge + 0.010);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.046, 0.028), revMat);
      rev.position.set(s * halfW * 0.44, 0.526, rearZEdge + 0.010);
      bodyGroup.add(stop, amber, rev);
    });
    const wingY = 0.945;
    const wingZ = halfL - 0.24;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.54, 0.036, 0.18), smoothPaintMat);
    blade.position.set(0, wingY, wingZ);
    blade.castShadow = true;
    bodyGroup.add(blade);
    [-1, 1].forEach((s) => {
      bodyGroup.add(
        makeBeam(
          new THREE.Vector3(s * halfW * 0.62, 0.80, wingZ + 0.03),
          new THREE.Vector3(s * halfW * 0.62, wingY, wingZ),
          0.038,
          0.11,
          smoothPaintMat,
        ),
      );
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.24, 14), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.44, 0.22, halfL - 0.04);
    bodyGroup.add(exhaust);

    // Строгое 4-дверное остекление седана Galant VR-4
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.48,
        zFrontTop: -0.02,
        zRearTop: 0.94,
        zRearBase: 1.38,
        yBase: 0.84,
        yRoof: H - 0.042,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.78,
        pillarBZn: 0.44,
        pillarCWidth: 0.115,
        rearQuarterBody: false,
        crown: 0.026,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.83, -0.34, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.27;
    rearPlateY = 0.55;
  } else if (bs === 'silvia_s13') {
    // === 1988 NISSAN SILVIA K's (S13), vs = 0.026 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.52],
        [-0.86, 0.66],
        [-0.36, 0.74],
        [0.18, 0.76],
        [0.68, 0.78],
        [0.92, 0.75],
        [1.0, 0.67],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.84, 0.165],
        [0.84, 0.165],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.90],
        [-0.82, 1.0],
        [-0.22, 0.98],
        [0.40, 1.0],
        [0.88, 0.95],
        [1.0, 0.89],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.020],
        [0.0, -0.014],
        [0.60, 0.024],
        [1.0, 0.0],
      ],
      roundFenders: 0.028,
      tumblehomeTop: 0.032,
      rockerTuck: 0.026,
      browRake: 0.048,
      noseRound: 0.028,
      hoodCrown: 0.016,
    });
    // Знаковая двухцветная раскраска Silvia S13: мятный верх + серебристый низ
    g.paintBand(0.16, 0.37, 11);
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.30);
    rearZEdge = g.rearMostZ(0, 0.52);

    // Плавные серебристые аэропороги и губа S13
    [-1, 1].forEach((s) => {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.064, 0.088, halfWB * 1.44),
        smoothSecondaryMat,
      );
      skirt.position.set(s * (halfW - 0.008), 0.215, 0);
      bodyGroup.add(skirt);
    });
    const sLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.044, 0.14), smoothSecondaryMat);
    sLip.position.set(0, 0.185, frontZEdge + 0.055);
    bodyGroup.add(sLip);
    const icOpening = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.86, 0.115, 0.055), sealMat);
    icOpening.position.set(0, 0.275, frontZEdge + 0.026);
    bodyGroup.add(icOpening);

    // Ультратонкая полоса бампера с поворотниками + культовая прозрачная решётка SILVIA + проекторные фары
    const fHeadZ = g.frontMostZ(halfW * 0.52, 0.48);
    const bumperSlot = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.82, 0.042, 0.044), sealMat);
    bumperSlot.position.set(0, 0.382, g.frontMostZ(0, 0.38) + 0.016);
    bodyGroup.add(bumperSlot);

    const silviaTex = makeBadgeTexture('SILVIA', '#2b323d', '#cfd6df', undefined, 160, 40);
    extraDisposables.push(silviaTex);
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.66, 0.072, 0.046), sealMat);
    grilleBox.position.set(0, 0.485, fHeadZ + 0.022);
    const grilleFace = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 0.62, 0.064),
      new THREE.MeshStandardMaterial({ map: silviaTex, roughness: 0.25, metalness: 0.35 }),
    );
    grilleFace.position.set(0, 0.485, fHeadZ - 0.002);
    grilleFace.rotation.y = Math.PI;
    const grilleGlass = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.66, 0.072, 0.016), clearLensMat);
    grilleGlass.position.set(0, 0.485, fHeadZ - 0.009);
    bodyGroup.add(grilleBox, grilleFace, grilleGlass);

    [-1, 1].forEach((s) => {
      // Двухпроекторные фары S13 + прозрачная линза + янтарный боковой уголок
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.072, 0.056), smoothDarkMat);
      hlBox.position.set(s * halfW * 0.56, 0.485, fHeadZ + 0.022);
      bodyGroup.add(hlBox);
      [-0.088, 0.088].forEach((ox) => {
        const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.024, 12), headlightMat);
        proj.rotation.x = Math.PI / 2;
        proj.position.set(s * halfW * 0.56 + ox, 0.485, fHeadZ + 0.004);
        bodyGroup.add(proj);
      });
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.066, 0.016), clearLensMat);
      lens.position.set(s * halfW * 0.56, 0.485, fHeadZ - 0.007);
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.070, 0.056), amberMat);
      corner.position.set(s * halfW * 0.85, 0.485, fHeadZ + 0.032);
      const bmpTurn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.022), amberMat);
      bmpTurn.position.set(s * halfW * 0.66, 0.382, g.frontMostZ(halfW * 0.66, 0.38) - 0.006);
      // Дверные ручки + шильдик K's
      const handleCup = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.12), smoothPaintMat);
      handleCup.position.set(s * (halfW + 0.002), 0.66, 0.32);
      const handleSlot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.078), sealMat);
      handleSlot.position.set(s * (halfW + 0.004), 0.66, 0.32);
      bodyGroup.add(lens, corner, bmpTurn, handleCup, handleSlot);
    });

    // Задняя дымчатая полоса Silvia S13 + аккуратная кромка багажника
    const rPanel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.20, 0.044), smoothDarkMat);
    rPanel.position.set(0, 0.525, rearZEdge - 0.012);
    bodyGroup.add(rPanel);
    [-1, 1].forEach((s) => {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.026), brakeLightsMat);
      stop.position.set(s * halfW * 0.58, 0.525, rearZEdge + 0.008);
      const amber = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.062, 0.028), amberMat);
      amber.position.set(s * halfW * 0.78, 0.556, rearZEdge + 0.010);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.046, 0.028), revMat);
      rev.position.set(s * halfW * 0.42, 0.494, rearZEdge + 0.010);
      bodyGroup.add(stop, amber, rev);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 14), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.42, 0.205, halfL - 0.04);
    bodyGroup.add(exhaust);

    // Гладкое купе-остекление Silvia S13 (низкая покатая крыша + мятные зеркала)
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.46,
        zFrontTop: 0.02,
        zRearTop: 0.80,
        zRearBase: halfL - 0.56,
        yBase: 0.75,
        yRoof: H - 0.042,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.58,
        pillarCWidth: 0.12,
        rearQuarterBody: true,
        crown: 0.028,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.88, 0.74, -0.34, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.26;
    rearPlateY = 0.51;
  } else if (bs === 'skyline_r32_gtr') {
    // === 1989 NISSAN SKYLINE GT-R (BNR32), vs = 0.028 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.62],
        [-0.88, 0.75],
        [-0.28, 0.80],
        [0.36, 0.82],
        [0.90, 0.79],
        [1.0, 0.70],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.84, 0.165],
        [0.84, 0.165],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.93],
        [-0.82, 1.0],
        [-0.22, 0.97],
        [0.38, 1.0],
        [0.88, 0.96],
        [1.0, 0.91],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.032],
        [0.0, -0.016],
        [0.58, 0.036],
        [1.0, 0.0],
      ],
      roundFenders: 0.028,
      tumblehomeTop: 0.030,
      rockerTuck: 0.024,
      browRake: 0.044,
      noseRound: 0.028,
      hoodCrown: 0.018,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.30);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.30);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.52);

    // Окрашенные плавные кромки расширенных арок R32 GT-R
    [-halfWB, halfWB].forEach((az) =>
      [-1, 1].forEach((s) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.034, 0.036, smoothPaintMat);
        flare.position.set(s * (halfW - 0.006), rW + 0.014, az);
        bodyGroup.add(flare);
      }),
    );

    // Скульптурные боковые пороги GT-R
    [-1, 1].forEach((s) => {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.088, halfWB * 1.48),
        smoothPaintMat,
      );
      skirt.position.set(s * (halfW - 0.010), 0.21, 0);
      skirt.castShadow = true;
      bodyGroup.add(skirt);
    });

    // Передний бампер GT-R: проём интеркулера с алюминиевыми сотами + нижний сплиттер + воздуховоды N1
    const icRecess = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 0.86, 0.16, 0.06),
      sealMat,
    );
    icRecess.position.set(0, 0.285, frontZEdge + 0.025);
    bodyGroup.add(icRecess);
    for (let row = 0; row < 4; row++) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(halfW * 0.78, 0.012, 0.024),
        smoothChromeMat,
      );
      fin.position.set(0, 0.235 + row * 0.032, frontZEdge + 0.004);
      bodyGroup.add(fin);
    }
    const chin = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.032, 0.12), sealMat);
    chin.position.set(0, 0.175, frontZEdge + 0.045);
    bodyGroup.add(chin);

    const fHeadZ = g.frontMostZ(halfW * 0.52, 0.53);
    [-1, 1].forEach((s) => {
      // Двойные прорези охлаждения тормозов N1 по бокам бампера
      const duct = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.105, 0.046), sealMat);
      duct.position.set(s * halfW * 0.68, 0.295, frontZEdge + 0.024);
      const ductBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.018, 0.050), smoothPaintMat);
      ductBar.position.set(s * halfW * 0.68, 0.295, frontZEdge + 0.018);
      bodyGroup.add(duct, ductBar);

      // Многосоставная фара R32: тёмный корпус + 2 рефлектора + прозрачный рассеиватель + янтарный поворотник
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.088, 0.06), smoothDarkMat);
      hlBox.position.set(s * halfW * 0.56, 0.535, fHeadZ + 0.024);
      bodyGroup.add(hlBox);
      [-0.088, 0.088].forEach((ox) => {
        const ref = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.026, 12), headlightMat);
        ref.rotation.x = Math.PI / 2;
        ref.position.set(s * halfW * 0.56 + ox, 0.535, fHeadZ + 0.004);
        bodyGroup.add(ref);
      });
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.078, 0.018), clearLensMat);
      lens.position.set(s * halfW * 0.56, 0.535, fHeadZ - 0.008);
      bodyGroup.add(lens);

      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.084, 0.062), amberMat);
      corner.position.set(s * halfW * 0.85, 0.535, fHeadZ + 0.034);
      bodyGroup.add(corner);
    });

    // Тонкая решётка R32 GT-R с 2 ламелями и фирменной красной эмблемой на носу
    const gMask = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.68, 0.088, 0.05), sealMat);
    gMask.position.set(0, 0.535, fHeadZ + 0.022);
    bodyGroup.add(gMask);
    [-0.022, 0.018].forEach((dy) => {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.66, 0.014, 0.056), smoothPaintMat);
      slat.position.set(0, 0.535 + dy, fHeadZ + 0.018);
      bodyGroup.add(slat);
    });
    const noseGtrTex = makeBadgeTexture('S', '#a3201b', '#f5f6f8', '#d4d9df', 48, 48);
    extraDisposables.push(noseGtrTex);
    const noseBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.056, 0.046),
      new THREE.MeshStandardMaterial({ map: noseGtrTex, roughness: 0.35 }),
    );
    const noseBadgeZ = fHeadZ + 0.08;
    noseBadge.position.set(0, g.topOccupiedY(0, noseBadgeZ) + 0.005, noseBadgeZ);
    noseBadge.rotation.x = -Math.PI * 0.56;
    bodyGroup.add(noseBadge);

    // Задняя тёмная панель + 4 культовых круглых фонаря R32 GT-R с ободками
    const rPanel = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.88, 0.21, 0.045),
      smoothDarkMat,
    );
    rPanel.position.set(0, 0.535, rearZEdge - 0.014);
    bodyGroup.add(rPanel);
    [-1, 1].forEach((s) => {
      [halfW * 0.44, halfW * 0.72].forEach((lx) => {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.028, 20), sealMat);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(s * lx, 0.535, rearZEdge + 0.008);
        const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.032, 20), brakeLightsMat);
        outer.rotation.x = Math.PI / 2;
        outer.position.set(s * lx, 0.535, rearZEdge + 0.011);
        const inner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.028, 0.036, 14),
          lx > halfW * 0.55 ? amberMat : brakeLightsMat,
        );
        inner.rotation.x = Math.PI / 2;
        inner.position.set(s * lx, 0.535, rearZEdge + 0.012);
        bodyGroup.add(bezel, outer, inner);
      });
    });
    const gtrTex = makeBadgeTexture('GT-R', '#1a1e24', '#f2f4f7', '#d42620', 128, 42);
    extraDisposables.push(gtrTex);
    const rearBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.145, 0.048),
      new THREE.MeshStandardMaterial({ map: gtrTex, roughness: 0.35 }),
    );
    rearBadge.position.set(halfW * 0.62, 0.675, rearZEdge + 0.002);
    bodyGroup.add(rearBadge);

    // Фирменное высокое антикрыло Godzilla с профилированными стойками и торцевыми шайбами
    const wingY = 0.985;
    const wingZ = halfL - 0.24;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.54, 0.044, 0.24), smoothPaintMat);
    blade.position.set(0, wingY, wingZ);
    blade.rotation.x = 0.08;
    blade.castShadow = true;
    bodyGroup.add(blade);
    [-1, 1].forEach((s) => {
      const upright = makeBeam(
        new THREE.Vector3(s * halfW * 0.66, 0.77, wingZ + 0.04),
        new THREE.Vector3(s * halfW * 0.66, wingY, wingZ - 0.01),
        0.042,
        0.16,
        smoothPaintMat,
      );
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.092, 0.26), smoothPaintMat);
      endplate.position.set(s * halfW * 0.77, wingY + 0.008, wingZ);
      bodyGroup.add(upright, endplate);
    });

    // Дверные ручки + шильдики GT на крыльях + крупный выхлоп
    [-1, 1].forEach((s) => {
      const cup = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.050, 0.13), sealMat);
      cup.position.set(s * (halfW + 0.002), 0.70, 0.32);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.10), smoothPaintMat);
      handle.position.set(s * (halfW + 0.006), 0.70, 0.32);
      bodyGroup.add(cup, handle);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.26, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.46, 0.20, halfL - 0.04);
    bodyGroup.add(exhaust);

    // Гладкое остекление купе R32 GT-R + тонкие стойки
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.50,
        zFrontTop: -0.02,
        zRearTop: 0.86,
        zRearBase: halfL - 0.44,
        yBase: 0.80,
        yRoof: H - 0.045,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.77,
        pillarBZn: 0.56,
        pillarCWidth: 0.135,
        rearQuarterBody: true,
        crown: 0.028,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.79, -0.34, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.26;
    rearPlateY = 0.52;
  } else if (bs === 'civic_eg6') {
    // === 1992 HONDA CIVIC SiR-II (EG6), vs = 0.025 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.05,
      zEnd: halfL - 0.05,
      deckCurve: [
        [-1.0, 0.50],
        [-0.90, 0.61],
        [-0.74, 0.69],
        [-0.36, 0.75],
        [0.32, 0.77],
        [0.86, 0.77],
        [1.0, 0.68],
      ],
      botCurve: [
        [-1.0, 0.20],
        [-0.84, 0.16],
        [0.84, 0.16],
        [1.0, 0.21],
      ],
      widthCurve: [
        [-1.0, 0.90],
        [-0.80, 0.99],
        [-0.20, 1.0],
        [0.45, 0.99],
        [0.88, 0.95],
        [1.0, 0.89],
      ],
      roundFenders: 0.032,
      tumblehomeTop: 0.036,
      rockerTuck: 0.026,
      browRake: 0.048,
      noseRound: 0.032,
      hoodCrown: 0.016,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.28);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.28);
    // Чёрный поясной молдинг и тёмные пороги EG6
    g.paintBand(0.45, 0.49, 2, -halfL + 0.05, halfL - 0.05, 1);
    g.paintBand(0.14, 0.20, 2, -halfWB + 0.24, halfWB - 0.24, 1);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.50);

    // Гладкие колёсные арки и нижняя чёрная губа
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.028, 0.032, smoothPaintMat);
        flare.position.set(side * (halfW - 0.006), rW + 0.012, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, halfWB * 1.48), sealMat);
      skirt.position.set(side * (halfW - 0.006), 0.19, 0);
      bodyGroup.add(skirt);
    });
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.80, 0.036, 0.11), sealMat);
    fLip.position.set(0, 0.175, frontZEdge + 0.035);
    bodyGroup.add(fLip);

    // Передний бампер: широкая чёрная решётка + 2 боковых воздуховода тормозов
    const fIntake = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.90, 0.115, 0.05), sealMat);
    fIntake.position.set(0, 0.295, frontZEdge + 0.016);
    const fSlat = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.88, 0.016, 0.056), smoothDarkMat);
    fSlat.position.set(0, 0.295, frontZEdge + 0.014);
    bodyGroup.add(fIntake, fSlat);
    const fHeadZ = g.frontMostZ(halfW * 0.52, 0.50);
    [-1, 1].forEach((s) => {
      const duct = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.078, 0.05), sealMat);
      duct.position.set(s * halfW * 0.66, 0.295, frontZEdge + 0.02);
      bodyGroup.add(duct);

      // Плоские прямоугольные фары EG6 + крупные янтарные поворотники на углах
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.084, 0.05), smoothDarkMat);
      housing.position.set(s * halfW * 0.54, 0.50, fHeadZ + 0.022);
      const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.064, 0.048), headlightMat);
      reflector.position.set(s * halfW * 0.54, 0.50, fHeadZ + 0.012);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.080, 0.018), clearLensMat);
      lens.position.set(s * halfW * 0.54, 0.50, fHeadZ - 0.004);
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.080, 0.095), amberMat);
      corner.position.set(s * halfW * 0.79, 0.50, fHeadZ + 0.044);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.062), amberMat);
      sideMarker.position.set(s * (halfW - 0.004), 0.51, -halfWB + 0.42);
      bodyGroup.add(housing, reflector, lens, corner, sideMarker);
    });

    // Эмблема Honda «H» на кромке капота и декали DOHC VTEC на бортах
    const hTex = makeBadgeTexture('H', '#c92626', '#eef2f6', '#eef2f6', 64, 52);
    extraDisposables.push(hTex);
    const hBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.062, 0.048),
      new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.30 }),
    );
    hBadge.position.set(0, g.topOccupiedY(0, frontZEdge + 0.14) + 0.005, frontZEdge + 0.14);
    hBadge.rotation.x = -Math.PI * 0.56;
    bodyGroup.add(hBadge);

    const vtecTex = makeTransparentBadgeTexture('DOHC VTEC', '#f2f4f7', 256, 48, true);
    extraDisposables.push(vtecTex);
    const vtecMat = new THREE.MeshStandardMaterial({ map: vtecTex, transparent: true, roughness: 0.4 });
    [-1, 1].forEach((s) => {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.068), vtecMat);
      dec.position.set(s * (halfW + 0.004), 0.36, halfWB - 0.54);
      dec.rotation.y = s * (Math.PI / 2);
      bodyGroup.add(dec);
    });

    // Дверные ручки + задние фонари EG6 (красный + янтарный) + выхлоп
    [-1, 1].forEach((s) => {
      const cup = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.046, 0.11), sealMat);
      cup.position.set(s * (halfW + 0.002), 0.67, 0.32);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.088), smoothPaintMat);
      handle.position.set(s * (halfW + 0.006), 0.67, 0.32);
      const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.135, 0.042), brakeLightsMat);
      tailRed.position.set(s * halfW * 0.60, 0.56, rearZEdge - 0.002);
      const tailAmb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.062, 0.046), amberMat);
      tailAmb.position.set(s * halfW * 0.72, 0.595, rearZEdge + 0.002);
      const tailRev = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.048, 0.046), revMat);
      tailRev.position.set(s * halfW * 0.40, 0.535, rearZEdge + 0.002);
      bodyGroup.add(cup, handle, tailRed, tailAmb, tailRev);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.46, 0.20, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Остекление хэтчбека Civic EG6 + компактный спойлер крыши
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.60,
        zFrontTop: -0.10,
        zRearTop: halfL - 0.52,
        zRearBase: halfL - 0.14,
        yBase: 0.76,
        yRoof: H - 0.03,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.78,
        pillarBZn: 0.50,
        pillarCWidth: 0.125,
        rearQuarterBody: true,
        crown: 0.034,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    const hatchSpoiler = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.48, 0.042, 0.22), smoothPaintMat);
    hatchSpoiler.position.set(0, H - 0.036, halfL - 0.44);
    hatchSpoiler.rotation.x = -0.10;
    hatchSpoiler.castShadow = true;
    bodyGroup.add(hatchSpoiler);
    addSideMirror(bodyGroup, halfW * 0.89, 0.76, -0.36, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.285;
    rearPlateY = 0.44;
  } else if (bs === 'rx7_fd') {
    // === 1991 MAZDA EFINI RX-7 (FD3S), vs = 0.025 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.44],
        [-0.88, 0.56],
        [-0.68, 0.65],
        [-0.30, 0.70],
        [0.44, 0.72],
        [0.86, 0.72],
        [1.0, 0.60],
      ],
      botCurve: [
        [-1.0, 0.19],
        [-0.84, 0.15],
        [0.84, 0.15],
        [1.0, 0.20],
      ],
      widthCurve: [
        [-1.0, 0.86],
        [-0.80, 0.99],
        [-0.20, 0.96],
        [0.42, 1.0],
        [0.88, 0.95],
        [1.0, 0.87],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.56, 0.028],
        [0.0, -0.022],
        [0.58, 0.036],
        [1.0, 0.0],
      ],
      roundFenders: 0.040,
      tumblehomeTop: 0.042,
      rockerTuck: 0.032,
      browRake: 0.056,
      noseRound: 0.044,
      hoodCrown: 0.022,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.30);
    rearZEdge = g.rearMostZ(0, 0.54);

    // Гладкие скульптурные арки и чёрная нижняя губа FD3S
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.032, 0.036, smoothPaintMat);
        flare.position.set(side * (halfW - 0.005), rW + 0.012, az);
        bodyGroup.add(flare);
      });
      // Фирменные вертикальные жабры за передними колёсами
      const fenderVent = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.18, 0.065), smoothDarkMat);
      fenderVent.position.set(side * (halfW - 0.004), 0.39, -halfWB + 0.45);
      bodyGroup.add(fenderVent);
      // Янтарные боковые габариты
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.078), amberMat);
      sideMarker.position.set(side * (halfW - 0.020), 0.36, -halfWB - 0.46);
      bodyGroup.add(sideMarker);
    });
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.72, 0.036, 0.14), sealMat);
    fLip.position.set(0, 0.165, frontZEdge + 0.045);
    bodyGroup.add(fLip);

    // Широкий «улыбающийся» воздухозаборник FD3S + боковые воздуховоды + тонированные габариты
    const fMouth = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.90, 0.13, 0.055), sealMat);
    fMouth.position.set(0, 0.255, frontZEdge + 0.018);
    bodyGroup.add(fMouth);
    [-1, 1].forEach((s) => {
      const duct = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.072, 0.05), sealMat);
      duct.position.set(s * halfW * 0.64, 0.255, frontZEdge + 0.026);
      const comboBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.044, 0.04), smoothDarkMat);
      comboBase.position.set(s * halfW * 0.62, 0.375, frontZEdge + 0.018);
      const comboLens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.042, 0.016), clearLensMat);
      comboLens.position.set(s * halfW * 0.62, 0.375, frontZEdge - 0.004);
      const comboAmb = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.028, 0.022), amberMat);
      comboAmb.position.set(s * halfW * 0.68, 0.375, frontZEdge + 0.004);
      bodyGroup.add(duct, comboBase, comboLens, comboAmb);
    });

    // Слепые фары RX-7 FD3S заподлицо в плавном носу
    popupOpenRad = 0.60;
    const podZ = -halfL + 0.44;
    [-1, 1].forEach((s) => {
      const baseY = g.topOccupiedY(s * halfW * 0.56, podZ);
      const pivot = new THREE.Group();
      pivot.position.set(s * halfW * 0.56, baseY - 0.012, podZ - 0.14);
      const podLid = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.026, 0.28), smoothPaintMat);
      podLid.position.set(0, 0.024, 0.14);
      const podHousing = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.088, 0.16), smoothDarkMat);
      podHousing.position.set(0, -0.026, 0.09);
      const podLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.064, 0.026), headlightMat);
      podLens.position.set(0, -0.026, 0.008);
      podLens.rotation.x = -0.22;
      pivot.add(podLid, podHousing, podLens);
      bodyGroup.add(pivot);
      popupPivots.push(pivot);
    });

    // Дымчатая задняя панель фонарей FD3S + двойные круглые кольца + фирменное дуговое антикрыло
    const rStrip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.66, 0.15, 0.046), sealMat);
    rStrip.position.set(0, 0.54, rearZEdge - 0.012);
    bodyGroup.add(rStrip);
    [-1, 1].forEach((s) => {
      [halfW * 0.40, halfW * 0.64].forEach((lx) => {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.032, 16), brakeLightsMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(s * lx, 0.54, rearZEdge + 0.008);
        bodyGroup.add(ring);
      });
    });
    const wingY = 0.895;
    const wingZ = halfL - 0.24;
    const hoopTop = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.38, 0.042, 0.21), smoothPaintMat);
    hoopTop.position.set(0, wingY, wingZ);
    hoopTop.rotation.x = 0.06;
    hoopTop.castShadow = true;
    bodyGroup.add(hoopTop);
    [-1, 1].forEach((s) => {
      const leg = makeBeam(
        new THREE.Vector3(s * halfW * 0.66, 0.70, wingZ + 0.02),
        new THREE.Vector3(s * halfW * 0.66, wingY, wingZ - 0.01),
        0.048,
        0.18,
        smoothPaintMat,
      );
      bodyGroup.add(leg);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.46, 0.20, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Каплевидная кабина фастбэка FD3S
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.44,
        zFrontTop: 0.02,
        zRearTop: 0.78,
        zRearBase: halfL - 0.36,
        yBase: 0.71,
        yRoof: H - 0.025,
        baseHalfW: halfW * 0.86,
        topHalfW: halfW * 0.72,
        pillarBZn: 0.62,
        pillarCWidth: 0.125,
        rearQuarterBody: true,
        crown: 0.036,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.86, 0.71, -0.32, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.24;
    rearPlateY = 0.40;
  } else if (bs === 'impreza_gc8') {
    // === 1992 SUBARU IMPREZA WRX (GC8), vs = 0.027 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.56],
        [-0.88, 0.70],
        [-0.64, 0.76],
        [-0.24, 0.80],
        [0.44, 0.82],
        [0.88, 0.80],
        [1.0, 0.70],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.84, 0.17],
        [0.84, 0.17],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.92],
        [-0.82, 1.0],
        [-0.22, 0.98],
        [0.40, 1.0],
        [0.88, 0.96],
        [1.0, 0.90],
      ],
      roundFenders: 0.028,
      tumblehomeTop: 0.032,
      rockerTuck: 0.026,
      browRake: 0.044,
      noseRound: 0.028,
      hoodCrown: 0.018,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.28);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.28);
    g.paintBand(0.45, 0.48, 2, -halfL + 0.04, halfL - 0.04, 1);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.54);

    // Гладкие окрашенные арки и пороги WRX
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.030, 0.034, smoothPaintMat);
        flare.position.set(side * (halfW - 0.006), rW + 0.013, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, halfWB * 1.48), smoothPaintMat);
      skirt.position.set(side * (halfW - 0.004), 0.21, 0);
      bodyGroup.add(skirt);
    });

    // Фирменная «ноздря» интеркулера и парные жалюзи на капоте GC8
    const scoopZ = -halfL + 0.90;
    const scoopBaseY = g.topOccupiedY(0, scoopZ);
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.078, 0.34), smoothPaintMat);
    scoop.position.set(0, scoopBaseY + 0.036, scoopZ);
    scoop.rotation.x = 0.10;
    const scoopHole = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.048, 0.04), sealMat);
    scoopHole.position.set(0, scoopBaseY + 0.042, scoopZ - 0.165);
    bodyGroup.add(scoop, scoopHole);
    [-1, 1].forEach((s) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.20), smoothDarkMat);
      vent.position.set(s * 0.42, g.topOccupiedY(s * 0.42, scoopZ - 0.14) + 0.008, scoopZ - 0.14);
      bodyGroup.add(vent);
    });

    // Решётка с эмблемой Subaru и красным WRX, прямоугольные фары и БОЛЬШИЕ белые ПТФ Hella
    const fHeadZ = g.frontMostZ(halfW * 0.50, 0.515);
    const gBox = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.62, 0.105, 0.05), sealMat);
    gBox.position.set(0, 0.515, fHeadZ + 0.02);
    bodyGroup.add(gBox);
    const wrxTex = makeBadgeTexture('WRX', '#14181e', '#d93025', '#2a303a', 96, 40);
    extraDisposables.push(wrxTex);
    const wrxBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.042),
      new THREE.MeshStandardMaterial({ map: wrxTex, roughness: 0.35 }),
    );
    wrxBadge.position.set(halfW * 0.19, 0.515, fHeadZ - 0.008);
    wrxBadge.rotation.y = Math.PI;
    bodyGroup.add(wrxBadge);

    const hellaWhiteTex = makeHellaCapTexture('#f2f4f7');
    extraDisposables.push(hellaWhiteTex);
    const hellaWhiteMat = new THREE.MeshStandardMaterial({ map: hellaWhiteTex, roughness: 0.34 });

    const fMouth = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.88, 0.14, 0.055), sealMat);
    fMouth.position.set(0, 0.285, frontZEdge + 0.022);
    bodyGroup.add(fMouth);

    [-1, 1].forEach((s) => {
      // Основная фара + янтарный угол
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.095, 0.048), headlightMat);
      refl.position.set(s * halfW * 0.58, 0.515, fHeadZ + 0.022);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.102, 0.018), clearLensMat);
      lens.position.set(s * halfW * 0.58, 0.515, fHeadZ - 0.002);
      const turn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.046, 0.055), amberMat);
      turn.position.set(s * halfW * 0.68, 0.36, frontZEdge + 0.012);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.062), amberMat);
      sideMarker.position.set(s * (halfW - 0.004), 0.52, -halfWB + 0.44);
      // Крупные круглые белые крышки Hella в бампере
      const fogRing = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.046, 20), sealMat);
      fogRing.rotation.x = Math.PI / 2;
      fogRing.position.set(s * halfW * 0.58, 0.295, frontZEdge - 0.006);
      const fogCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.016, 20), hellaWhiteMat);
      fogCap.rotation.x = -Math.PI / 2;
      fogCap.position.set(s * halfW * 0.58, 0.295, frontZEdge - 0.030);
      bodyGroup.add(refl, lens, turn, sideMarker, fogRing, fogCap);
    });

    // 4 чёрные дверные ручки, задние фонари и высокое раллийное антикрыло GC8
    [-1, 1].forEach((s) => {
      [-0.12, 0.60].forEach((hz) => {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.115), sealMat);
        handle.position.set(s * (halfW + 0.004), 0.72, hz);
        bodyGroup.add(handle);
      });
      const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.145, 0.042), brakeLightsMat);
      tailRed.position.set(s * halfW * 0.62, 0.58, rearZEdge - 0.002);
      const tailRev = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.056, 0.046), revMat);
      tailRev.position.set(s * halfW * 0.52, 0.53, rearZEdge + 0.002);
      bodyGroup.add(tailRed, tailRev);
    });
    const wingY = 1.02;
    const wingZ = halfL - 0.24;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.54, 0.044, 0.22), smoothPaintMat);
    blade.position.set(0, wingY, wingZ);
    blade.rotation.x = 0.06;
    blade.castShadow = true;
    bodyGroup.add(blade);
    [-1, 1].forEach((s) => {
      const leg = makeBeam(
        new THREE.Vector3(s * halfW * 0.68, 0.80, wingZ + 0.04),
        new THREE.Vector3(s * halfW * 0.68, wingY, wingZ - 0.01),
        0.044,
        0.16,
        smoothPaintMat,
      );
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.24), smoothPaintMat);
      endplate.position.set(s * halfW * 0.77, wingY + 0.006, wingZ);
      bodyGroup.add(leg, endplate);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.46, 0.21, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Остекление 4-дверного седана Impreza WRX + чёрные зеркала
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.62,
        zFrontTop: -0.10,
        zRearTop: 0.78,
        zRearBase: halfL - 0.56,
        yBase: 0.80,
        yRoof: H - 0.04,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.50,
        pillarCWidth: 0.115,
        rearQuarterBody: false,
        crown: 0.032,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.79, -0.38, sealMat, sealMat, glassMat);
    frontPlateY = 0.285;
    rearPlateY = 0.54;
  } else if (bs === 'honda_nsx') {
    // === 1990 HONDA NSX (NA1), vs = 0.026 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.39],
        [-0.88, 0.50],
        [-0.64, 0.59],
        [-0.28, 0.64],
        [0.44, 0.67],
        [0.88, 0.67],
        [1.0, 0.58],
      ],
      botCurve: [
        [-1.0, 0.18],
        [-0.84, 0.14],
        [0.84, 0.14],
        [1.0, 0.19],
      ],
      widthCurve: [
        [-1.0, 0.88],
        [-0.80, 0.99],
        [-0.22, 0.97],
        [0.42, 1.0],
        [0.90, 0.96],
        [1.0, 0.90],
      ],
      roundFenders: 0.034,
      tumblehomeTop: 0.036,
      rockerTuck: 0.028,
      browRake: 0.056,
      noseRound: 0.036,
      hoodCrown: 0.014,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.30);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.30);

    frontZEdge = g.frontMostZ(0, 0.26);
    rearZEdge = g.rearMostZ(0, 0.50);

    // Гладкие широкие арки, чёрная губа, БОКОВЫЕ ВОЗДУХОЗАБОРНИКИ MR-компоновки
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.030, 0.034, smoothPaintMat);
        flare.position.set(side * (halfW - 0.005), rW + 0.012, az);
        bodyGroup.add(flare);
      });
      const intakeBezel = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.24, 0.16), smoothDarkMat);
      intakeBezel.position.set(side * (halfW - 0.004), 0.42, 0.52);
      const intakeCore = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.19, 0.10), sealMat);
      intakeCore.position.set(side * (halfW - 0.002), 0.42, 0.50);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.030, 0.072), amberMat);
      sideMarker.position.set(side * (halfW - 0.014), 0.34, -halfWB - 0.46);
      bodyGroup.add(intakeBezel, intakeCore, sideMarker);
    });
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.76, 0.034, 0.14), sealMat);
    fLip.position.set(0, 0.15, frontZEdge + 0.04);
    bodyGroup.add(fLip);

    // Передний бампер NSX: широкая нижняя решётка, боковые карманы, узкие габариты с поворотниками
    const fMouth = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.90, 0.105, 0.05), sealMat);
    fMouth.position.set(0, 0.235, frontZEdge + 0.018);
    bodyGroup.add(fMouth);
    [-1, 1].forEach((s) => {
      const duct = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.068, 0.048), sealMat);
      duct.position.set(s * halfW * 0.66, 0.235, frontZEdge + 0.024);
      const drvLens = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.038, 0.018), clearLensMat);
      drvLens.position.set(s * halfW * 0.62, 0.335, frontZEdge - 0.002);
      const drvIn = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.026, 0.024), revMat);
      drvIn.position.set(s * halfW * 0.56, 0.335, frontZEdge + 0.008);
      const drvAmb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.026, 0.024), amberMat);
      drvAmb.position.set(s * halfW * 0.72, 0.335, frontZEdge + 0.008);
      bodyGroup.add(duct, drvLens, drvIn, drvAmb);
    });

    // Слепые фары NSX (широкие плоские крышки заподлицо)
    popupOpenRad = 0.58;
    const podZ = -halfL + 0.48;
    [-1, 1].forEach((s) => {
      const baseY = g.topOccupiedY(s * halfW * 0.56, podZ);
      const pivot = new THREE.Group();
      pivot.position.set(s * halfW * 0.56, baseY - 0.010, podZ - 0.16);
      const podLid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.024, 0.32), smoothPaintMat);
      podLid.position.set(0, 0.022, 0.16);
      const podHousing = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.086, 0.17), smoothDarkMat);
      podHousing.position.set(0, -0.026, 0.10);
      const podLens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.062, 0.026), headlightMat);
      podLens.position.set(0, -0.026, 0.012);
      podLens.rotation.x = -0.22;
      pivot.add(podLid, podHousing, podLens);
      bodyGroup.add(pivot);
      popupPivots.push(pivot);
    });

    // Эмблема Honda на низком носу
    const hTex = makeBadgeTexture('H', '#c41e24', '#f2f4f7', '#f2f4f7', 64, 52);
    extraDisposables.push(hTex);
    const hBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.064, 0.050),
      new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.30 }),
    );
    hBadge.position.set(0, g.topOccupiedY(0, frontZEdge + 0.28) + 0.005, frontZEdge + 0.28);
    hBadge.rotation.x = -Math.PI * 0.55;
    bodyGroup.add(hBadge);

    // Фирменная монолитная полоса задних фонарей + интегрированный спойлер NSX + двойной выхлоп
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.76, 0.14, 0.044), brakeLightsMat);
    rBar.position.set(0, 0.50, rearZEdge - 0.008);
    const rCenter = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.115, 0.048), sealMat);
    rCenter.position.set(0, 0.50, rearZEdge - 0.004);
    bodyGroup.add(rBar, rCenter);
    const rearWing = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.76, 0.044, 0.20), smoothPaintMat);
    rearWing.position.set(0, 0.76, rearZEdge - 0.14);
    rearWing.castShadow = true;
    bodyGroup.add(rearWing);
    [-1, 1].forEach((s) => {
      const sideBridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.30), smoothPaintMat);
      sideBridge.position.set(s * halfW * 0.85, 0.70, rearZEdge - 0.18);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 14), smoothChromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(s * 0.42, 0.19, rearZEdge + 0.01);
      bodyGroup.add(sideBridge, tip);
    });

    // Знаменитый ЧЁРНЫЙ «фонарь истребителя» (крыша + стойки = sealMat!)
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.78,
        zFrontTop: -0.18,
        zRearTop: 0.68,
        zRearBase: halfL - 0.64,
        yBase: 0.65,
        yRoof: H - 0.015,
        baseHalfW: halfW * 0.86,
        topHalfW: halfW * 0.72,
        pillarBZn: 0.64,
        pillarCWidth: 0.125,
        rearQuarterBody: true,
        crown: 0.030,
      },
      sealMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.86, 0.65, -0.52, sealMat, sealMat, glassMat);
    frontPlateY = 0.225;
    rearPlateY = 0.34;
  } else if (bs === 'skyline_r33_gtr') {
    // === 1995 NISSAN SKYLINE GT-R (BCNR33), vs = 0.028 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.58],
        [-0.88, 0.72],
        [-0.28, 0.79],
        [0.36, 0.83],
        [0.90, 0.80],
        [1.0, 0.70],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.84, 0.17],
        [0.84, 0.17],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.92],
        [-0.82, 1.0],
        [-0.22, 0.97],
        [0.40, 1.0],
        [0.88, 0.96],
        [1.0, 0.91],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.032],
        [0.0, 0.0],
        [0.60, 0.044],
        [1.0, 0.0],
      ],
      roundFenders: 0.030,
      tumblehomeTop: 0.032,
      rockerTuck: 0.024,
      browRake: 0.046,
      noseRound: 0.030,
      hoodCrown: 0.018,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.30);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.30);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.54);

    // Гладкие расширенные арки, пороги и нижняя губа BCNR33
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.035, 0.038, smoothPaintMat);
        flare.position.set(side * (halfW - 0.006), rW + 0.014, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.088, halfWB * 1.50), smoothPaintMat);
      skirt.position.set(side * (halfW - 0.004), 0.21, 0);
      bodyGroup.add(skirt);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.064), revMat);
      sideMarker.position.set(side * (halfW + 0.002), 0.52, -halfWB + 0.48);
      bodyGroup.add(sideMarker);
    });
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.82, 0.040, 0.12), smoothPaintMat);
    fLip.position.set(0, 0.175, frontZEdge + 0.04);
    bodyGroup.add(fLip);

    // Большой фронтальный интеркулер + двойные верхние прорези N1 + круглые ПТФ в боковых нишах
    const icBox = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.88, 0.19, 0.065), sealMat);
    icBox.position.set(0, 0.30, frontZEdge + 0.022);
    bodyGroup.add(icBox);
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.80, 0.012, 0.016), aluMat);
      fin.position.set(0, 0.22 + i * 0.032, frontZEdge - 0.004);
      bodyGroup.add(fin);
    }
    const fHeadZ = g.frontMostZ(halfW * 0.52, 0.535);
    [-1, 1].forEach((s) => {
      // Две фирменные узкие прорези над интеркулером
      const n1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.05), sealMat);
      n1.position.set(s * halfW * 0.36, 0.43, frontZEdge + 0.016);
      const fogPocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.115, 0.055), sealMat);
      fogPocket.position.set(s * halfW * 0.68, 0.295, frontZEdge + 0.024);
      const fogLens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.024, 14), revMat);
      fogLens.rotation.x = Math.PI / 2;
      fogLens.position.set(s * halfW * 0.68, 0.295, frontZEdge - 0.002);
      // Узкие затемнённые многолинзовые фары R33 под прозрачным колпаком
      const hHousing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.088, 0.05), smoothDarkMat);
      hHousing.position.set(s * halfW * 0.56, 0.535, fHeadZ + 0.024);
      const projOut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.026, 14), headlightMat);
      projOut.rotation.x = Math.PI / 2;
      projOut.position.set(s * (halfW * 0.56 + 0.085), 0.535, fHeadZ + 0.004);
      const projIn = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.026, 14), headlightMat);
      projIn.rotation.x = Math.PI / 2;
      projIn.position.set(s * (halfW * 0.56 - 0.065), 0.535, fHeadZ + 0.004);
      const hLens = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.090, 0.018), clearLensMat);
      hLens.position.set(s * halfW * 0.56, 0.535, fHeadZ - 0.006);
      bodyGroup.add(n1, fogPocket, fogLens, hHousing, projOut, projIn, hLens);
    });

    // Решётка с красным шильдиком GT-R
    const gMask = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.54, 0.092, 0.05), sealMat);
    gMask.position.set(0, 0.535, fHeadZ + 0.020);
    bodyGroup.add(gMask);
    const gtrTex = makeBadgeTexture('GT-R', '#1a1e24', '#f2f4f7', '#d42620', 128, 42);
    extraDisposables.push(gtrTex);
    const gtrBadgeMat = new THREE.MeshStandardMaterial({ map: gtrTex, roughness: 0.32 });
    const fBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.042), gtrBadgeMat);
    fBadge.position.set(0, 0.535, fHeadZ - 0.008);
    fBadge.rotation.y = Math.PI;
    bodyGroup.add(fBadge);

    // Задняя панель + 4 характерных круглых фонаря R33 (внешние крупнее внутренних)
    const rPanel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.82, 0.21, 0.045), smoothPaintMat);
    rPanel.position.set(0, 0.54, rearZEdge - 0.014);
    bodyGroup.add(rPanel);
    [-1, 1].forEach((s) => {
      [
        [halfW * 0.44, 0.068],
        [halfW * 0.72, 0.092],
      ].forEach(([lx, rad]) => {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.012, rad + 0.012, 0.028, 20), sealMat);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(s * lx, 0.54, rearZEdge + 0.006);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.032, 20), brakeLightsMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(s * lx, 0.54, rearZEdge + 0.010);
        const inner = new THREE.Mesh(
          new THREE.CylinderGeometry(rad * 0.34, rad * 0.34, 0.036, 14),
          lx > halfW * 0.55 ? amberMat : brakeLightsMat,
        );
        inner.rotation.x = Math.PI / 2;
        inner.position.set(s * lx, 0.54, rearZEdge + 0.012);
        bodyGroup.add(bezel, lamp, inner);
      });
    });
    const rearBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.048), gtrBadgeMat);
    rearBadge.position.set(halfW * 0.62, 0.68, rearZEdge + 0.002);
    bodyGroup.add(rearBadge);

    // Высокое скульптурное антикрыло BCNR33 с боковыми эмблемами GT-R
    const wingY = 1.015;
    const wingZ = halfL - 0.26;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.62, 0.046, 0.26), smoothPaintMat);
    blade.position.set(0, wingY, wingZ);
    blade.rotation.x = 0.09;
    blade.castShadow = true;
    bodyGroup.add(blade);
    [-1, 1].forEach((s) => {
      const upright = makeBeam(
        new THREE.Vector3(s * halfW * 0.72, 0.78, wingZ + 0.05),
        new THREE.Vector3(s * halfW * 0.72, wingY, wingZ - 0.01),
        0.046,
        0.19,
        smoothPaintMat,
      );
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.28), smoothPaintMat);
      endplate.position.set(s * halfW * 0.81, wingY + 0.008, wingZ);
      const wpBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.040), gtrBadgeMat);
      wpBadge.position.set(s * (halfW * 0.81 + 0.014), wingY + 0.008, wingZ);
      wpBadge.rotation.y = s * (Math.PI / 2);
      bodyGroup.add(upright, endplate, wpBadge);
    });

    // Дверные ручки + крупный титановый выхлоп
    [-1, 1].forEach((s) => {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.115), sealMat);
      handle.position.set(s * (halfW + 0.004), 0.71, 0.34);
      bodyGroup.add(handle);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.26, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.48, 0.20, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Гладкое остекление купе BCNR33
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.54,
        zFrontTop: -0.04,
        zRearTop: 0.88,
        zRearBase: halfL - 0.44,
        yBase: 0.81,
        yRoof: H - 0.04,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.56,
        pillarCWidth: 0.145,
        rearQuarterBody: true,
        crown: 0.032,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.80, -0.36, sealMat, sealMat, glassMat);
    frontPlateY = 0.26;
    rearPlateY = 0.52;
  } else if (bs === 'civic_ek9') {
    // === 1997 HONDA CIVIC TYPE R (EK9), vs = 0.025 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.50],
        [-0.86, 0.64],
        [-0.60, 0.72],
        [-0.22, 0.77],
        [0.50, 0.78],
        [0.92, 0.76],
        [1.0, 0.66],
      ],
      botCurve: [
        [-1.0, 0.20],
        [-0.84, 0.16],
        [0.84, 0.16],
        [1.0, 0.21],
      ],
      widthCurve: [
        [-1.0, 0.90],
        [-0.80, 1.0],
        [-0.20, 0.98],
        [0.52, 1.0],
        [0.90, 0.96],
        [1.0, 0.88],
      ],
      roundFenders: 0.032,
      tumblehomeTop: 0.032,
      rockerTuck: 0.026,
      browRake: 0.046,
      noseRound: 0.032,
      hoodCrown: 0.016,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.28);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.28);
    g.paintBand(0.45, 0.485, 2, -halfL + 0.14, halfL - 0.14, 1);

    frontZEdge = g.frontMostZ(0, 0.30);
    rearZEdge = g.rearMostZ(0, 0.52);

    // Гладкие арки и чёрные нижние пороги EK9
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.028, 0.032, smoothPaintMat);
        flare.position.set(side * (halfW - 0.006), rW + 0.012, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, halfWB * 1.48), smoothDarkMat);
      skirt.position.set(side * (halfW - 0.006), 0.20, 0);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.056), amberMat);
      sideMarker.position.set(side * (halfW + 0.002), 0.52, -halfWB + 0.42);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 0.11), smoothPaintMat);
      handle.position.set(side * (halfW + 0.004), 0.69, 0.26);
      bodyGroup.add(skirt, sideMarker, handle);
    });

    // Передний бампер EK9 с большой сетчатой решёткой, губой Type R и красной эмблемой Honda
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.78, 0.042, 0.12), smoothPaintMat);
    fLip.position.set(0, 0.17, frontZEdge + 0.04);
    const fMouth = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.92, 0.145, 0.055), sealMat);
    fMouth.position.set(0, 0.28, frontZEdge + 0.02);
    bodyGroup.add(fLip, fMouth);

    const fHeadZ = g.frontMostZ(halfW * 0.50, 0.50);
    const upperGrille = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.66, 0.088, 0.048), sealMat);
    upperGrille.position.set(0, 0.50, fHeadZ + 0.018);
    bodyGroup.add(upperGrille);
    const hTex = makeBadgeTexture('H', '#c92626', '#f2f4f7', '#f2f4f7', 64, 52);
    extraDisposables.push(hTex);
    const hBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.064, 0.050),
      new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.30 }),
    );
    hBadge.position.set(0, 0.50, fHeadZ - 0.010);
    hBadge.rotation.y = Math.PI;
    bodyGroup.add(hBadge);

    [-1, 1].forEach((s) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.05), sealMat);
      vent.position.set(s * halfW * 0.68, 0.28, frontZEdge + 0.022);
      const hHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.05), smoothDarkMat);
      hHousing.position.set(s * halfW * 0.58, 0.50, fHeadZ + 0.022);
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.086, 0.032), headlightMat);
      refl.position.set(s * halfW * 0.55, 0.50, fHeadZ + 0.004);
      const amb = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.080, 0.032), amberMat);
      amb.position.set(s * (halfW * 0.58 + 0.11), 0.50, fHeadZ + 0.006);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.112, 0.018), clearLensMat);
      lens.position.set(s * halfW * 0.58, 0.50, fHeadZ - 0.004);
      bodyGroup.add(vent, hHousing, refl, amb, lens);
    });

    // Вертикальные красно-белые фонари EK9, выхлоп и тёмный спойлер на крыше
    [-1, 1].forEach((s) => {
      const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.044), brakeLightsMat);
      tailRed.position.set(s * halfW * 0.80, 0.60, rearZEdge - 0.004);
      const tailClear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.068, 0.048), revMat);
      tailClear.position.set(s * halfW * 0.80, 0.50, rearZEdge);
      bodyGroup.add(tailRed, tailClear);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.22, 14), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.42, 0.195, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Остекление хэтчбека EK9
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.64,
        zFrontTop: -0.10,
        zRearTop: halfL - 0.56,
        zRearBase: halfL - 0.14,
        yBase: 0.77,
        yRoof: H - 0.03,
        baseHalfW: halfW * 0.90,
        topHalfW: halfW * 0.78,
        pillarBZn: 0.52,
        pillarCWidth: 0.12,
        rearQuarterBody: true,
        crown: 0.032,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    const roofWing = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.46, 0.048, 0.24), smoothDarkMat);
    roofWing.position.set(0, H - 0.025, halfL - 0.44);
    roofWing.rotation.x = -0.12;
    roofWing.castShadow = true;
    bodyGroup.add(roofWing);
    addSideMirror(bodyGroup, halfW * 0.89, 0.77, -0.38, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.28;
    rearPlateY = 0.45;
  } else if (bs === 'silvia_s15') {
    // === 1999 NISSAN SILVIA SPEC-R (S15), vs = 0.026 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.46],
        [-0.86, 0.60],
        [-0.64, 0.68],
        [-0.24, 0.73],
        [0.44, 0.76],
        [0.88, 0.76],
        [1.0, 0.66],
      ],
      botCurve: [
        [-1.0, 0.19],
        [-0.84, 0.155],
        [0.84, 0.155],
        [1.0, 0.20],
      ],
      widthCurve: [
        [-1.0, 0.88],
        [-0.82, 0.99],
        [-0.20, 0.96],
        [0.42, 1.0],
        [0.88, 0.95],
        [1.0, 0.88],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.56, 0.024],
        [0.0, -0.012],
        [0.58, 0.030],
        [1.0, 0.0],
      ],
      roundFenders: 0.034,
      tumblehomeTop: 0.036,
      rockerTuck: 0.028,
      browRake: 0.052,
      noseRound: 0.036,
      hoodCrown: 0.018,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.28);
    rearZEdge = g.rearMostZ(0, 0.56);

    // Гладкие арки и aero-пороги S15
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.030, 0.034, smoothPaintMat);
        flare.position.set(side * (halfW - 0.006), rW + 0.012, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.078, halfWB * 1.48), smoothPaintMat);
      skirt.position.set(side * (halfW - 0.004), 0.20, 0);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.058), amberMat);
      sideMarker.position.set(side * (halfW + 0.002), 0.50, -halfWB + 0.44);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.11), smoothPaintMat);
      handle.position.set(side * (halfW + 0.004), 0.67, 0.30);
      bodyGroup.add(skirt, sideMarker, handle);
    });

    // Фирменный передний aero-бампер S15: центральный воздухозаборник с перемычкой + два боковых колодца
    const fMouth = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.72, 0.15, 0.055), sealMat);
    fMouth.position.set(0, 0.26, frontZEdge + 0.02);
    const fBar = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.15, 0.062), smoothPaintMat);
    fBar.position.set(0, 0.26, frontZEdge + 0.014);
    bodyGroup.add(fMouth, fBar);

    const fHeadZ = g.frontMostZ(halfW * 0.52, 0.48);
    [-1, 1].forEach((s) => {
      const duct = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.052), sealMat);
      duct.position.set(s * halfW * 0.64, 0.26, frontZEdge + 0.026);
      // Острые раскосые фары S15 с линзой
      const hHousing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.088, 0.048), smoothDarkMat);
      hHousing.position.set(s * halfW * 0.56, 0.48, fHeadZ + 0.024);
      hHousing.rotation.y = s * -0.14;
      const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 16), headlightMat);
      proj.rotation.x = Math.PI / 2;
      proj.position.set(s * halfW * 0.56, 0.48, fHeadZ + 0.002);
      const hInner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.058, 0.028), headlightMat);
      hInner.position.set(s * halfW * 0.46, 0.48, fHeadZ + 0.006);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.090, 0.016), clearLensMat);
      lens.position.set(s * halfW * 0.56, 0.48, fHeadZ - 0.006);
      lens.rotation.y = s * -0.14;
      bodyGroup.add(duct, hHousing, proj, hInner, lens);
    });
    // Узкая щель решётки S15
    const slit = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.44, 0.036, 0.04), sealMat);
    slit.position.set(0, 0.48, fHeadZ + 0.016);
    bodyGroup.add(slit);

    // Задние фонари S15 + аккуратное aero-антикрыло + выхлоп
    [-1, 1].forEach((s) => {
      const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.135, 0.042), brakeLightsMat);
      tailRed.position.set(s * halfW * 0.62, 0.56, rearZEdge - 0.004);
      const tailRev = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.056, 0.046), revMat);
      tailRev.position.set(s * halfW * 0.48, 0.52, rearZEdge);
      bodyGroup.add(tailRed, tailRev);
    });
    const wingY = 0.855;
    const wingZ = halfL - 0.24;
    const s15Wing = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.46, 0.038, 0.20), smoothPaintMat);
    s15Wing.position.set(0, wingY, wingZ);
    s15Wing.rotation.x = 0.06;
    s15Wing.castShadow = true;
    bodyGroup.add(s15Wing);
    [-1, 1].forEach((s) => {
      bodyGroup.add(
        makeBeam(
          new THREE.Vector3(s * halfW * 0.66, 0.74, wingZ + 0.02),
          new THREE.Vector3(s * halfW * 0.66, wingY, wingZ - 0.01),
          0.040,
          0.16,
          smoothPaintMat,
        ),
      );
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.46, 0.195, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Плавное купе-остекление S15
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.56,
        zFrontTop: -0.02,
        zRearTop: 0.78,
        zRearBase: halfL - 0.44,
        yBase: 0.74,
        yRoof: H - 0.03,
        baseHalfW: halfW * 0.88,
        topHalfW: halfW * 0.74,
        pillarBZn: 0.56,
        pillarCWidth: 0.135,
        rearQuarterBody: true,
        crown: 0.034,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.88, 0.74, -0.34, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.24;
    rearPlateY = 0.49;
  } else if (bs === 'lancer_evo6') {
    // === 1999 MITSUBISHI LANCER EVOLUTION VI (CP9A), vs = 0.027 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.56],
        [-0.86, 0.71],
        [-0.60, 0.77],
        [-0.22, 0.81],
        [0.44, 0.83],
        [0.88, 0.81],
        [1.0, 0.72],
      ],
      botCurve: [
        [-1.0, 0.21],
        [-0.84, 0.17],
        [0.84, 0.17],
        [1.0, 0.22],
      ],
      widthCurve: [
        [-1.0, 0.92],
        [-0.82, 1.0],
        [-0.20, 0.97],
        [0.44, 1.0],
        [0.88, 0.97],
        [1.0, 0.92],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.032],
        [0.0, 0.0],
        [0.60, 0.038],
        [1.0, 0.0],
      ],
      roundFenders: 0.024,
      tumblehomeTop: 0.030,
      rockerTuck: 0.022,
      browRake: 0.042,
      noseRound: 0.024,
      hoodCrown: 0.016,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.34);
    rearZEdge = g.rearMostZ(0, 0.56);

    // Расширенные раллийные крылья и глубокие пороги Evo VI
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.034, 0.038, smoothPaintMat);
        flare.position.set(side * (halfW - 0.006), rW + 0.013, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, halfWB * 1.48), smoothPaintMat);
      skirt.position.set(side * (halfW - 0.002), 0.215, 0);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.056), amberMat);
      sideMarker.position.set(side * (halfW + 0.003), 0.52, -halfWB + 0.44);
      [-0.10, 0.58].forEach((hz) => {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 0.11), smoothPaintMat);
        handle.position.set(side * (halfW + 0.005), 0.72, hz);
        bodyGroup.add(handle);
      });
      bodyGroup.add(skirt, sideMarker);
    });

    // Знаменитые двойные чёрные решётки отвода тепла + боковая ноздря на капоте Evo VI
    const ventZ = -halfL + 0.88;
    const ventBaseY = g.topOccupiedY(0, ventZ);
    [-0.17, 0.17].forEach((vx) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.28), sealMat);
      vent.position.set(vx, ventBaseY + 0.006, ventZ);
      vent.rotation.x = 0.08;
      bodyGroup.add(vent);
    });
    const sideScoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.034, 0.20), smoothPaintMat);
    sideScoop.position.set(-0.46, g.topOccupiedY(-0.46, ventZ - 0.22) + 0.012, ventZ - 0.22);
    const sideScoopIn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.020, 0.04), sealMat);
    sideScoopIn.position.set(-0.46, g.topOccupiedY(-0.46, ventZ - 0.22) + 0.014, ventZ - 0.31);
    bodyGroup.add(sideScoop, sideScoopIn);

    // Агрессивный бампер Evo VI: огромный фронтальный интеркулер + боковые каналы + круглые ПТФ
    const icBox = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.88, 0.21, 0.068), sealMat);
    icBox.position.set(0, 0.30, frontZEdge + 0.022);
    bodyGroup.add(icBox);
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.80, 0.014, 0.018), aluMat);
      fin.position.set(0, 0.215 + i * 0.034, frontZEdge - 0.004);
      bodyGroup.add(fin);
    }
    const fHeadZ = g.frontMostZ(halfW * 0.54, 0.525);
    const gMask = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.62, 0.098, 0.05), sealMat);
    gMask.position.set(0, 0.525, fHeadZ + 0.018);
    bodyGroup.add(gMask);
    [-1, 1].forEach((s) => {
      const fogHole = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.052, 16), sealMat);
      fogHole.rotation.x = Math.PI / 2;
      fogHole.position.set(s * halfW * 0.72, 0.305, frontZEdge + 0.012);
      const sideDuct = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.055), sealMat);
      sideDuct.position.set(s * halfW * 0.52, 0.305, frontZEdge + 0.024);
      const hHousing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.098, 0.048), smoothDarkMat);
      hHousing.position.set(s * halfW * 0.58, 0.525, fHeadZ + 0.022);
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.076, 0.028), headlightMat);
      refl.position.set(s * halfW * 0.55, 0.525, fHeadZ + 0.004);
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.076, 0.028), revMat);
      corner.position.set(s * (halfW * 0.58 + 0.13), 0.525, fHeadZ + 0.006);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.100, 0.018), clearLensMat);
      lens.position.set(s * halfW * 0.58, 0.525, fHeadZ - 0.004);
      bodyGroup.add(fogHole, sideDuct, hHousing, refl, corner, lens);
    });

    // Задние вертикальные фонари + фирменное двухэтажное антикрыло-биплан Evo VI
    [-1, 1].forEach((s) => {
      const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.042), brakeLightsMat);
      tailRed.position.set(s * halfW * 0.78, 0.60, rearZEdge - 0.004);
      bodyGroup.add(tailRed);
    });
    const wingY = 1.07;
    const wingZ = halfL - 0.24;
    const topBlade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.040, 0.22), smoothPaintMat);
    topBlade.position.set(0, wingY, wingZ);
    topBlade.rotation.x = 0.08;
    topBlade.castShadow = true;
    const midBlade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.52, 0.032, 0.17), smoothPaintMat);
    midBlade.position.set(0, wingY - 0.10, wingZ + 0.02);
    midBlade.rotation.x = 0.05;
    bodyGroup.add(topBlade, midBlade);
    [-1, 1].forEach((s) => {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.27, 0.28), smoothPaintMat);
      endplate.position.set(s * halfW * 0.78, wingY - 0.11, wingZ + 0.01);
      endplate.castShadow = true;
      bodyGroup.add(endplate);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.24, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.46, 0.21, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Остекление 4-дверного седана Evo VI
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.60,
        zFrontTop: -0.06,
        zRearTop: 0.78,
        zRearBase: halfL - 0.56,
        yBase: 0.81,
        yRoof: H - 0.035,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.50,
        pillarCWidth: 0.12,
        rearQuarterBody: false,
        crown: 0.034,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.80, -0.36, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.29;
    rearPlateY = 0.55;
  } else if (bs === 'honda_s2000') {
    // === 1999 HONDA S2000 (AP1) — ОТКРЫТЫЙ РОДСТЕР, vs = 0.025 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.44],
        [-0.88, 0.56],
        [-0.62, 0.65],
        [-0.18, 0.71],
        [0.44, 0.72],
        [0.88, 0.72],
        [1.0, 0.62],
      ],
      botCurve: [
        [-1.0, 0.19],
        [-0.84, 0.155],
        [0.84, 0.155],
        [1.0, 0.20],
      ],
      widthCurve: [
        [-1.0, 0.86],
        [-0.80, 0.99],
        [-0.18, 0.96],
        [0.44, 1.0],
        [0.90, 0.95],
        [1.0, 0.86],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.024],
        [0.0, -0.012],
        [0.62, 0.030],
        [1.0, 0.0],
      ],
      roundFenders: 0.038,
      tumblehomeTop: 0.036,
      rockerTuck: 0.030,
      browRake: 0.056,
      noseRound: 0.042,
      hoodCrown: 0.018,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.29);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.29);

    frontZEdge = g.frontMostZ(0, 0.28);
    rearZEdge = g.rearMostZ(0, 0.52);

    // Гладкие арки и боковые повторители
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.028, 0.032, smoothPaintMat);
        flare.position.set(side * (halfW - 0.005), rW + 0.012, az);
        bodyGroup.add(flare);
      });
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.052), revMat);
      sideMarker.position.set(side * (halfW + 0.001), 0.50, -halfWB + 0.44);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.026, 0.10), smoothPaintMat);
      handle.position.set(side * (halfW + 0.004), 0.65, 0.34);
      bodyGroup.add(sideMarker, handle);
    });

    // Низкий бампер AP1 с широким трапециевидным воздухозаборником и боковыми нишами
    const fMouth = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.86, 0.135, 0.055), sealMat);
    fMouth.position.set(0, 0.26, frontZEdge + 0.02);
    bodyGroup.add(fMouth);
    const fHeadZ = g.frontMostZ(halfW * 0.52, 0.465);
    [-1, 1].forEach((s) => {
      const duct = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.072, 0.048), sealMat);
      duct.position.set(s * halfW * 0.64, 0.26, frontZEdge + 0.028);
      const hHousing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.095, 0.048), smoothDarkMat);
      hHousing.position.set(s * halfW * 0.56, 0.465, fHeadZ + 0.026);
      hHousing.rotation.y = s * -0.18;
      const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 16), headlightMat);
      proj.rotation.x = Math.PI / 2;
      proj.position.set(s * halfW * 0.54, 0.465, fHeadZ + 0.006);
      const hClear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.068, 0.024), revMat);
      hClear.position.set(s * (halfW * 0.56 + 0.12), 0.465, fHeadZ + 0.010);
      hClear.rotation.y = s * -0.18;
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.098, 0.016), clearLensMat);
      lens.position.set(s * halfW * 0.56, 0.465, fHeadZ - 0.004);
      lens.rotation.y = s * -0.18;
      bodyGroup.add(duct, hHousing, proj, hClear, lens);
    });

    // Открытый кокпит родстера S2000: чёрная рамка лобового, 2 кресла, дуги безопасности, сложенный верх
    const wbHalf = halfW * 0.84;
    const wtHalf = halfW * 0.74;
    const zWFBase = -0.18;
    const zWFTop = 0.22;
    const yWFBase = 0.70;
    const yWFTop = H - 0.06;
    const wsQuad = new QuadBuilder();
    wsQuad.addQuad(
      [-wbHalf * 0.94, yWFBase - 0.02, zWFBase],
      [wbHalf * 0.94, yWFBase - 0.02, zWFBase],
      [wtHalf * 0.94, yWFTop, zWFTop],
      [-wtHalf * 0.94, yWFTop, zWFTop],
      [0, 0.65, -0.76],
    );
    bodyGroup.add(new THREE.Mesh(wsQuad.toGeometry(), glassMat));
    [-1, 1].forEach((s) => {
      bodyGroup.add(
        makeBeam(
          new THREE.Vector3(s * wbHalf, yWFBase - 0.02, zWFBase),
          new THREE.Vector3(s * wtHalf, yWFTop, zWFTop),
          0.044,
          0.046,
          sealMat,
        ),
      );
    });
    bodyGroup.add(
      makeBeam(
        new THREE.Vector3(-wtHalf, yWFTop, zWFTop),
        new THREE.Vector3(wtHalf, yWFTop, zWFTop),
        0.042,
        0.044,
        sealMat,
      ),
    );
    // Тёмная ванна кокпита, торпедо, руль, 2 спортивных кресла и дуги безопасности
    const tub = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.48, 0.14, 1.02), sealMat);
    tub.position.set(0, 0.68, 0.42);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.46, 0.18, 0.26), smoothDarkMat);
    dash.position.set(0, 0.76, -0.02);
    const steering = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 16), sealMat);
    steering.position.set(0.32, 0.80, 0.16);
    steering.rotation.x = 0.35;
    const tonneau = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.11, 0.36), sealMat);
    tonneau.position.set(0, 0.74, 0.92);
    bodyGroup.add(tub, dash, steering, tonneau);
    [-0.32, 0.32].forEach((sx) => {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.11), smoothDarkMat);
      seatBack.position.set(sx, 0.84, 0.66);
      seatBack.rotation.x = -0.18;
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.10), smoothDarkMat);
      headrest.position.set(sx, 1.03, 0.70);
      const rollHoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 8, 16, Math.PI), sealMat);
      rollHoop.position.set(sx, 0.89, 0.80);
      bodyGroup.add(seatBack, headrest, rollHoop);
    });

    // Задние фонари S2000 + двойной выхлоп
    [-1, 1].forEach((s) => {
      const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.115, 0.042), brakeLightsMat);
      tailRed.position.set(s * halfW * 0.64, 0.54, rearZEdge - 0.004);
      const tailAmber = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.056, 0.046), amberMat);
      tailAmber.position.set(s * halfW * 0.76, 0.54, rearZEdge);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 14), smoothChromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(s * 0.44, 0.195, rearZEdge + 0.01);
      bodyGroup.add(tailRed, tailAmber, tip);
    });
    addSideMirror(bodyGroup, halfW * 0.86, 0.71, -0.06, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.235;
    rearPlateY = 0.41;
  } else if (bs === 'skyline_r34_gtr') {
    // === 1999 NISSAN SKYLINE GT-R (BNR34), vs = 0.028 м ===
    g.sculptLowerBody({
      zStart: -halfL + 0.04,
      zEnd: halfL - 0.04,
      deckCurve: [
        [-1.0, 0.58],
        [-0.86, 0.73],
        [-0.24, 0.80],
        [0.42, 0.84],
        [0.90, 0.82],
        [1.0, 0.72],
      ],
      botCurve: [
        [-1.0, 0.205],
        [-0.84, 0.165],
        [0.84, 0.165],
        [1.0, 0.215],
      ],
      widthCurve: [
        [-1.0, 0.93],
        [-0.82, 1.0],
        [-0.20, 0.97],
        [0.40, 1.0],
        [0.88, 0.97],
        [1.0, 0.92],
      ],
      haunchCurve: [
        [-1.0, 0.0],
        [-0.58, 0.036],
        [0.0, 0.0],
        [0.62, 0.046],
        [1.0, 0.0],
      ],
      roundFenders: 0.022,
      tumblehomeTop: 0.028,
      rockerTuck: 0.022,
      browRake: 0.040,
      noseRound: 0.022,
      hoodCrown: 0.016,
    });
    g.carveArch(-halfWB, archR, rW + 0.01, halfW - 0.30);
    g.carveArch(halfWB, archR, rW + 0.01, halfW - 0.30);

    frontZEdge = g.frontMostZ(0, 0.32);
    rearZEdge = g.rearMostZ(0, 0.55);

    // Гладкие расширенные арки, глубокие пороги и чёрный нижний сплиттер BNR34
    [-1, 1].forEach((side) => {
      [-halfWB, halfWB].forEach((az) => {
        const flare = makeArchFlare(archR - 0.008, archR + 0.036, 0.038, smoothPaintMat);
        flare.position.set(side * (halfW - 0.004), rW + 0.014, az);
        bodyGroup.add(flare);
      });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.092, halfWB * 1.48), smoothPaintMat);
      skirt.position.set(side * (halfW - 0.002), 0.21, 0);
      const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.058), revMat);
      sideMarker.position.set(side * (halfW + 0.003), 0.54, -halfWB + 0.46);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.11), smoothPaintMat);
      handle.position.set(side * (halfW + 0.004), 0.72, 0.32);
      bodyGroup.add(skirt, sideMarker, handle);
    });
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 0.036, 0.14), sealMat);
    fLip.position.set(0, 0.17, frontZEdge + 0.035);
    bodyGroup.add(fLip);

    // Огромный фронтальный интеркулер + боковые вертикальные воздуховоды бампера R34
    const icBox = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.90, 0.20, 0.068), sealMat);
    icBox.position.set(0, 0.30, frontZEdge + 0.022);
    bodyGroup.add(icBox);
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.82, 0.013, 0.018), aluMat);
      fin.position.set(0, 0.22 + i * 0.032, frontZEdge - 0.004);
      bodyGroup.add(fin);
    }
    const fHeadZ = g.frontMostZ(halfW * 0.54, 0.54);
    [-1, 1].forEach((s) => {
      const vSlot = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.20, 0.052), sealMat);
      vSlot.position.set(s * halfW * 0.82, 0.31, frontZEdge + 0.024);
      const fogSq = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.058, 0.04), revMat);
      fogSq.position.set(s * halfW * 0.66, 0.36, frontZEdge + 0.010);
      const hHousing = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.095, 0.050), smoothDarkMat);
      hHousing.position.set(s * halfW * 0.56, 0.54, fHeadZ + 0.022);
      const projOut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 14), headlightMat);
      projOut.rotation.x = Math.PI / 2;
      projOut.position.set(s * (halfW * 0.56 + 0.09), 0.54, fHeadZ + 0.004);
      const projIn = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.026, 14), headlightMat);
      projIn.rotation.x = Math.PI / 2;
      projIn.position.set(s * (halfW * 0.56 - 0.075), 0.54, fHeadZ + 0.004);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.098, 0.018), clearLensMat);
      lens.position.set(s * halfW * 0.56, 0.54, fHeadZ - 0.006);
      bodyGroup.add(vSlot, fogSq, hHousing, projOut, projIn, lens);
    });

    // Решётка с красной эмблемой GT-R
    const gMask = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.56, 0.098, 0.05), sealMat);
    gMask.position.set(0, 0.54, fHeadZ + 0.020);
    bodyGroup.add(gMask);
    const gtrTex = makeBadgeTexture('GT-R', '#1a1e24', '#f2f4f7', '#d42620', 128, 42);
    extraDisposables.push(gtrTex);
    const gtrBadgeMat = new THREE.MeshStandardMaterial({ map: gtrTex, roughness: 0.32 });
    const fBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.044), gtrBadgeMat);
    fBadge.position.set(0, 0.54, fHeadZ - 0.008);
    fBadge.rotation.y = Math.PI;
    bodyGroup.add(fBadge);

    // 4 круглых культовых фонаря BNR34 (внешние крупнее внутренних) + нижний диффузор
    const rDiff = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.11, 0.08), sealMat);
    rDiff.position.set(0, 0.21, rearZEdge - 0.006);
    bodyGroup.add(rDiff);
    [-1, 1].forEach((s) => {
      [
        [halfW * 0.44, 0.068],
        [halfW * 0.72, 0.094],
      ].forEach(([lx, rad]) => {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.012, rad + 0.012, 0.028, 20), sealMat);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(s * lx, 0.55, rearZEdge + 0.006);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.032, 20), brakeLightsMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(s * lx, 0.55, rearZEdge + 0.010);
        bodyGroup.add(bezel, lamp);
      });
    });
    const rearBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.048), gtrBadgeMat);
    rearBadge.position.set(halfW * 0.62, 0.69, rearZEdge + 0.002);
    bodyGroup.add(rearBadge);

    // Высокое двухплоскостное антикрыло BNR34 с боковыми торцами и GT-R шильдиками
    const wingY = 1.07;
    const wingZ = halfL - 0.25;
    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.66, 0.042, 0.24), smoothDarkMat);
    upperBlade.position.set(0, wingY, wingZ);
    upperBlade.rotation.x = 0.08;
    upperBlade.castShadow = true;
    const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.030, 0.14), smoothPaintMat);
    lowerBar.position.set(0, wingY - 0.075, wingZ + 0.01);
    bodyGroup.add(upperBlade, lowerBar);
    [-1, 1].forEach((s) => {
      const upright = makeBeam(
        new THREE.Vector3(s * halfW * 0.72, 0.80, wingZ + 0.04),
        new THREE.Vector3(s * halfW * 0.72, wingY, wingZ - 0.01),
        0.050,
        0.20,
        smoothPaintMat,
      );
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.12, 0.26), smoothPaintMat);
      endplate.position.set(s * halfW * 0.83, wingY - 0.01, wingZ);
      const wpBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.038), gtrBadgeMat);
      wpBadge.position.set(s * (halfW * 0.83 + 0.014), wingY - 0.01, wingZ);
      wpBadge.rotation.y = s * (Math.PI / 2);
      bodyGroup.add(upright, endplate, wpBadge);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.26, 16), smoothChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(-0.48, 0.205, rearZEdge + 0.01);
    bodyGroup.add(exhaust);

    // Остекление купе BNR34
    buildSmoothGreenhouse(
      bodyGroup,
      {
        zFrontBase: -0.54,
        zFrontTop: -0.02,
        zRearTop: 0.88,
        zRearBase: halfL - 0.44,
        yBase: 0.82,
        yRoof: H - 0.035,
        baseHalfW: halfW * 0.89,
        topHalfW: halfW * 0.76,
        pillarBZn: 0.56,
        pillarCWidth: 0.145,
        rearQuarterBody: true,
        crown: 0.030,
      },
      smoothPaintMat,
      glassMat,
      sealMat,
      interiorMat,
    );
    addSideMirror(bodyGroup, halfW * 0.89, 0.81, -0.34, smoothPaintMat, sealMat, glassMat);
    frontPlateY = 0.26;
    rearPlateY = 0.52;
  }

  // === СБОРКА ЖАДНО-ОБЪЕДИНЁННОГО ВОКСЕЛЬНОГО КУЗОВА ===
  const matMap: Record<Exclude<HVK, 0>, THREE.Material> = {
    1: paintMat,
    2: darkMat,
    3: chromeMat,
    5: headlightMat,
    6: brakeLightsMat,
    7: amberMat,
    8: revMat,
    9: redAccentMat,
    11: secondaryMat,
    12: aluMat,
    13: interiorMat,
  };
  const buckets = g.buildGreedyBuckets();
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

  // Номерные знаки
  const plateTex = makePlateTexture(car.year);
  extraDisposables.push(plateTex);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.48 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.135, 0.016), plateMat);
  frontPlate.position.set(0, frontPlateY, frontZEdge - 0.014);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.145, 0.016), plateMat);
  rearPlate.position.set(0, rearPlateY, rearZEdge + 0.014);
  bodyGroup.add(frontPlate, rearPlate);

  // Свет фар и неон
  const headlightSpotL = new THREE.SpotLight(0xfff1cf, 0, 72, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotL.position.set(-halfW * 0.65, 0.56, -halfL - 0.06);
  headlightSpotL.target.position.set(-halfW * 0.45, -0.8, -halfL - 30);
  const headlightSpotR = new THREE.SpotLight(0xfff1cf, 0, 72, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotR.position.set(halfW * 0.65, 0.56, -halfL - 0.06);
  headlightSpotR.target.position.set(halfW * 0.45, -0.8, -halfL - 30);
  bodyGroup.add(headlightSpotL, headlightSpotL.target, headlightSpotR, headlightSpotR.target);

  const neonLight = new THREE.PointLight(visual.neonColor, 0, 6.5, 1.8);
  neonLight.position.set(0, 0.12, 0);
  const neonBarMat = new THREE.MeshBasicMaterial({ color: visual.neonColor });
  bodyGroup.add(neonLight);

  // Совместимость с обвесами из гаража
  const kitGroups = {
    street_lip: new THREE.Group(),
    gt_wing: new THREE.Group(),
    wide_rally: new THREE.Group(),
  };
  const kLip = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.86, 0.042, 0.14), sealMat);
  kLip.position.set(0, 0.18, frontZEdge + 0.02);
  kitGroups.street_lip.add(kLip);
  const kWing = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.72, 0.045, 0.22), smoothDarkMat);
  kWing.position.set(
    0,
    bs === 'skyline_r32_gtr' || bs === 'skyline_r33_gtr' || bs === 'skyline_r34_gtr' || bs === 'lancer_evo6'
      ? 1.08
      : bs === 'impreza_gc8'
        ? 1.05
        : bs === 'galant_vr4' || bs === 'civic_ek9'
          ? 0.99
          : bs === 'honda_nsx' || bs === 'honda_s2000'
            ? 0.84
            : bs === 'rx7_fc' || bs === 'rx7_fd' || bs === 'silvia_s15'
              ? 0.92
              : 0.95,
    rearZEdge - 0.18,
  );
  kitGroups.gt_wing.add(kWing);
  bodyGroup.add(kitGroups.street_lip, kitGroups.gt_wing, kitGroups.wide_rally);

  // === МНОГОСОСТАВНЫЕ ГЛАДКИЕ КОЛЁСА (по модели + тормоза) ===
  const wheelStyle: 'watanabe_8' | 'gtr_5' | 'gtr_6' | 'rally_white' | 'mesh_bbs' =
    bs === 'ae86_trueno'
      ? 'watanabe_8'
      : bs === 'galant_vr4' || bs === 'lancer_evo6'
        ? 'rally_white'
        : bs === 'silvia_s13'
          ? 'mesh_bbs'
          : bs === 'skyline_r34_gtr'
            ? 'gtr_6'
            : 'gtr_5';
  const wheelPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfWB],
    [halfTrack, -halfWB],
    [-halfTrack, halfWB],
    [halfTrack, halfWB],
  ];
  wheelCoords.forEach(([wx, wz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, rW, wz);
    const spin = buildHybridWheel(
      rW,
      car.wheelWidthM,
      wheelStyle,
      tireMat,
      rimMat,
      lipMat,
      smoothDarkMat,
      rotorMat,
      caliperMat,
    );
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

  const envMats = [
    paintMat,
    smoothPaintMat,
    secondaryMat,
    smoothSecondaryMat,
    glassMat,
    chromeMat,
    smoothChromeMat,
    aluMat,
    rimMat,
    lipMat,
    rotorMat,
  ];

  const applyVisual = (
    vis: VisualCustomization,
    rideHeight: number,
    frontCamber: number,
    rearCamber: number,
  ) => {
    paintMat.color.set(vis.primaryColor);
    smoothPaintMat.color.set(vis.primaryColor);
    secondaryMat.color.set(vis.twoTone ? vis.secondaryColor : secondaryDefault);
    smoothSecondaryMat.color.set(vis.twoTone ? vis.secondaryColor : secondaryDefault);
    const rough = vis.paintFinish === 'matte' ? 0.84 : vis.paintFinish === 'chrome' ? 0.14 : baseRough;
    const metal = vis.paintFinish === 'chrome' ? 0.86 : vis.paintFinish === 'metallic' ? 0.56 : baseMetal;
    const coat = vis.paintFinish === 'matte' ? 0 : 0.55;
    paintMat.roughness = rough;
    paintMat.metalness = metal;
    paintMat.clearcoat = coat;
    smoothPaintMat.roughness = Math.max(0.14, rough - 0.06);
    smoothPaintMat.metalness = metal;
    smoothPaintMat.clearcoat = vis.paintFinish === 'matte' ? 0 : 0.72;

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

  const updateSuspensionVisuals = (wheelOffsetsY: number[], steerRad: number, wheelRots: number[]) => {
    for (let i = 0; i < 4; i++) {
      wheelPivots[i].position.y = rW + (wheelOffsetsY[i] ?? 0);
      wheelPivots[i].rotation.y = i < 2 ? -steerRad : 0;
      wheelSpins[i].rotation.x = wheelRots[i] ?? 0;
    }
  };

  let popupAngle = 0;
  const updateFeatures = (dt: number, headlightsOn: boolean, _isRaining: boolean, _speedKmh: number) => {
    const targetPopup = headlightsOn ? popupOpenRad : 0;
    popupAngle += (targetPopup - popupAngle) * Math.min(1, dt * 5.2);
    for (const p of popupPivots) p.rotation.x = popupAngle;
  };

  const setEnvMap = (env: THREE.Texture | null) => {
    for (const m of envMats) {
      m.envMap = env;
      m.needsUpdate = true;
    }
  };

  const setVisualDamage = (amount: number) => {
    paintMat.clearcoatRoughness = Math.min(0.85, 0.16 + amount * 0.45);
    smoothPaintMat.clearcoatRoughness = Math.min(0.85, 0.12 + amount * 0.45);
  };

  applyVisual(visual, 0, -0.5, 0);

  const dispose = () => {
    paintTexture.dispose();
    extraDisposables.forEach((t) => t.dispose());
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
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
