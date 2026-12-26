import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { SURFACES } from '../data/surfaces';
import {
  BORDER_WARNING_DIST,
  TEST_SURFACE_LANES,
  WORLD_ACTIVITIES,
  WORLD_HALF_SIZE,
  WORLD_ZONES,
} from '../data/worldLocations';
import { GraphicsSettings } from '../types/game';
import { TextureBundle, createSignTexture } from './proceduralTextures';
import { groundHeightAt } from './terrain';

export interface BuiltWorld {
  root: THREE.Group;
  borderWall: THREE.Group;
  borderMaterials: THREE.MeshBasicMaterial[];
  activityRings: { id: string; mesh: THREE.Mesh; baseScale: number }[];
  staticBodies: CANNON.Body[];
  nightLights: THREE.MeshStandardMaterial[];
  foliageGroups: THREE.InstancedMesh[];
  updateBorder: (px: number, pz: number, elapsed: number) => number;
  applyGraphics: (graphics: GraphicsSettings) => void;
  dispose: () => void;
}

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

export function buildOpenWorld(
  world: CANNON.World,
  textures: TextureBundle,
  graphics: GraphicsSettings,
): BuiltWorld {
  const root = new THREE.Group();
  const staticBodies: CANNON.Body[] = [];
  const nightLights: THREE.MeshStandardMaterial[] = [];
  const foliageGroups: THREE.InstancedMesh[] = [];
  const activityRings: { id: string; mesh: THREE.Mesh; baseScale: number }[] = [];
  const disposables: { dispose: () => void }[] = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Общие материалы для коллизий (умеренная упругость, без отстрела машины)
  const wallPhysMat = new CANNON.Material('wall');
  const tirePhysMat = new CANNON.Material('tire_wall');
  world.addContactMaterial(
    new CANNON.ContactMaterial(wallPhysMat, world.defaultMaterial, {
      friction: 0.25,
      restitution: 0.12,
    }),
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(tirePhysMat, world.defaultMaterial, {
      friction: 0.45,
      restitution: 0.28,
    }),
  );

  const addStaticBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    yaw = 0,
    castShadow = true,
    soft = false,
  ): THREE.Mesh => {
    const geo = track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);

    const body = new CANNON.Body({
      mass: 0,
      material: soft ? tirePhysMat : wallPhysMat,
      shape: new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5)),
    });
    body.position.set(x, y, z);
    body.quaternion.setFromEuler(0, yaw, 0);
    world.addBody(body);
    staticBodies.push(body);
    return mesh;
  };

  // === 1. ОСНОВНОЙ РЕЛЬЕФ ===
  const terrainSize = 1800;
  const terrainSegs = 128;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    if (vy > 28) c.setHex(0x63696e);
    else if (vy > 18) c.setHex(0x4a613f);
    else if (vx >= 380 && vz >= 340) c.setHex(0xc4ac82);
    else if (Math.abs(vx) > WORLD_HALF_SIZE) c.setHex(0x3f5734);
    else c.setHex(0x526e40);

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.surfaces.grass,
      normalMap: textures.surfaceNormals.grass,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  textures.surfaces.grass.repeat.set(95, 95);
  textures.surfaceNormals.grass.repeat.set(95, 95);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Высотная карта для физики cannon-es (низкое трение, без отскока — основную работу делает подвеска)
  const terrainPhysMat = new CANNON.Material('terrain');
  world.addContactMaterial(
    new CANNON.ContactMaterial(terrainPhysMat, world.defaultMaterial, {
      friction: 0.05,
      restitution: 0.02,
    }),
  );
  const hfSize = 96;
  const hfElem = terrainSize / hfSize;
  const matrix: number[][] = [];
  for (let ix = 0; ix <= hfSize; ix++) {
    const row: number[] = [];
    for (let iz = 0; iz <= hfSize; iz++) {
      const wx = -terrainSize / 2 + ix * hfElem;
      const wz = terrainSize / 2 - iz * hfElem;
      row.push(groundHeightAt(wx, wz));
    }
    matrix.push(row);
  }
  const hfBody = new CANNON.Body({
    mass: 0,
    material: terrainPhysMat,
  });
  hfBody.addShape(new CANNON.Heightfield(matrix, { elementSize: hfElem }));
  hfBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  hfBody.position.set(-terrainSize / 2, 0, terrainSize / 2);
  world.addBody(hfBody);
  staticBodies.push(hfBody);

  // === 2. ПОКРЫТИЯ, ДОРОЖНАЯ РАЗМЕТКА И ПОРЕБРИКИ ===
  const addFlatOverlay = (
    x: number,
    z: number,
    w: number,
    d: number,
    surface: keyof typeof textures.surfaces,
    repeatX: number,
    repeatY: number,
    yOff = 0.004,
    offsetFactor = -1,
  ) => {
    const tex = textures.surfaces[surface].clone();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    track(tex);

    const rTex = textures.surfaceRoughness[surface].clone();
    rTex.wrapS = THREE.RepeatWrapping;
    rTex.wrapT = THREE.RepeatWrapping;
    rTex.repeat.set(repeatX, repeatY);
    rTex.needsUpdate = true;
    track(rTex);

    const nTex = textures.surfaceNormals[surface].clone();
    nTex.wrapS = THREE.RepeatWrapping;
    nTex.wrapT = THREE.RepeatWrapping;
    nTex.repeat.set(repeatX, repeatY);
    nTex.needsUpdate = true;
    track(nTex);

    // ОДИН источник нормалей (только normalMap без двойного bumpMap) и roughness: 1.0,
    // чтобы roughnessMap задавал честную шероховатость без умножения в «жидкий хром».
    const nStrength =
      surface === 'cobble'
        ? 1.05
        : surface === 'gravel'
          ? 0.85
          : surface === 'sand'
            ? 0.55
            : surface === 'asphalt_wet'
              ? 0.28
              : surface === 'ice_pad'
                ? 0.14
                : 0.45;

    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughnessMap: rTex,
        normalMap: nTex,
        normalScale: new THREE.Vector2(nStrength, nStrength),
        roughness: 1.0,
        metalness: surface === 'ice_pad' ? 0.08 : surface === 'asphalt_wet' ? 0.02 : 0.0,
        polygonOffset: true,
        polygonOffsetFactor: offsetFactor,
        polygonOffsetUnits: offsetFactor,
      }),
    );
    const geo = track(new THREE.PlaneGeometry(w, d));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yOff, z);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  addFlatOverlay(0, 78, 255, 136, 'asphalt_dry', 22, 12, 0.004, -1);
  addFlatOverlay(-240, -30, 24, 580, 'asphalt_dry', 2.5, 48, 0.005, -1);
  addFlatOverlay(-283, 0, 26, 680, 'asphalt_dry', 2.5, 52, 0.004, -1);
  addFlatOverlay(283, 0, 26, 680, 'asphalt_dry', 2.5, 52, 0.004, -1);
  addFlatOverlay(0, -326, 592, 28, 'asphalt_dry', 44, 2.5, 0.004, -1);
  addFlatOverlay(0, 326, 592, 28, 'asphalt_dry', 44, 2.5, 0.004, -1);
  addFlatOverlay(28, 45, 536, 22, 'asphalt_dry', 40, 2, 0.005, -1);
  addFlatOverlay(290, -165, 190, 190, 'asphalt_dry', 14, 14, 0.004, -1);
  addFlatOverlay(280, -160, 44, 44, 'concrete', 4, 4, 0.007, -2);
  addFlatOverlay(302, 230, 235, 220, 'asphalt_dry', 18, 16, 0.004, -1);
  addFlatOverlay(290, 222, 50, 45, 'cobble', 6, 5, 0.008, -2);
  addFlatOverlay(-140, -128, 90, 145, 'concrete', 8, 12, 0.005, -2);

  // Красно-белые поребрики вдоль главной площадки
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.curbTexture,
      roughness: 0.75,
    }),
  );
  addStaticBox(0, 0.14, 146, 255, 0.28, 1.4, curbMat, 0, false);
  addStaticBox(-127, 0.14, 108, 1.4, 0.28, 76, curbMat, 0, false);
  addStaticBox(127, 0.14, 108, 1.4, 0.28, 76, curbMat, 0, false);

  // Круг Skidpad + красно-белое кольцо по краю
  const skidOuterGeo = track(new THREE.RingGeometry(56, 72, 64));
  skidOuterGeo.rotateX(-Math.PI / 2);
  const skidOuter = new THREE.Mesh(
    skidOuterGeo,
    track(
      new THREE.MeshStandardMaterial({
        map: textures.surfaces.asphalt_wet,
        normalMap: textures.surfaceNormals.asphalt_wet,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: textures.surfaceRoughness.asphalt_wet,
        roughness: 1.0,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),
  );
  skidOuter.position.set(0, 0.007, -330);
  skidOuter.receiveShadow = true;
  root.add(skidOuter);

  const skidInnerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.surfaces.asphalt_dry,
      normalMap: textures.surfaceNormals.asphalt_dry,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.surfaceRoughness.asphalt_dry,
      roughness: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const skidInnerGeo = track(new THREE.CircleGeometry(56, 64));
  skidInnerGeo.rotateX(-Math.PI / 2);
  const skidInner = new THREE.Mesh(skidInnerGeo, skidInnerMat);
  skidInner.position.set(0, 0.009, -330);
  skidInner.receiveShadow = true;
  root.add(skidInner);

  const whiteLineMat = track(new THREE.MeshBasicMaterial({ color: 0xf4efe4 }));
  const metalPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x454b52, roughness: 0.55, metalness: 0.72 }));

  // Пунктирная разметка на прямой и шоссе
  const dashGeo = track(new THREE.PlaneGeometry(0.32, 6.5));
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = new THREE.InstancedMesh(dashGeo, whiteLineMat, 60);
  const dummy = new THREE.Object3D();
  let di = 0;
  for (let z = -300; z <= 240 && di < 60; z += 14) {
    dummy.position.set(-240, 0.011, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(di++, dummy.matrix);
  }
  dashInst.count = di;
  dashInst.computeBoundingSphere();
  root.add(dashInst);

  // 9 параллельных тестовых полос + таблички
  for (const lane of TEST_SURFACE_LANES) {
    const len = lane.zEnd - lane.zStart;
    const zMid = (lane.zStart + lane.zEnd) * 0.5;
    addFlatOverlay(lane.x, zMid, lane.width, len, lane.surface, 2, 32, 0.008, -2);

    const lineGeo = track(new THREE.PlaneGeometry(0.28, len));
    lineGeo.rotateX(-Math.PI / 2);
    const lLeft = new THREE.Mesh(
      lineGeo,
      track(
        new THREE.MeshBasicMaterial({
          color: 0xf4efe4,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      ),
    );
    lLeft.position.set(lane.x - lane.width * 0.5 - 0.14, 0.011, zMid);
    root.add(lLeft);

    const signTex = track(
      createSignTexture(
        SURFACES[lane.surface].name,
        `μ: ${SURFACES[lane.surface].muLat.toFixed(2)}`,
        '#1b222a',
        '#e6b24c',
      ),
    );
    const signGeo = track(new THREE.PlaneGeometry(10.5, 3.8));
    signGeo.rotateX(-Math.PI / 2);
    const signMesh = new THREE.Mesh(
      signGeo,
      track(
        new THREE.MeshBasicMaterial({
          map: signTex,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        }),
      ),
    );
    signMesh.position.set(lane.x, 0.014, 122);
    root.add(signMesh);

    const board = new THREE.Mesh(
      track(new THREE.BoxGeometry(6.2, 2.1, 0.22)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })),
    );
    board.position.set(lane.x, 4.1, 108);
    board.castShadow = true;
    root.add(board);

    const pL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 3.9, 6)), metalPoleMat);
    pL.position.set(lane.x - 2.6, 1.95, 108);
    const pR = pL.clone();
    pR.position.x = lane.x + 2.6;
    root.add(pL, pR);
  }

  // Щиты дистанции на прямой разгона
  for (let i = 0; i <= 5; i++) {
    const gz = 220 - i * 100;
    const stripeGeo = track(new THREE.PlaneGeometry(24, 1.2));
    stripeGeo.rotateX(-Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, whiteLineMat);
    stripe.position.set(-240, 0.012, gz);
    root.add(stripe);

    const dTex = track(createSignTexture(i === 0 ? 'СТАРТ' : `${i * 100} М`, 'РАЗГОН', '#1b222a', '#ef6345'));
    addStaticBox(-223, 3.0, gz, 5.5, 2.4, 0.25, track(new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.5 })), 0);
    const dPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.15, 2.6, 6)), metalPoleMat);
    dPole.position.set(-223, 1.3, gz);
    root.add(dPole);
  }

  // Асфальтовое кольцо серпантина
  const tougeSegs = 48;
  for (let i = 0; i < tougeSegs; i++) {
    const am = ((i + 0.5) / tougeSegs) * Math.PI * 2;
    const r = 117;
    const tx = -360 + Math.cos(am) * r;
    const tz = -310 + Math.sin(am) * r;
    const ty = groundHeightAt(tx, tz) + 0.025;
    const segLen = (2 * Math.PI * r) / tougeSegs + 1.0;
    const geo = track(new THREE.PlaneGeometry(16, segLen));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, skidInnerMat);
    mesh.position.set(tx, ty, tz);
    mesh.rotation.y = -am;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // === 3. ГАРАЖИ И АВТОСАЛОН (ФОНАРИ НЕ ПЕРЕКРЫВАЮТ ВЫВЕСКИ!) ===
  const buildGarage = (gx: number, gz: number, label: string, yaw: number) => {
    const gGroup = new THREE.Group();
    const gy = groundHeightAt(gx, gz);
    gGroup.position.set(gx, gy, gz);
    gGroup.rotation.y = yaw;

    const wallMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.buildingIndustrial,
        normalMap: textures.buildingIndustrialNormal,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 0.72,
        metalness: 0.25,
      }),
    );
    const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.7, metalness: 0.35 }));
    const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.55, metalness: 0.65 }));
    const doorMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.garageDoor,
        normalMap: textures.garageDoorNormal,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.55,
      }),
    );
    const glowMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffc66b,
        emissive: 0xffa63d,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
    );
    nightLights.push(glowMat);

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(16, 6.2, 12)), wallMat);
    body.position.set(0, 3.1, -6);
    body.castShadow = true;
    body.receiveShadow = true;
    gGroup.add(body);

    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(17.4, 0.95, 13.8)), roofMat);
    roof.position.set(0, 6.55, -5.8);
    roof.castShadow = true;
    gGroup.add(roof);

    // Вентиляционный блок на крыше и парапет
    const hvac = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.15, 2.2)), steelMat);
    hvac.position.set(-4.2, 7.55, -6.5);
    hvac.castShadow = true;
    const hvacVent = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.65, 0.25, 14)), roofMat);
    hvacVent.position.set(-4.2, 8.2, -6.5);
    gGroup.add(hvac, hvacVent);

    // Несущие стальные колонны обрамления ворот
    [-7.1, 0, 7.1].forEach((cx) => {
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 5.2, 0.55)), steelMat);
      col.position.set(cx, 2.6, 0.22);
      col.castShadow = true;
      gGroup.add(col);
    });

    // Козырёк над воротами с подкосами
    const awning = new THREE.Mesh(track(new THREE.BoxGeometry(15.6, 0.32, 2.4)), roofMat);
    awning.position.set(0, 5.25, 1.1);
    awning.castShadow = true;
    gGroup.add(awning);

    const doorL = new THREE.Mesh(track(new THREE.PlaneGeometry(5.6, 4.4)), doorMat);
    doorL.position.set(-3.6, 2.2, 0.08);
    const doorR = doorL.clone();
    doorR.position.x = 3.6;
    gGroup.add(doorL, doorR);

    // Стойка с покрышками сбоку от гаража
    const tireRackMat = track(new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.9 }));
    for (let ti = 0; ti < 4; ti++) {
      const ty = new THREE.Mesh(track(new THREE.TorusGeometry(0.32, 0.12, 8, 16)), tireRackMat);
      ty.position.set(8.6, 0.44 + ti * 0.24, -1.8);
      ty.rotation.x = Math.PI / 2;
      gGroup.add(ty);
    }

    const signTex = track(createSignTexture(label, 'ТЮНИНГ [T] • ВЕТКА [G]', '#171d24', '#f4b34a'));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(13.8, 2.3, 0.35)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })),
    );
    sign.position.set(0, 8.1, 0.2);
    gGroup.add(sign);

    const bay = new THREE.Mesh(
      track(new THREE.RingGeometry(4.2, 5.2, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0xf4b34a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })),
    );
    bay.rotation.x = -Math.PI / 2;
    bay.position.set(0, 0.12, 6.8);
    gGroup.add(bay);

    const lampBar = new THREE.Mesh(track(new THREE.BoxGeometry(12, 0.25, 0.35)), glowMat);
    lampBar.position.set(0, 5.05, 1.95);
    gGroup.add(lampBar);

    root.add(gGroup);

    // Коллизия точно по корпусу гаража
    const cBody = new CANNON.Body({
      mass: 0,
      material: wallPhysMat,
      shape: new CANNON.Box(new CANNON.Vec3(8, 3.5, 6)),
    });
    const off = new THREE.Vector3(0, 3.1, -6).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    cBody.position.set(gx + off.x, gy + 3.1, gz + off.z);
    cBody.quaternion.setFromEuler(0, yaw, 0);
    world.addBody(cBody);
    staticBodies.push(cBody);
  };

  buildGarage(-112, 45, 'ГАРАЖ №1', Math.PI * 0.5);
  buildGarage(210, 232, 'ГАРАЖ №2', 0);

  // Автосалон «Япония»
  {
    const dx = 118;
    const dz = 45;
    const dYaw = -Math.PI * 0.5;
    const dGroup = new THREE.Group();
    dGroup.position.set(dx, groundHeightAt(dx, dz), dz);
    dGroup.rotation.y = dYaw;

    const frameMat = track(new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.55, metalness: 0.15 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.4, metalness: 0.3 }));
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0x8cc3e6, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.45 }),
    );

    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(24, 7.6, 15)), frameMat);
    hall.position.set(0, 3.8, -7.5);
    hall.castShadow = true;
    hall.receiveShadow = true;
    dGroup.add(hall);

    const glass = new THREE.Mesh(track(new THREE.PlaneGeometry(21, 5.4)), glassMat);
    glass.position.set(0, 2.9, 0.08);
    dGroup.add(glass);

    // Вертикальные алюминиевые переплёты витрины автосалона
    const mullionMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.4, metalness: 0.72 }));
    for (let mx = -10.5; mx <= 10.5; mx += 3.5) {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 5.5, 0.22)), mullionMat);
      m.position.set(mx, 2.9, 0.14);
      dGroup.add(m);
    }

    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(25, 1.2, 16)), accentMat);
    stripe.position.set(0, 7.8, -7.5);
    dGroup.add(stripe);

    const signTex = track(createSignTexture('АВТОСАЛОН «ЯПОНИЯ»', 'ВЫКУП МАШИН • ВЕТКА [G]', '#b8382c', '#f5e8c8'));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(17, 2.6, 0.35)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })),
    );
    sign.position.set(0, 9.8, 0.3);
    dGroup.add(sign);

    const pad = new THREE.Mesh(
      track(new THREE.RingGeometry(4.8, 6.0, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0xd9483b, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, 0.12, 7.2);
    dGroup.add(pad);

    root.add(dGroup);

    const cBody = new CANNON.Body({
      mass: 0,
      material: wallPhysMat,
      shape: new CANNON.Box(new CANNON.Vec3(12, 4, 7.5)),
    });
    const off = new THREE.Vector3(0, 3.8, -7.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), dYaw);
    cBody.position.set(dx + off.x, 3.8, dz + off.z);
    cBody.quaternion.setFromEuler(0, dYaw, 0);
    world.addBody(cBody);
    staticBodies.push(cBody);
  }

  // === 4. ПРОМЗОНА, БАРЬЕРЫ ИЗ ШИН И КОНТЕЙНЕРЫ ===
  const rand = mulberry32(2026);
  const containerDefs = [
    { x: 245, z: -135, yaw: 0.12, ci: 0 },
    { x: 245, z: -146, yaw: 0.08, ci: 1 },
    { x: 325, z: -125, yaw: Math.PI * 0.5, ci: 2 },
    { x: 335, z: -190, yaw: -0.2, ci: 3 },
    { x: 235, z: -210, yaw: 0.4, ci: 0 },
    { x: 315, z: -225, yaw: 0.0, ci: 1 },
  ];
  containerDefs.forEach((cd) => {
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: textures.containerColors[cd.ci],
        normalMap: textures.containerNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.68,
        metalness: 0.35,
      }),
    );
    addStaticBox(cd.x, 1.4, cd.z, 11.5, 2.8, 2.6, mat, cd.yaw);
    if (rand() > 0.45) {
      addStaticBox(cd.x, 4.2, cd.z, 11.5, 2.8, 2.6, mat, cd.yaw + 0.04);
    }
  });

  // Реалистичные стальные W-образные отбойники со стойками по периметру промзоны
  const railMat = track(new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.46, metalness: 0.78 }));
  const addGuardrail = (cx: number, cz: number, length: number, alongX: boolean) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(cx, cz);
    const beamH = 0.36;
    const beam = new THREE.Mesh(
      track(new THREE.BoxGeometry(alongX ? length : 0.14, beamH, alongX ? 0.14 : length)),
      railMat,
    );
    beam.position.set(cx, gy + 0.68, cz);
    beam.castShadow = true;
    const rib = new THREE.Mesh(
      track(new THREE.BoxGeometry(alongX ? length : 0.22, 0.09, alongX ? 0.22 : length)),
      railMat,
    );
    rib.position.set(cx, gy + 0.68, cz);
    g.add(beam, rib);
    const step = 4.0;
    const postCount = Math.floor(length / step);
    for (let i = 0; i <= postCount; i++) {
      const off = -length * 0.5 + i * step;
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.88, 0.14)), metalPoleMat);
      post.position.set(alongX ? cx + off : cx, gy + 0.44, alongX ? cz : cz + off);
      post.castShadow = true;
      g.add(post);
    }
    root.add(g);

    const body = new CANNON.Body({
      mass: 0,
      material: tirePhysMat,
      shape: new CANNON.Box(new CANNON.Vec3((alongX ? length : 0.3) * 0.5, 0.55, (alongX ? 0.3 : length) * 0.5)),
    });
    body.position.set(cx, gy + 0.55, cz);
    world.addBody(body);
    staticBodies.push(body);
  };
  addGuardrail(290, -258, 120, true);
  addGuardrail(382, -165, 120, false);

  // === 5. ГОРОДСКОЙ КВАРТАЛ (разноуровневые здания эпохи Сёва вместо коробок) ===
  const roofDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b414a, roughness: 0.88 }));
  const podiumMat = track(new THREE.MeshStandardMaterial({ color: 0x5c5e62, roughness: 0.86, metalness: 0.06 }));
  const acUnitMat = track(new THREE.MeshStandardMaterial({ color: 0x7e8388, roughness: 0.62, metalness: 0.35 }));
  const cityTints = [0xc9c4bc, 0xbec5cc, 0xd0c6b8, 0xb5bcc2, 0xc7beb6, 0xc0c6c4, 0xccbfb4];
  const cityBlocks = [
    { x: 355, z: 185, w: 24, d: 22, h: 18 },
    { x: 392, z: 185, w: 22, d: 28, h: 30 },
    { x: 365, z: 268, w: 28, d: 22, h: 22 },
    { x: 396, z: 305, w: 24, d: 24, h: 15 },
    { x: 235, z: 165, w: 26, d: 18, h: 14 },
    { x: 235, z: 300, w: 26, d: 20, h: 21 },
    { x: 325, z: 315, w: 30, d: 18, h: 17 },
  ];
  cityBlocks.forEach((b, idx) => {
    const facadeMat = track(
      new THREE.MeshStandardMaterial({
        color: cityTints[idx % cityTints.length],
        map: textures.buildingCity,
        normalMap: textures.buildingCityNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.82,
        metalness: 0.06,
      }),
    );
    // Первый этаж / витринный цоколь чуть шире основной башни
    const baseH = 3.8;
    addStaticBox(b.x, baseH * 0.5, b.z, b.w + 0.8, baseH, b.d + 0.8, podiumMat);
    const bodyH = b.h - baseH;
    addStaticBox(b.x, baseH + bodyH * 0.5, b.z, b.w, bodyH, b.d, facadeMat);

    // Карниз-парапет крыши
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(b.w + 0.7, 0.9, b.d + 0.7)), roofDarkMat);
    cap.position.set(b.x, b.h + 0.45, b.z);
    cap.castShadow = true;
    root.add(cap);

    // Отступной верхний ярус для высоких башен
    if (b.h >= 20) {
      const upper = new THREE.Mesh(
        track(new THREE.BoxGeometry(b.w * 0.72, 4.2, b.d * 0.68)),
        facadeMat,
      );
      upper.position.set(b.x, b.h + 2.9, b.z);
      upper.castShadow = true;
      root.add(upper);
      const uCap = new THREE.Mesh(
        track(new THREE.BoxGeometry(b.w * 0.76, 0.55, b.d * 0.72)),
        roofDarkMat,
      );
      uCap.position.set(b.x, b.h + 5.2, b.z);
      root.add(uCap);
    }

    // Лифтовая надстройка и блоки кондиционирования на кровле
    const roofY = b.h >= 20 ? b.h + 5.5 : b.h + 0.9;
    const pent = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 2.8, 3.8)), podiumMat);
    pent.position.set(b.x - b.w * 0.16, roofY + 1.4, b.z - b.d * 0.12);
    pent.castShadow = true;
    const ac = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.3, 2.0)), acUnitMat);
    ac.position.set(b.x + b.w * 0.18, roofY + 0.65, b.z + b.d * 0.14);
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.14, 5.2, 6)), metalPoleMat);
    mast.position.set(b.x - b.w * 0.16, roofY + 5.2, b.z - b.d * 0.12);
    root.add(pent, ac, mast);
  });

  // === 6. СЕКРЕТНЫЕ ЛОКАЦИИ: ВОРОТА ТОРИИ И ПАВИЛЬОН (с коллизиями стоек!) ===
  const toriiMat = track(new THREE.MeshStandardMaterial({ color: 0xc23128, roughness: 0.48 }));
  const toriiBlack = track(new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.6 }));
  {
    const tx = -440;
    const tz = -410;
    const ty = groundHeightAt(tx, tz);
    const torii = new THREE.Group();
    torii.position.set(tx, ty, tz);
    torii.rotation.y = 0.7;
    const p1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.52, 8.2, 8)), toriiMat);
    p1.position.set(-4.2, 4.1, 0);
    p1.castShadow = true;
    const p2 = p1.clone();
    p2.position.x = 4.2;
    const top1 = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 0.7, 1.0)), toriiBlack);
    top1.position.set(0, 8.1, 0);
    const top2 = new THREE.Mesh(track(new THREE.BoxGeometry(10.6, 0.55, 0.75)), toriiMat);
    top2.position.set(0, 7.5, 0);
    const mid = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 0.45, 0.55)), toriiMat);
    mid.position.set(0, 6.2, 0);
    torii.add(p1, p2, top1, top2, mid);
    root.add(torii);

    [-4.2, 4.2].forEach((ox) => {
      const wOff = new THREE.Vector3(ox, 4, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
      const pb = new CANNON.Body({ mass: 0, material: wallPhysMat, shape: new CANNON.Cylinder(0.55, 0.55, 8, 8) });
      pb.position.set(tx + wOff.x, ty + 4, tz + wOff.z);
      world.addBody(pb);
      staticBodies.push(pb);
    });
  }

  {
    const px = 520;
    const pz = 480;
    const py = groundHeightAt(px, pz);
    const pav = new THREE.Group();
    pav.position.set(px, py, pz);
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(12, 0.8, 12)), roofDarkMat);
    base.position.y = 0.4;
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(9.2, 3.8, 4)), toriiMat);
    roof.position.y = 6.2;
    roof.rotation.y = Math.PI / 4;
    pav.add(base, roof);
    [-4.5, 4.5].forEach((cx) =>
      [-4.5, 4.5].forEach((cz) => {
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 4.6, 6)), metalPoleMat);
        col.position.set(cx, 2.7, cz);
        pav.add(col);
      }),
    );
    root.add(pav);
  }

  // === 7. СТЕНД МАТЕРИАЛОВ НА ПОЛИГОНЕ ===
  const calibColors = [
    { color: 0xe6e6e6, metal: 0.0, rough: 0.9 },
    { color: 0xc94032, metal: 0.25, rough: 0.22 },
    { color: 0xd9b35f, metal: 0.95, rough: 0.18 },
    { color: 0x3b6ea5, metal: 0.7, rough: 0.35 },
  ];
  calibColors.forEach((cc, i) => {
    const sx = -82 + i * 5.2;
    const sz = 112;
    const sphere = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.15, 18, 14)),
      track(new THREE.MeshStandardMaterial({ color: cc.color, metalness: cc.metal, roughness: cc.rough })),
    );
    sphere.position.set(sx, 2.2, sz);
    sphere.castShadow = true;
    root.add(sphere);
    addStaticBox(sx, 0.52, sz, 1.6, 1.05, 1.6, roofDarkMat);
  });

  // === 8. КОЛЬЦА АКТИВНОСТЕЙ ===
  WORLD_ACTIVITIES.forEach((act) => {
    const y = groundHeightAt(act.x, act.z) + 0.18;
    const color =
      act.kind === 'speed_trap'
        ? 0x3fa9f5
        : act.kind === 'drift_zone'
          ? 0xf59e3f
          : act.kind === 'jump'
            ? 0x52c472
            : 0xe856a3;
    const ringGeo = track(new THREE.RingGeometry(Math.max(4, act.radius * 0.24), Math.max(5, act.radius * 0.29), 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })),
    );
    ring.position.set(act.x, y, act.z);
    root.add(ring);
    activityRings.push({ id: act.id, mesh: ring, baseScale: 1 });

    const beam = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.45, act.kind === 'secret' ? 9 : 14, 8, 1, true)),
      track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })),
    );
    beam.position.set(act.x, y + (act.kind === 'secret' ? 4.5 : 7), act.z);
    root.add(beam);
  });

  // === 9. МНОГОЯРУСНАЯ РАСТИТЕЛЬНОСТЬ (СОСНЫ, САКУРА, ВАЛУНЫ) ===
  const treePositions: { x: number; z: number; scale: number; isSakura: boolean }[] = [];
  const isClearArea = (x: number, z: number) => {
    if (x > -195 && x < 145 && z > -245 && z < 160) return true;
    if (Math.abs(x + 240) < 28 && z > -340 && z < 280) return true;
    if (Math.hypot(x, z + 330) < 86) return true;
    if (x > 175 && x < 430 && z > -280 && z < 360) return true;
    if (Math.abs(Math.abs(x) - 283) < 24 && Math.abs(z) < 355) return true;
    if (Math.abs(Math.abs(z) - 326) < 24 && Math.abs(x) < 310) return true;
    if (Math.abs(z - 45) < 22 && x > -250 && x < 310) return true;
    const hillDist = Math.hypot(x + 360, z + 310);
    if (hillDist >= 92 && hillDist <= 145) return true;
    return false;
  };

  for (let i = 0; i < 680; i++) {
    const x = (rand() * 2 - 1) * (WORLD_HALF_SIZE + 80);
    const z = (rand() * 2 - 1) * (WORLD_HALF_SIZE + 80);
    if (isClearArea(x, z)) continue;
    treePositions.push({ x, z, scale: 0.8 + rand() * 0.6, isSakura: rand() < 0.22 });
  }

  const pines = treePositions.filter((t) => !t.isSakura);
  const sakuras = treePositions.filter((t) => t.isSakura);

  const trunkGeo = track(new THREE.CylinderGeometry(0.20, 0.40, 4.8, 10));
  trunkGeo.translate(0, 2.4, 0);
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4a3628, roughness: 0.96 }));

  // Органические многоярусные кроны японских криптомерий / сосен (вместо гладких конусов)
  const perturbCanopy = (geo: THREE.BufferGeometry, amt: number, seed: number) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const n = Math.sin(vx * 3.1 + seed) * Math.cos(vz * 2.9 + vy * 1.7) * amt;
      p.setXYZ(i, vx * (1 + n * 0.4), vy + n * 0.35, vz * (1 + n * 0.4));
    }
    geo.computeVertexNormals();
    return geo;
  };

  const pineLowGeo = track(perturbCanopy(new THREE.IcosahedronGeometry(2.15, 1), 0.38, 1.1));
  pineLowGeo.scale(1.18, 0.72, 1.12);
  pineLowGeo.translate(0, 4.1, 0);

  const pineTopGeo = track(perturbCanopy(new THREE.IcosahedronGeometry(1.55, 1), 0.36, 4.3));
  pineTopGeo.scale(1.05, 0.95, 1.0);
  pineTopGeo.translate(0.18, 6.2, -0.1);

  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x314d31, roughness: 0.94 }));

  // Многокомпонентная крона сакуры (приглушённые естественные розово-белые соцветия, не шарики-леденцы)
  const sakuraGeo = track(perturbCanopy(new THREE.IcosahedronGeometry(1.85, 2), 0.32, 7.7));
  sakuraGeo.scale(1.38, 0.68, 1.18);
  sakuraGeo.translate(0, 5.1, 0);
  const sakuraSubGeo = track(perturbCanopy(new THREE.IcosahedronGeometry(1.35, 1), 0.34, 9.2));
  sakuraSubGeo.scale(1.22, 0.64, 1.08);
  sakuraSubGeo.translate(-1.05, 4.55, 0.65);
  const sakuraMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a9b6, roughness: 0.92 }));

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const pineLowMesh = new THREE.InstancedMesh(pineLowGeo, pineMat, pines.length);
  const pineTopMesh = new THREE.InstancedMesh(pineTopGeo, pineMat, pines.length);
  const sakuraMesh = new THREE.InstancedMesh(sakuraGeo, sakuraMat, sakuras.length);
  const sakuraSubMesh = new THREE.InstancedMesh(sakuraSubGeo, sakuraMat, sakuras.length);
  trunkMesh.castShadow = true;
  pineLowMesh.castShadow = true;
  pineTopMesh.castShadow = true;
  sakuraMesh.castShadow = true;
  sakuraSubMesh.castShadow = true;

  const tint = new THREE.Color();
  let tIdx = 0;
  pines.forEach((tp, i) => {
    const ty = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, ty - 0.14, tp.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(tp.scale * (0.9 + rand() * 0.25), tp.scale * (0.95 + rand() * 0.35), tp.scale);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(tIdx++, dummy.matrix);
    pineLowMesh.setMatrixAt(i, dummy.matrix);
    pineTopMesh.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.30 + (rand() - 0.5) * 0.05, 0.28, 0.24 + rand() * 0.09);
    pineLowMesh.setColorAt(i, tint);
    tint.setHSL(0.31 + (rand() - 0.5) * 0.05, 0.30, 0.30 + rand() * 0.09);
    pineTopMesh.setColorAt(i, tint);
  });
  sakuras.forEach((tp, i) => {
    const ty = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, ty - 0.14, tp.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(tIdx++, dummy.matrix);
    sakuraMesh.setMatrixAt(i, dummy.matrix);
    sakuraSubMesh.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.95 + (rand() - 0.5) * 0.02, 0.36, 0.78 + rand() * 0.08);
    sakuraMesh.setColorAt(i, tint);
    tint.setHSL(0.96 + (rand() - 0.5) * 0.02, 0.32, 0.72 + rand() * 0.08);
    sakuraSubMesh.setColorAt(i, tint);
  });
  trunkMesh.computeBoundingSphere();
  pineLowMesh.computeBoundingSphere();
  pineTopMesh.computeBoundingSphere();
  sakuraMesh.computeBoundingSphere();
  sakuraSubMesh.computeBoundingSphere();
  root.add(trunkMesh, pineLowMesh, pineTopMesh, sakuraMesh, sakuraSubMesh);
  foliageGroups.push(trunkMesh, pineLowMesh, pineTopMesh, sakuraMesh, sakuraSubMesh);

  // Дорожные фонари — расставлены по краям полос и НЕ перекрывают вывески гаража №1 и автосалона
  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffb94d,
      emissiveIntensity: 0.1,
      roughness: 0.3,
    }),
  );
  nightLights.push(lampBulbMat);
  const lampCoords: [number, number][] = [];
  for (let z = -220; z <= 140; z += 60) {
    lampCoords.push([-68, z], [68, z]);
  }
  for (let x = -220; x <= 260; x += 65) {
    if (Math.abs(x + 112) < 34 || Math.abs(x - 118) < 34) continue; // не закрываем вывески гаража и салона
    lampCoords.push([x, 128]);
  }
  const poleInst = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.14, 0.18, 7.2, 6)),
    metalPoleMat,
    lampCoords.length,
  );
  const bulbInst = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(1.1, 0.25, 0.5)),
    lampBulbMat,
    lampCoords.length,
  );
  lampCoords.forEach(([lx, lz], i) => {
    const ly = groundHeightAt(lx, lz);
    dummy.position.set(lx, ly + 3.6, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, ly + 7.2, lz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  root.add(poleInst, bulbInst);

  // Валуны вдоль горного холма
  const rockGeo = track(new THREE.DodecahedronGeometry(1.8, 0));
  const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x7c7f82, roughness: 0.92 }));
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = rand() * Math.PI * 2;
    const r = 148 + rand() * 85;
    const rx = -360 + Math.cos(a) * r;
    const rz = -310 + Math.sin(a) * r;
    const ry = groundHeightAt(rx, rz);
    dummy.position.set(rx, ry + 0.4, rz);
    dummy.rotation.set(rand(), rand(), rand());
    dummy.scale.set(0.8 + rand() * 1.4, 0.6 + rand() * 0.9, 0.8 + rand() * 1.4);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.computeBoundingSphere();
  root.add(rockInst);

  // Конусы на тест-полигоне
  const coneGeo = track(new THREE.ConeGeometry(0.28, 0.65, 6));
  coneGeo.translate(0, 0.325, 0);
  const coneMat = track(new THREE.MeshStandardMaterial({ color: 0xf46028, roughness: 0.6 }));
  const coneCoords: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    coneCoords.push([-64, -140 + i * 24]);
    coneCoords.push([64, -140 + i * 24]);
  }
  const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, coneCoords.length);
  coneCoords.forEach(([cx, cz], i) => {
    dummy.position.set(cx, 0.06, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    coneInst.setMatrixAt(i, dummy.matrix);
  });
  coneInst.computeBoundingSphere();
  root.add(coneInst);

  // === 10. КРАСНЫЕ ПОЛОСЫ НА ГРАНИЦЕ КАРТЫ ===
  const borderWall = new THREE.Group();
  const borderMaterials: THREE.MeshBasicMaterial[] = [];
  const wallH = 26;
  const sideConfigs = [
    { x: 0, z: -WORLD_HALF_SIZE, w: WORLD_HALF_SIZE * 2, ry: 0 },
    { x: 0, z: WORLD_HALF_SIZE, w: WORLD_HALF_SIZE * 2, ry: Math.PI },
    { x: -WORLD_HALF_SIZE, z: 0, w: WORLD_HALF_SIZE * 2, ry: Math.PI * 0.5 },
    { x: WORLD_HALF_SIZE, z: 0, w: WORLD_HALF_SIZE * 2, ry: -Math.PI * 0.5 },
  ];
  sideConfigs.forEach((sc) => {
    const tex = textures.borderStripes.clone();
    tex.repeat.set(90, 2);
    tex.needsUpdate = true;
    track(tex);
    const mat = track(
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(sc.w, wallH)), mat);
    mesh.position.set(sc.x, wallH * 0.5 - 2, sc.z);
    mesh.rotation.y = sc.ry;
    borderWall.add(mesh);
    borderMaterials.push(mat);
  });
  root.add(borderWall);

  // Старт-кольцо (тонкое аккуратное)
  const startRingGeo = track(new THREE.RingGeometry(2.5, 2.85, 36));
  startRingGeo.rotateX(-Math.PI / 2);
  const startMarker = new THREE.Mesh(
    startRingGeo,
    track(new THREE.MeshBasicMaterial({ color: 0xf4c563, transparent: true, opacity: 0.42, depthWrite: false })),
  );
  startMarker.position.set(WORLD_ZONES[0].x, 0.08, WORLD_ZONES[0].z);
  root.add(startMarker);

  const applyGraphics = (g: GraphicsSettings) => {
    const pineCount = Math.max(10, Math.floor(pines.length * g.foliageDensity));
    const sakCount = Math.max(4, Math.floor(sakuras.length * g.foliageDensity));
    pineLowMesh.count = pineCount;
    pineTopMesh.count = pineCount;
    sakuraMesh.count = sakCount;
    sakuraSubMesh.count = sakCount;
    trunkMesh.count = Math.min(treePositions.length, pineCount + sakCount);
    const cast = g.shadowQuality !== 'off';
    pineLowMesh.castShadow = cast;
    pineTopMesh.castShadow = cast;
    sakuraMesh.castShadow = cast;
    sakuraSubMesh.castShadow = cast;
    trunkMesh.castShadow = cast;
  };
  applyGraphics(graphics);

  const updateBorder = (px: number, pz: number, elapsed: number): number => {
    const dists = [
      pz + WORLD_HALF_SIZE,
      WORLD_HALF_SIZE - pz,
      px + WORLD_HALF_SIZE,
      WORLD_HALF_SIZE - px,
    ];
    let maxRatio = 0;
    for (let i = 0; i < 4; i++) {
      const ratio = Math.max(0, Math.min(1, 1 - dists[i] / BORDER_WARNING_DIST));
      if (ratio > maxRatio) maxRatio = ratio;
      borderMaterials[i].opacity = ratio * 0.85;
      if (borderMaterials[i].map) {
        borderMaterials[i].map!.offset.x = (elapsed * 0.65) % 1;
      }
    }
    return maxRatio;
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
    staticBodies.forEach((b) => world.removeBody(b));
  };

  return {
    root,
    borderWall,
    borderMaterials,
    activityRings,
    staticBodies,
    nightLights,
    foliageGroups,
    updateBorder,
    applyGraphics,
    dispose,
  };
}
