import * as THREE from 'three';
import { CarBaseSpecs, VisualCustomization } from '../types/game';
import type { CarMeshRig } from './carBuilder';

export type CarRenderStyle = 'current' | 'lowpoly' | 'voxel';

/** Вспомогательный конструктор четырёхугольника с авто-проверкой внешней нормали */
function pushOrientedQuad(
  arr: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  outHint: [number, number, number],
): void {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const dot = nx * outHint[0] + ny * outHint[1] + nz * outHint[2];
  if (dot >= 0) {
    arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    arr.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  } else {
    arr.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
    arr.push(a[0], a[1], a[2], d[0], d[1], d[2], c[0], c[1], c[2]);
  }
}

function makePlateTexture(year: number, pixelated: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2ede0';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#24583b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 56);
  ctx.fillStyle = '#1e5034';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('品川 55', 64, 24);
  ctx.font = 'bold 26px monospace';
  ctx.fillText(String(year).slice(0, 2) + '-' + String(year).slice(2), 64, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (pixelated) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
  }
  return tex;
}

function createBaseRigShell(car: CarBaseSpecs, visual: VisualCustomization) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 64;
  paintCanvas.height = 64;
  const pctx = paintCanvas.getContext('2d')!;
  pctx.fillStyle = visual.primaryColor;
  pctx.fillRect(0, 0, 64, 64);
  const paintTexture = new THREE.CanvasTexture(paintCanvas);
  paintTexture.colorSpace = THREE.SRGBColorSpace;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visual.primaryColor),
    roughness: 0.42,
    metalness: 0.14,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
    flatShading: true,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1119,
    roughness: 0.14,
    metalness: 0.35,
    clearcoat: 0.8,
    flatShading: true,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.headlightColor),
    emissive: new THREE.Color(visual.headlightColor),
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.1,
  });

  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0xb81c18,
    emissive: 0xd9261f,
    emissiveIntensity: 0.22,
    roughness: 0.3,
  });

  const headlightSpotL = new THREE.SpotLight(0xfff1cf, 0, 68, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotL.position.set(-0.55, 0.62, -car.lengthM * 0.5 - 0.05);
  headlightSpotL.target.position.set(-0.4, -0.8, -car.lengthM * 0.5 - 28);
  const headlightSpotR = new THREE.SpotLight(0xfff1cf, 0, 68, Math.PI * 0.24, 0.85, 1.6);
  headlightSpotR.position.set(0.55, 0.62, -car.lengthM * 0.5 - 0.05);
  headlightSpotR.target.position.set(0.4, -0.8, -car.lengthM * 0.5 - 28);
  bodyGroup.add(headlightSpotL, headlightSpotL.target, headlightSpotR, headlightSpotR.target);

  const neonLight = new THREE.PointLight(visual.neonColor, 0, 6.5, 1.8);
  neonLight.position.set(0, 0.12, 0);
  const neonBarMat = new THREE.MeshBasicMaterial({ color: visual.neonColor });
  bodyGroup.add(neonLight);

  const kitGroups = {
    street_lip: new THREE.Group(),
    gt_wing: new THREE.Group(),
    wide_rally: new THREE.Group(),
  };
  bodyGroup.add(kitGroups.street_lip, kitGroups.gt_wing, kitGroups.wide_rally);

  return {
    root,
    bodyGroup,
    paintCanvas,
    paintTexture,
    paintMat,
    glassMat,
    headlightMat,
    brakeLightsMat,
    headlightSpotL,
    headlightSpotR,
    neonLight,
    neonBarMat,
    kitGroups,
  };
}

function finalizeRig(
  car: CarBaseSpecs,
  visual: VisualCustomization,
  shell: ReturnType<typeof createBaseRigShell>,
  wheelPivots: THREE.Group[],
  wheelSpins: THREE.Group[],
  strutMeshes: THREE.Group[],
  armMeshes: THREE.Group[],
  rimMat: THREE.MeshStandardMaterial,
  envTargets: THREE.Material[],
  extraTextures: THREE.Texture[],
  isVoxel: boolean,
): CarMeshRig {
  const halfTrack = car.trackWidthM * 0.5;
  const rW = car.wheelRadiusM;

  let triangleCount = 0;
  shell.root.traverse((obj) => {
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
    shell.paintMat.color.set(vis.primaryColor);
    if (isVoxel) {
      // Для вокселей держим чистый матово-сатиновый вид, чтобы хорошо читались грани и AO
      shell.paintMat.roughness = vis.paintFinish === 'matte' ? 0.85 : 0.62;
      shell.paintMat.metalness = vis.paintFinish === 'chrome' ? 0.72 : 0.08;
      shell.paintMat.clearcoat = vis.paintFinish === 'matte' ? 0 : 0.14;
    } else {
      if (vis.paintFinish === 'matte') {
        shell.paintMat.roughness = 0.76;
        shell.paintMat.metalness = 0.08;
        shell.paintMat.clearcoat = 0.04;
      } else if (vis.paintFinish === 'metallic') {
        shell.paintMat.roughness = 0.30;
        shell.paintMat.metalness = 0.62;
        shell.paintMat.clearcoat = 0.58;
      } else if (vis.paintFinish === 'pearl') {
        shell.paintMat.roughness = 0.26;
        shell.paintMat.metalness = 0.42;
        shell.paintMat.clearcoat = 0.65;
      } else if (vis.paintFinish === 'chrome') {
        shell.paintMat.roughness = 0.10;
        shell.paintMat.metalness = 0.96;
        shell.paintMat.clearcoat = 0.85;
      } else {
        shell.paintMat.roughness = 0.40;
        shell.paintMat.metalness = 0.14;
        shell.paintMat.clearcoat = 0.38;
        shell.paintMat.clearcoatRoughness = 0.22;
      }
    }

    rimMat.color.set(vis.rimColor);
    shell.headlightMat.color.set(vis.headlightColor);
    shell.headlightMat.emissive.set(vis.headlightColor);
    shell.headlightSpotL.color.set(vis.headlightColor);
    shell.headlightSpotR.color.set(vis.headlightColor);

    shell.kitGroups.street_lip.visible =
      vis.aeroKit === 'street_lip' || vis.aeroKit === 'gt_wing' || vis.aeroKit === 'wide_rally';
    shell.kitGroups.gt_wing.visible = vis.aeroKit === 'gt_wing' || vis.aeroKit === 'wide_rally';
    shell.kitGroups.wide_rally.visible = vis.aeroKit === 'wide_rally';

    shell.bodyGroup.position.y = rideHeight * 0.55;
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
    for (const m of envTargets) {
      if ('envMap' in m) {
        (m as THREE.MeshStandardMaterial).envMap = env;
        m.needsUpdate = true;
      }
    }
  };

  const setVisualDamage = (amount: number) => {
    shell.paintMat.clearcoatRoughness = Math.min(0.85, (isVoxel ? 0.45 : 0.22) + amount * 0.5);
  };

  applyVisual(visual, 0, -0.5, 0);

  const dispose = () => {
    shell.paintTexture.dispose();
    extraTextures.forEach((t) => t.dispose());
    shell.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
  };

  return {
    root: shell.root,
    bodyGroup: shell.bodyGroup,
    wheelPivots,
    wheelSpins,
    strutMeshes,
    armMeshes,
    brakeLightsMat: shell.brakeLightsMat,
    headlightMat: shell.headlightMat,
    headlightSpotL: shell.headlightSpotL,
    headlightSpotR: shell.headlightSpotR,
    neonLight: shell.neonLight,
    neonBarMat: shell.neonBarMat,
    paintMat: shell.paintMat,
    glassMat: shell.glassMat,
    paintCanvas: shell.paintCanvas,
    paintTexture: shell.paintTexture,
    kitGroups: shell.kitGroups,
    triangleCount,
    applyVisual,
    updateSuspensionVisuals,
    setEnvMap,
    setVisualDamage,
    dispose,
  };
}

/* ============================================================================
 * СТИЛЬ 2: LOW-POLY (чистые осознанные грани в духе Art of Rally)
 * Секционный лофт с правильными трапециевидными арками, без ExtrudeGeometry.
 * ============================================================================ */
export function buildHakosukaLowPoly(car: CarBaseSpecs, visual: VisualCustomization): CarMeshRig {
  const shell = createBaseRigShell(car, visual);
  const { bodyGroup, paintMat, glassMat, headlightMat, brakeLightsMat, kitGroups } = shell;

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.78, metalness: 0.12, flatShading: true });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17191e, roughness: 0.88, metalness: 0.05, flatShading: true });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.22, metalness: 0.88, flatShading: true });
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(visual.rimColor), roughness: 0.36, metalness: 0.65, flatShading: true });
  const gtrRedMat = new THREE.MeshStandardMaterial({ color: 0xc92a24, roughness: 0.42, metalness: 0.12, flatShading: true });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xe3841f, emissive: 0x8f4300, emissiveIntensity: 0.25, roughness: 0.35, flatShading: true });
  const revMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.3, flatShading: true });
  const plateTex = makePlateTexture(car.year, false);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.55 });

  // Секции нижнего кузова Hakosuka PGC10 (чистый квад-лофт с сужением и характерным плечом)
  // [z, halfWBottom, halfWMid, halfWTop, yBot, yMid, yTop]
  const sections: [number, number, number, number, number, number, number][] = [
    [-2.17, 0.72, 0.75, 0.72, 0.27, 0.53, 0.76], // 0: кромка носа
    [-2.07, 0.74, 0.78, 0.76, 0.23, 0.56, 0.81], // 1: передняя бровь (лёгкий свес над фарами)
    [-1.70, 0.76, 0.81, 0.77, 0.21, 0.59, 0.82], // 2: начало передней арки
    [-1.56, 0.77, 0.82, 0.78, 0.48, 0.63, 0.83], // 3: передний скос арки
    [-1.32, 0.77, 0.82, 0.78, 0.67, 0.73, 0.83], // 4: пик передней арки
    [-1.08, 0.77, 0.82, 0.78, 0.48, 0.63, 0.84], // 5: задний скос передней арки
    [-0.94, 0.76, 0.81, 0.77, 0.20, 0.59, 0.84], // 6: конец передней арки
    [-0.58, 0.76, 0.81, 0.77, 0.20, 0.59, 0.84], // 7: основание лобового стекла
    [ 0.22, 0.76, 0.81, 0.77, 0.20, 0.59, 0.845], // 8: средняя стойка B
    [ 0.94, 0.76, 0.81, 0.77, 0.20, 0.59, 0.855], // 9: начало задней арки (surfline!)
    [ 1.09, 0.77, 0.83, 0.78, 0.48, 0.64, 0.855], // 10: передний скос задней арки
    [ 1.32, 0.77, 0.83, 0.78, 0.66, 0.73, 0.855], // 11: пик задней арки
    [ 1.56, 0.77, 0.82, 0.77, 0.48, 0.64, 0.845], // 12: задний скос задней арки
    [ 1.70, 0.75, 0.80, 0.76, 0.24, 0.58, 0.835], // 13: конец задней арки
    [ 2.12, 0.72, 0.77, 0.73, 0.28, 0.56, 0.815], // 14: кромка багажника
    [ 2.18, 0.70, 0.74, 0.71, 0.30, 0.55, 0.79], // 15: плоская задняя панель
  ];

  const pos: number[] = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i];
    const b = sections[i + 1];
    // Верхняя плоскость (капот / пояс / багажник)
    pushOrientedQuad(
      pos,
      [-a[3], a[6], a[0]],
      [a[3], a[6], a[0]],
      [b[3], b[6], b[0]],
      [-b[3], b[6], b[0]],
      [0, 1, 0],
    );
    // Нижняя плоскость (днище)
    pushOrientedQuad(
      pos,
      [-a[1], a[4], a[0]],
      [a[1], a[4], a[0]],
      [b[1], b[4], b[0]],
      [-b[1], b[4], b[0]],
      [0, -1, 0],
    );
    // Обе боковины (плечо + дверь/порог)
    for (const s of [-1, 1]) {
      pushOrientedQuad(
        pos,
        [s * a[3], a[6], a[0]],
        [s * a[2], a[5], a[0]],
        [s * b[2], b[5], b[0]],
        [s * b[3], b[6], b[0]],
        [s, 0.25, 0],
      );
      pushOrientedQuad(
        pos,
        [s * a[2], a[5], a[0]],
        [s * a[1], a[4], a[0]],
        [s * b[1], b[4], b[0]],
        [s * b[2], b[5], b[0]],
        [s, -0.15, 0],
      );
    }
  }
  // Замыкаем нос и корму
  {
    const f = sections[0];
    pushOrientedQuad(pos, [-f[3], f[6], f[0]], [f[3], f[6], f[0]], [f[2], f[5], f[0]], [-f[2], f[5], f[0]], [0, 0, -1]);
    pushOrientedQuad(pos, [-f[2], f[5], f[0]], [f[2], f[5], f[0]], [f[1], f[4], f[0]], [-f[1], f[4], f[0]], [0, 0, -1]);
    const r = sections[sections.length - 1];
    pushOrientedQuad(pos, [-r[3], r[6], r[0]], [r[3], r[6], r[0]], [r[2], r[5], r[0]], [-r[2], r[5], r[0]], [0, 0, 1]);
    pushOrientedQuad(pos, [-r[2], r[5], r[0]], [r[2], r[5], r[0]], [r[1], r[4], r[0]], [-r[1], r[4], r[0]], [0, 0, 1]);
  }

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bodyGeo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // Рельефный центр капота (лёгкая гранёная выштамповка Hakosuka)
  const bulgeGeo = new THREE.BoxGeometry(0.92, 0.036, 1.32);
  const bulge = new THREE.Mesh(bulgeGeo, paintMat);
  bulge.position.set(0, 0.84, -1.28);
  bulge.rotation.x = 0.015;
  bodyGroup.add(bulge);

  // Тёмные внутренние ниши колёсных арок (чтобы не просвечивало насквозь!)
  [-1.32, 1.32].forEach((az) => {
    const well = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 0.72), darkMat);
    well.position.set(0, 0.44, az);
    bodyGroup.add(well);
  });

  // Скульптурные расширенные арки (5-сегментные гранёные обводы)
  [-1.32, 1.32].forEach((az) => {
    [-1, 1].forEach((s) => {
      const archRing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.56), paintMat);
      archRing.position.set(s * 0.815, 0.685, az);
      const archF = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.055), paintMat);
      archF.position.set(s * 0.812, 0.57, az - 0.30);
      archF.rotation.x = 0.48;
      const archR = archF.clone();
      archR.position.z = az + 0.30;
      archR.rotation.x = -0.48;
      bodyGroup.add(archRing, archF, archR);
    });
  });

  // Чёткая плечевая полоса «surfline» и чёрный кант порогов
  [-1, 1].forEach((s) => {
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.085, 1.88), darkMat);
    rocker.position.set(s * 0.77, 0.24, 0.0);
    const chromeBelt = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.020, 4.18), chromeMat);
    chromeBelt.position.set(s * 0.808, 0.73, 0.0);
    bodyGroup.add(rocker, chromeBelt);
  });

  // === КАБИНА LOW-POLY: трапециевидная крыша, чистые стойки и утопленные стёкла ===
  const cabPos: number[] = [];
  const cbF = -0.56;
  const ctF = -0.10;
  const ctR = 0.94;
  const cbR = 1.35;
  const yBase = 0.835;
  const yRoof = 1.345;
  const yCrown = 1.375;
  const wb = 0.74;
  const wt = 0.63;

  // Крыша с лёгким гранёным куполом
  pushOrientedQuad(cabPos, [-wt, yRoof, ctF], [wt, yRoof, ctF], [wt * 0.85, yCrown, ctF + 0.08], [-wt * 0.85, yCrown, ctF + 0.08], [0, 1, -0.3]);
  pushOrientedQuad(cabPos, [-wt * 0.85, yCrown, ctF + 0.08], [wt * 0.85, yCrown, ctF + 0.08], [wt * 0.85, yCrown, ctR - 0.08], [-wt * 0.85, yCrown, ctR - 0.08], [0, 1, 0]);
  pushOrientedQuad(cabPos, [-wt * 0.85, yCrown, ctR - 0.08], [wt * 0.85, yCrown, ctR - 0.08], [wt, yRoof, ctR], [-wt, yRoof, ctR], [0, 1, 0.3]);
  // Скруглённые боковые кромки крыши
  for (const s of [-1, 1]) {
    pushOrientedQuad(cabPos, [s * wt, yRoof, ctF], [s * wt, yRoof, ctR], [s * wt * 0.85, yCrown, ctR - 0.08], [s * wt * 0.85, yCrown, ctF + 0.08], [s, 0.6, 0]);
  }
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(cabPos, 3));
  roofGeo.computeVertexNormals();
  const roofMesh = new THREE.Mesh(roofGeo, paintMat);
  roofMesh.castShadow = true;
  bodyGroup.add(roofMesh);

  // Тёмное внутреннее ядро остекления (строго внутри стоек)
  const corePos: number[] = [];
  const iw = 0.025;
  pushOrientedQuad(corePos, [-(wb - iw), yBase, cbF + 0.03], [wb - iw, yBase, cbF + 0.03], [wt - iw, yRoof - 0.015, ctF + 0.02], [-(wt - iw), yRoof - 0.015, ctF + 0.02], [0, 0.4, -1]);
  pushOrientedQuad(corePos, [-(wb - iw), yBase, cbR - 0.03], [wb - iw, yBase, cbR - 0.03], [wt - iw, yRoof - 0.015, ctR - 0.02], [-(wt - iw), yRoof - 0.015, ctR - 0.02], [0, 0.4, 1]);
  for (const s of [-1, 1]) {
    pushOrientedQuad(corePos, [s * (wb - iw), yBase, cbF + 0.03], [s * (wb - iw), yBase, cbR - 0.03], [s * (wt - iw), yRoof - 0.015, ctR - 0.02], [s * (wt - iw), yRoof - 0.015, ctF + 0.02], [s, 0.25, 0]);
  }
  const coreGeo = new THREE.BufferGeometry();
  coreGeo.setAttribute('position', new THREE.Float32BufferAttribute(corePos, 3));
  coreGeo.computeVertexNormals();
  bodyGroup.add(new THREE.Mesh(coreGeo, glassMat));

  // Стойки A, B, C (чистые плоские перемычки из paintMat, точно соединяющие пояс и крышу)
  const addPillar = (s: number, zB: number, zT: number, thickness: number, mat: THREE.Material) => {
    const p1 = new THREE.Vector3(s * (wb - 0.012), yBase, zB);
    const p2 = new THREE.Vector3(s * (wt - 0.010), yRoof, zT);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.052, len, thickness), mat);
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true;
    bodyGroup.add(m);
  };
  for (const s of [-1, 1]) {
    addPillar(s, cbF, ctF + 0.02, 0.075, paintMat); // A
    addPillar(s, 0.26, 0.28, 0.048, paintMat); // B
    addPillar(s, cbR - 0.06, ctR - 0.04, 0.22, paintMat); // C (широкая характерная стойка Hakosuka)
    addPillar(s, -0.34, -0.02, 0.016, chromeMat); // перемычка форточки

    // Хром-водосток над боковыми стёклами и нижний уплотнитель
    const drip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, ctR - ctF + 0.02), chromeMat);
    drip.position.set(s * (wt + 0.004), yRoof, (ctF + ctR) * 0.5);
    const sillTrim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, cbR - cbF - 0.04), chromeMat);
    sillTrim.position.set(s * (wb + 0.004), yBase + 0.01, (cbF + cbR) * 0.5);
    bodyGroup.add(drip, sillTrim);

    // Фирменная вертикальная решётка вентиляции на стойке C
    const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.062), chromeMat);
    ventFrame.position.set(s * (wb - 0.052), yBase + 0.26, cbR - 0.16);
    ventFrame.rotation.z = s * 0.21;
    ventFrame.rotation.x = -0.56;
    const ventCore = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.040), darkMat);
    ventCore.position.copy(ventFrame.position);
    ventCore.rotation.copy(ventFrame.rotation);
    bodyGroup.add(ventFrame, ventCore);
  }

  // === ПЕРЕДНЯЯ МАСКА HAKOSUKA (4 круглые фары, чёрная сетка, шильдик GT-R) ===
  const zFront = -2.17;
  const gY = 0.54;
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.23, 0.06), darkMat);
  grilleBg.position.set(0, gY, zFront - 0.008);
  const gTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.020, 0.05), chromeMat);
  gTop.position.set(0, gY + 0.115, zFront - 0.026);
  const gBot = gTop.clone();
  gBot.position.y = gY - 0.115;
  const gMidL = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.22, 0.05), chromeMat);
  gMidL.position.set(-0.26, gY, zFront - 0.028);
  const gMidR = gMidL.clone();
  gMidR.position.x = 0.26;
  const gtrBadge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.046, 0.026), gtrRedMat);
  gtrBadge.position.set(0.11, gY, zFront - 0.036);
  bodyGroup.add(grilleBg, gTop, gBot, gMidL, gMidR, gtrBadge);

  [-0.58, -0.39, 0.39, 0.58].forEach((lx) => {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.042, 10), chromeMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(lx, gY, zFront - 0.026);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.048, 10), headlightMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(lx, gY, zFront - 0.030);
    bodyGroup.add(bezel, lens);
  });

  // Чёрная передняя губа (стоковая классическая Hakosuka)
  const chinLip = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.075, 0.11), darkMat);
  chinLip.position.set(0, 0.225, zFront + 0.01);
  bodyGroup.add(chinLip);

  // Хромированные бамперы с чёрными клыками
  const addBumper = (isFront: boolean) => {
    const dir = isFront ? -1 : 1;
    const zB = isFront ? -2.23 : 2.23;
    const yB = isFront ? 0.35 : 0.37;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.072, 0.068), chromeMat);
    bar.position.set(0, yB, zB);
    bar.castShadow = true;
    bodyGroup.add(bar);
    [-1, 1].forEach((s) => {
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.072, 0.22), chromeMat);
      wrap.position.set(s * 0.74, yB, zB - dir * 0.09);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.11, 0.055), darkMat);
      guard.position.set(s * 0.30, yB + 0.01, zB + dir * 0.032);
      bodyGroup.add(wrap, guard);
    });
  };
  addBumper(true);
  addBumper(false);

  // Поворотники под передним бампером и японские номера
  [-0.48, 0.48].forEach((tx) => {
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.03), amberMat);
    sig.position.set(tx, 0.28, -2.185);
    bodyGroup.add(sig);
  });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.018), plateMat);
  frontPlate.position.set(0, 0.24, -2.25);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.15, 0.018), plateMat);
  rearPlate.position.set(0, 0.54, 2.195);
  bodyGroup.add(frontPlate, rearPlate);

  // === КОРМА HAKOSUKA (тёмная панель, прямоугольные 3-секционные фонари, утиный хвост, выхлоп) ===
  const zRear = 2.18;
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.22, 0.04), darkMat);
  tailPanel.position.set(0, 0.56, zRear - 0.005);
  bodyGroup.add(tailPanel);

  [-0.46, 0.46].forEach((tx) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.045), chromeMat);
    frame.position.set(tx, 0.56, zRear + 0.008);
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.088, 0.048), brakeLightsMat);
    red.position.set(tx - Math.sign(tx) * 0.01, 0.56, zRear + 0.012);
    const amb = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.084, 0.048), amberMat);
    amb.position.set(tx + Math.sign(tx) * 0.13, 0.56, zRear + 0.012);
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.084, 0.048), revMat);
    rev.position.set(tx - Math.sign(tx) * 0.135, 0.56, zRear + 0.012);
    bodyGroup.add(frame, red, amb, rev);
  });

  // Двойной хромированный выхлоп слева сзади
  [-0.36, -0.44].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.20, 8), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.25, 2.20);
    bodyGroup.add(pipe);
  });

  // Лёгкий стоковый «утиный хвост» багажника
  const miniDuck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.068, 0.095), paintMat);
  miniDuck.position.set(0, 0.84, 2.09);
  miniDuck.rotation.x = -0.32;
  bodyGroup.add(miniDuck);

  // Зеркала на передних крыльях, ручки дверей и лючок бензобака
  [-1, 1].forEach((s) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.09, 6), chromeMat);
    stalk.position.set(s * 0.72, 0.865, -1.66);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.08, 8), chromeMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(s * 0.72, 0.915, -1.66);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.12), chromeMat);
    handle.position.set(s * 0.818, 0.76, 0.12);
    const handleRear = handle.clone();
    handleRear.position.z = 0.78;
    bodyGroup.add(stalk, pod, handle, handleRear);
  });
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 8), chromeMat);
  fuelCap.rotation.z = Math.PI / 2;
  fuelCap.position.set(0.79, 0.70, 1.72);
  bodyGroup.add(fuelCap);

  // Опциональные тюнинг-обвесы (для совместимости с гаражом)
  const lipKit = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.075, 0.18), darkMat);
  lipKit.position.set(0, 0.21, -2.21);
  kitGroups.street_lip.add(lipKit);
  const bigDuck = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.11, 0.12), paintMat);
  bigDuck.position.set(0, 0.88, 2.13);
  bigDuck.rotation.x = -0.38;
  kitGroups.gt_wing.add(bigDuck);
  [-1.32, 1.32].forEach((az) =>
    [-1, 1].forEach((s) => {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.62), darkMat);
      fl.position.set(s * 0.84, 0.69, az);
      kitGroups.wide_rally.add(fl);
    }),
  );

  // === КОЛЁСА LOW-POLY (12-гранные шины + Watanabe 8-спиц) ===
  const rW = car.wheelRadiusM;
  const wW = car.wheelWidthM;
  const halfTrack = car.trackWidthM * 0.5;
  const halfWB = car.wheelbaseM * 0.5;

  const wheelPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfWB],
    [halfTrack, -halfWB],
    [-halfTrack, halfWB],
    [halfTrack, halfWB],
  ];

  wheelCoords.forEach(([wx, wz], idx) => {
    const isLeft = idx % 2 === 0;
    const pivot = new THREE.Group();
    pivot.position.set(wx, rW, wz);
    const spin = new THREE.Group();
    pivot.add(spin);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(rW, rW, wW, 12), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rimDish = new THREE.Mesh(new THREE.CylinderGeometry(rW * 0.64, rW * 0.64, wW + 0.015, 12), chromeMat);
    rimDish.rotation.z = Math.PI / 2;
    const rimInner = new THREE.Mesh(new THREE.CylinderGeometry(rW * 0.56, rW * 0.56, wW + 0.018, 12), darkMat);
    rimInner.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rW * 0.16, rW * 0.16, wW + 0.036, 8), chromeMat);
    hub.rotation.z = Math.PI / 2;
    spin.add(tire, rimDish, rimInner, hub);

    const sideSign = isLeft ? -1 : 1;
    for (let k = 0; k < 4; k++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.025, rW * 1.06, 0.042), rimMat);
      sp.position.x = sideSign * (wW * 0.44);
      sp.rotation.x = (k / 4) * Math.PI;
      spin.add(sp);
    }

    shell.root.add(pivot);
    wheelPivots.push(pivot);
    wheelSpins.push(spin);
  });

  return finalizeRig(
    car,
    visual,
    shell,
    wheelPivots,
    wheelSpins,
    [],
    [],
    rimMat,
    [paintMat, glassMat, chromeMat, rimMat],
    [plateTex],
    false,
  );
}

/* ============================================================================
 * СТИЛЬ 3: VOXEL (MagicaVoxel-сетка 20×17×54 с baked per-vertex AO)
 * ============================================================================ */
type VoxelKind =
  | 0 // пусто
  | 1 // paint (кузов)
  | 2 // dark (чёрный матовый: решётка, пороги, губа, ниши, резина)
  | 3 // chrome (бамперы, молдинги, рамки окон, зеркала, выхлоп)
  | 4 // glass (тонировка)
  | 5 // headlight
  | 6 // taillight
  | 7 // amber (поворотник)
  | 8 // reverse (белый)
  | 9 // gtr_red (эмблема GT-R)
  | 10; // plate

export function buildHakosukaVoxel(car: CarBaseSpecs, visual: VisualCustomization): CarMeshRig {
  const shell = createBaseRigShell(car, visual);
  const { bodyGroup, paintMat, glassMat, headlightMat, brakeLightsMat, kitGroups } = shell;

  const vs = 0.08; // 8 см на воксель — чёткие детали, правильные пропорции Hakosuka
  const NX = 20; // ширина 1.60 м (x: -10..+9)
  const NY = 18; // высота до 1.44 м (y: 0..17, старт от y = 0.00)
  const NZ = 54; // длина 4.32 м (z: 0..53, где 0 = перед -2.16м, 53 = зад +2.16м)

  const grid = new Uint8Array(NX * NY * NZ);
  const idx = (x: number, y: number, z: number) => x + NX * (y + NY * z);
  const inBounds = (x: number, y: number, z: number) =>
    x >= 0 && x < NX && y >= 0 && y < NY && z >= 0 && z < NZ;
  const set = (x: number, y: number, z: number, k: VoxelKind) => {
    if (inBounds(x, y, z)) grid[idx(x, y, z)] = k;
  };
  const get = (x: number, y: number, z: number): VoxelKind =>
    inBounds(x, y, z) ? (grid[idx(x, y, z)] as VoxelKind) : 0;
  const fillBox = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    k: VoxelKind,
  ) => {
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) set(x, y, z, k);
      }
    }
  };

  // === СКУЛЬПТУРА VOXEL HAKOSUKA (z=0 перед, z=53 зад) ===
  // 1. Нижний кузов: чёткий прямоугольный корпус 1969 PGC10 (y=3..9 → 0.24..0.80 м)
  fillBox(1, 18, 3, 9, 1, 52, 1);
  // 2. Плавное сужение носа/кормы по крайним кромкам (убираем острые кирпичные углы)
  fillBox(1, 18, 4, 8, 0, 0, 1); // нос чуть короче сверху/снизу
  fillBox(0, 0, 4, 8, 2, 51, 1); // левая боковина +surfline
  fillBox(19, 19, 4, 8, 2, 51, 1); // правая боковина
  // 3. Лёгкий подъём плечевой линии и капотный гребень
  fillBox(3, 16, 10, 10, 4, 19, 1); // выпуклая центральная секция капота
  fillBox(1, 18, 9, 9, 2, 51, 1);
  fillBox(2, 17, 10, 10, 41, 51, 1); // крышка багажника чуть выше
  // Маленький стоковый «утиный хвост»
  fillBox(1, 18, 10, 10, 51, 52, 1);
  fillBox(2, 17, 11, 11, 51, 52, 1);

  // 4. Чёрная губа спереди и чёрные пороги
  fillBox(2, 17, 2, 2, 0, 2, 2);
  fillBox(1, 1, 3, 3, 16, 38, 2);
  fillBox(18, 18, 3, 3, 16, 38, 2);
  // 5. Хромированный боковой молдинг вдоль всего кузова (по плечу)
  fillBox(0, 0, 8, 8, 2, 51, 3);
  fillBox(19, 19, 8, 8, 2, 51, 3);

  // 6. Вырезаем колёсные арки (точно вокруг центров осей z=10.5 и z=43.5) и затемняем нишу
  const carveArch = (zCenter: number) => {
    for (let z = Math.floor(zCenter - 4); z <= Math.ceil(zCenter + 4); z++) {
      for (let y = 2; y <= 7; y++) {
        if (Math.abs(z + 0.5 - (zCenter + 0.5)) + Math.max(0, y - 5) <= 4.6) {
          // Внешние 3 слоя по X вырезаем под колесо
          for (let x = 0; x <= 2; x++) set(x, y, z, 0);
          for (let x = 17; x <= 19; x++) set(x, y, z, 0);
          // Глубокий внутренний слой делаем тёмным (подкрылок)
          set(3, y, z, 2);
          set(16, y, z, 2);
        }
      }
    }
  };
  carveArch(10);
  carveArch(43);

  // 7. Кабина (наклонное лобовое стекло, крыша, широкая стойка C, заднее стекло)
  // Основание кабины: z = 20..42, y = 10..15, верхняя кромка крыши: z = 25..38, y = 16
  fillBox(2, 17, 10, 15, 25, 38, 4); // основная коробка остекления
  // Наклонное лобовое стекло (лесенка z=20..24)
  for (let s = 0; s < 5; s++) {
    const z = 20 + s;
    const y = 10 + s;
    fillBox(2, 17, 10, y, z, z, 4);
  }
  // Наклонное заднее стекло (лесенка z=39..42)
  for (let s = 0; s < 4; s++) {
    const z = 39 + s;
    const y = 15 - s;
    fillBox(2, 17, 10, y, z, z, 4);
  }
  // Крыша (окрашена в цвет кузова, лёгкий скос по бокам)
  fillBox(2, 17, 16, 16, 25, 38, 1);
  fillBox(3, 16, 17, 17, 26, 37, 1);
  // Стойки A (хром/кузов)
  for (let s = 0; s < 5; s++) {
    set(2, 10 + s, 20 + s, 1);
    set(17, 10 + s, 20 + s, 1);
  }
  // Стойки B (тонкие между дверями)
  fillBox(2, 2, 10, 15, 30, 30, 1);
  fillBox(17, 17, 10, 15, 30, 30, 1);
  // Широкие стойки C + вентиляционная решётка GT-R
  for (let s = 0; s < 4; s++) {
    fillBox(2, 2, 10, 15 - s, 39 + s, 39 + s, 1);
    fillBox(17, 17, 10, 15 - s, 39 + s, 39 + s, 1);
  }
  fillBox(2, 2, 10, 15, 37, 38, 1);
  fillBox(17, 17, 10, 15, 37, 38, 1);
  // Тёмная вентиляция на стойке C
  set(2, 12, 38, 2);
  set(2, 13, 38, 2);
  set(17, 12, 38, 2);
  set(17, 13, 38, 2);
  // Хромированные нижние и верхние рамки окон
  fillBox(2, 2, 10, 10, 21, 38, 3);
  fillBox(17, 17, 10, 10, 21, 38, 3);

  // 8. Передняя маска Hakosuka (z = 0..1)
  fillBox(1, 18, 5, 8, 0, 0, 2); // тёмная углублённая решётка на всю ширину
  fillBox(1, 18, 8, 8, 0, 0, 3); // верхняя хром-кромка решётки
  fillBox(1, 18, 5, 5, 0, 0, 3); // нижняя хром-кромка решётки
  fillBox(7, 7, 5, 8, 0, 0, 3); // перемычки решётки
  fillBox(12, 12, 5, 8, 0, 0, 3);
  // Красный шильдик GT-R
  set(10, 7, 0, 9);
  set(11, 7, 0, 9);
  // 4 фары (2×2 блока слева и справа)
  fillBox(2, 3, 6, 7, 0, 0, 5);
  fillBox(5, 6, 6, 7, 0, 0, 5);
  fillBox(13, 14, 6, 7, 0, 0, 5);
  fillBox(16, 17, 6, 7, 0, 0, 5);
  // Передний хром-бампер + чёрные клыки + поворотники
  fillBox(0, 19, 3, 3, 0, 0, 3);
  set(6, 3, 0, 2);
  set(13, 3, 0, 2);
  set(3, 2, 0, 7);
  set(16, 2, 0, 7);
  // Номерной знак спереди
  fillBox(8, 11, 2, 3, 0, 0, 10);

  // 9. Корма Hakosuka (z = 52..53)
  fillBox(1, 18, 6, 8, 53, 53, 2); // тёмная задняя панель
  // Широкие прямоугольные фонари (красный + янтарный поворотник + белый задний ход)
  fillBox(2, 5, 7, 7, 53, 53, 6);
  set(2, 7, 53, 7);
  set(5, 7, 53, 8);
  fillBox(14, 17, 7, 7, 53, 53, 6);
  set(17, 7, 53, 7);
  set(14, 7, 53, 8);
  // Задний номер и бампер
  fillBox(8, 11, 6, 7, 53, 53, 10);
  fillBox(0, 19, 4, 4, 53, 53, 3);
  set(6, 4, 53, 2);
  set(13, 4, 53, 2);
  // Двойной выхлоп слева
  set(4, 2, 53, 3);
  set(5, 2, 53, 3);

  // 10. Фирменные зеркала на крыльях + дверные ручки
  set(1, 10, 8, 3);
  set(1, 11, 8, 3);
  set(18, 10, 8, 3);
  set(18, 11, 8, 3);
  set(0, 9, 29, 3);
  set(0, 9, 36, 3);
  set(19, 9, 29, 3);
  set(19, 9, 36, 3);

  // === СБОРКА МЕШЕЙ С ВЫКИДЫВАНИЕМ СКРЫТЫХ ГРАНЕЙ И BAKED AO ===
  const buckets = new Map<VoxelKind, { pos: number[]; norm: number[]; col: number[] }>();
  const getBucket = (k: VoxelKind) => {
    let b = buckets.get(k);
    if (!b) {
      b = { pos: [], norm: [], col: [] };
      buckets.set(k, b);
    }
    return b;
  };

  const isOpaque = (x: number, y: number, z: number) => get(x, y, z) !== 0;

  // 6 направлений [dx, dy, dz], оси U/V для углов AO, 4 локальных угла в порядке CCW (снаружи!)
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

  const aoCurve = [1.0, 0.83, 0.67, 0.54];
  const offX = -NX * 0.5 * vs;
  const offZ = -NZ * 0.5 * vs;

  for (let z = 0; z < NZ; z++) {
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const k = get(x, y, z);
        if (k === 0) continue;
        const b = getBucket(k);

        for (const f of faces) {
          const nx = x + f.n[0];
          const ny = y + f.n[1];
          const nz = z + f.n[2];
          if (isOpaque(nx, ny, nz)) continue;

          // Считаем AO для каждого из 4 углов грани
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

          // Оптимальный выбор диагонали против артефактов интерполяции AO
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

  // Привязываем vertexColors к материалам вокселей
  paintMat.vertexColors = true;
  paintMat.flatShading = true;
  glassMat.vertexColors = true;
  headlightMat.vertexColors = true;
  brakeLightsMat.vertexColors = true;

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.85, vertexColors: true });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.28, metalness: 0.78, vertexColors: true });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xe3841f, emissive: 0x8f4300, emissiveIntensity: 0.28, vertexColors: true });
  const revMat = new THREE.MeshStandardMaterial({ color: 0xebedf0, vertexColors: true });
  const gtrRedMat = new THREE.MeshStandardMaterial({ color: 0xc92a24, roughness: 0.48, vertexColors: true });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xefe9d9, roughness: 0.65, vertexColors: true });
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(visual.rimColor), roughness: 0.45, metalness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.9 });
  const wheelDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.85 });
  const wheelChromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.28, metalness: 0.78 });
  const kitPaintMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(visual.primaryColor), roughness: 0.62, metalness: 0.08, flatShading: true });

  const matMap: Record<Exclude<VoxelKind, 0>, THREE.Material> = {
    1: paintMat,
    2: darkMat,
    3: chromeMat,
    4: glassMat,
    5: headlightMat,
    6: brakeLightsMat,
    7: amberMat,
    8: revMat,
    9: gtrRedMat,
    10: plateMat,
  };

  buckets.forEach((b, k) => {
    if (k === 0 || b.pos.length === 0) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    const m = new THREE.Mesh(g, matMap[k]);
    m.castShadow = true;
    m.receiveShadow = true;
    bodyGroup.add(m);
  });

  // Чёткий пиксельный номер спереди/сзади поверх воксельной плашки
  const plateTex = makePlateTexture(car.year, true);
  const plateDecalMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.6 });
  const frontDecal = new THREE.Mesh(new THREE.PlaneGeometry(vs * 4, vs * 2), plateDecalMat);
  frontDecal.rotation.y = Math.PI;
  frontDecal.position.set(0, vs * 3, offZ - 0.004);
  const rearDecal = new THREE.Mesh(new THREE.PlaneGeometry(vs * 4, vs * 2), plateDecalMat);
  rearDecal.position.set(0, vs * 7, -offZ + 0.004);
  bodyGroup.add(frontDecal, rearDecal);

  // Воксельные обвесы для совместимости с гаражом (без vertexColors)
  const vLip = new THREE.Mesh(new THREE.BoxGeometry(vs * 18, vs, vs * 2), wheelDarkMat);
  vLip.position.set(0, vs * 2.1, offZ - vs * 0.5);
  kitGroups.street_lip.add(vLip);
  const vDuck = new THREE.Mesh(new THREE.BoxGeometry(vs * 18, vs * 1.4, vs * 1.6), kitPaintMat);
  vDuck.position.set(0, vs * 11.4, -offZ - vs * 1.2);
  kitGroups.gt_wing.add(vDuck);
  [10.5, 43.5].forEach((zc) =>
    [-1, 1].forEach((s) => {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(vs * 1.2, vs, vs * 7), wheelDarkMat);
      fl.position.set(s * (NX * 0.5 * vs + vs * 0.3), vs * 7.8, offZ + zc * vs);
      kitGroups.wide_rally.add(fl);
    }),
  );

  // === ВОКСЕЛЬНЫЕ КОЛЁСА (вращающиеся, симметричные пиксельные 8×8, совпадают с радиусом 0.305 м) ===
  const rW = car.wheelRadiusM;
  const halfTrack = car.trackWidthM * 0.5;
  const halfWB = car.wheelbaseM * 0.5;
  const wvs = 0.076; // размер кубика колеса

  const wheelPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfWB],
    [halfTrack, -halfWB],
    [-halfTrack, halfWB],
    [halfTrack, halfWB],
  ];

  // Пресет симметричного пиксельного колеса 8×8
  const wheelPattern: string[] = [
    '..TTTT..',
    '.TRRRRT.',
    'TRSDDSRT',
    'TRDSSDRT',
    'TRDSSDRT',
    'TRSDDSRT',
    '.TRRRRT.',
    '..TTTT..',
  ];
  const wCenter = (wheelPattern.length - 1) * 0.5;

  wheelCoords.forEach(([wx, wz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, rW, wz);
    const spin = new THREE.Group();
    pivot.add(spin);

    const cubeGeo = new THREE.BoxGeometry(wvs * 2.5, wvs, wvs);
    const rimGeo = new THREE.BoxGeometry(wvs * 2.65, wvs, wvs);
    const hubGeo = new THREE.BoxGeometry(wvs * 2.8, wvs, wvs);

    for (let row = 0; row < wheelPattern.length; row++) {
      for (let col = 0; col < wheelPattern[row].length; col++) {
        const ch = wheelPattern[row][col];
        if (ch === '.') continue;
        const wy = (wCenter - row) * wvs;
        const wzLocal = (col - wCenter) * wvs;
        if (ch === 'T') {
          const m = new THREE.Mesh(cubeGeo, tireMat);
          m.position.set(0, wy, wzLocal);
          m.castShadow = true;
          spin.add(m);
        } else if (ch === 'R') {
          const m = new THREE.Mesh(rimGeo, rimMat);
          m.position.set(0, wy, wzLocal);
          spin.add(m);
        } else if (ch === 'D') {
          const m = new THREE.Mesh(rimGeo, wheelDarkMat);
          m.position.set(0, wy, wzLocal);
          spin.add(m);
        } else {
          const m = new THREE.Mesh(hubGeo, wheelChromeMat);
          m.position.set(0, wy, wzLocal);
          spin.add(m);
        }
      }
    }

    shell.root.add(pivot);
    wheelPivots.push(pivot);
    wheelSpins.push(spin);
  });

  const rig = finalizeRig(
    car,
    visual,
    shell,
    wheelPivots,
    wheelSpins,
    [],
    [],
    rimMat,
    [paintMat, glassMat, chromeMat, wheelChromeMat, rimMat, kitPaintMat],
    [plateTex],
    true,
  );
  const origApplyVisual = rig.applyVisual;
  rig.applyVisual = (vis, rideHeight, frontCamber, rearCamber) => {
    kitPaintMat.color.set(vis.primaryColor);
    origApplyVisual(vis, rideHeight, frontCamber, rearCamber);
  };
  return rig;
}
