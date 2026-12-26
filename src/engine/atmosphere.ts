import * as THREE from 'three';
import { GraphicsSettings, TimeOfDayMode, WeatherMode } from '../types/game';

export interface AtmosphereRig {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  skyMesh: THREE.Mesh;
  sunDisc: THREE.Mesh;
  rainPoints: THREE.Points;
  clouds: THREE.Group;
  update: (
    dt: number,
    carPos: THREE.Vector3,
    mode: TimeOfDayMode,
    autoCycle: boolean,
    weather: WeatherMode,
    graphics: GraphicsSettings,
    nightLights: THREE.MeshStandardMaterial[],
  ) => void;
  dispose: () => void;
}

function createMoonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const glow = ctx.createRadialGradient(128, 128, 42, 128, 128, 124);
  glow.addColorStop(0, 'rgba(220,234,255,0.45)');
  glow.addColorStop(0.6, 'rgba(160,190,230,0.12)');
  glow.addColorStop(1, 'rgba(120,150,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.clip();

  const disc = ctx.createRadialGradient(112, 112, 8, 128, 128, 58);
  disc.addColorStop(0, '#f4f7ff');
  disc.addColorStop(0.75, '#cad6e8');
  disc.addColorStop(1, '#9aaac2');
  ctx.fillStyle = disc;
  ctx.fillRect(64, 64, 128, 128);

  // Лунные моря и кратеры
  const maria: [number, number, number, number][] = [
    [108, 110, 22, 0.24],
    [142, 116, 18, 0.20],
    [118, 144, 16, 0.16],
    [148, 140, 12, 0.18],
    [98, 134, 11, 0.15],
  ];
  for (const [mx, my, mr, alpha] of maria) {
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, `rgba(74,88,112,${alpha})`);
    mg.addColorStop(1, 'rgba(74,88,112,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  g.addColorStop(0, 'rgba(255,253,242,1)');
  g.addColorStop(0.24, 'rgba(255,244,210,0.92)');
  g.addColorStop(0.55, 'rgba(255,220,165,0.22)');
  g.addColorStop(1, 'rgba(255,210,145,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCumulusTexture(seed: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;

  const hash = (ix: number, iy: number) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const cc = hash(ix, iy + 1);
    const dd = hash(ix + 1, iy + 1);
    return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + dd) * sx * sy;
  };
  const fbm = (x: number, y: number) =>
    noise(x, y) * 0.52 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.14 + noise(x * 8.1, y * 8.1) * 0.06;

  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.52) * 2;
    for (let x = 0; x < w; x++) {
      const nx = (x / w - 0.5) * 2;
      const ellip = Math.sqrt(nx * nx * 1.15 + ny * ny * 1.75);
      // Уплощённое основание кучевого облака + мягкие вершины
      const baseCut = ny > 0.25 ? Math.max(0, 1 - (ny - 0.25) * 1.7) : 1;
      const n = fbm(x * 0.015, y * 0.018);
      const density = Math.max(0, (1 - ellip * 0.92) * baseCut * 1.15 + (n - 0.52) * 0.78);
      const alpha = Math.max(0, Math.min(1, (density - 0.18) * 1.85));

      // Подсветка верхней части и лёгкая тень снизу
      const lit = Math.max(0.62, Math.min(1.0, 0.96 - ny * 0.28 + (n - 0.5) * 0.16));
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(lit * 255);
      d[idx + 1] = Math.round(Math.min(1, lit * 1.01) * 255);
      d[idx + 2] = Math.round(Math.min(1, lit * 1.04) * 255);
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAtmosphereRig(scene: THREE.Scene): AtmosphereRig {
  const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.25);
  sunLight.position.set(85, 110, 75);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.03;
  const d = 72;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 320;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x8ec5f5, 0x5c6848, 0.95);
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x9abde8, 0.45);
  fillLight.position.set(-70, 50, -60);
  scene.add(fillLight);

  // Высокосегментный небосвод с физически вдохновлённым градиентом и ореолом Ми
  const skyGeo = new THREE.SphereGeometry(1800, 48, 28);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenithColor: { value: new THREE.Color(0x2a69be) },
      midColor: { value: new THREE.Color(0x70aee8) },
      horizonColor: { value: new THREE.Color(0xdbe8f5) },
      groundColor: { value: new THREE.Color(0x7d9280) },
      sunDir: { value: new THREE.Vector3(0.55, 0.45, 0.7).normalize() },
      sunColor: { value: new THREE.Color(0xfff1c9) },
      haloStrength: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 zenithColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float haloStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.24, h);
          float t2 = smoothstep(0.16, 0.88, h);
          col = mix(horizonColor, midColor, t1);
          col = mix(col, zenithColor, t2);
        } else {
          col = mix(horizonColor, groundColor, smoothstep(0.0, -0.32, h));
        }
        float sunAmt = max(dot(d, normalize(sunDir)), 0.0);
        // Мягкое рассеяние Ми у горизонта и плотный солнечный ореол
        col += sunColor * pow(sunAmt, 10.0) * 0.26 * haloStrength;
        col += sunColor * pow(sunAmt, 96.0) * 0.58 * haloStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -100;
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // Звёздное небо (1400 звёзд разной яркости и оттенка для ночи и сумерек)
  const starCount = 1400;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const sc = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.96 + 0.04); // только верхняя полусфера
    const r = 1660;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const bright = 0.45 + Math.pow(Math.random(), 2.4) * 0.55;
    const tint = Math.random();
    if (tint < 0.25) sc.setRGB(bright * 0.82, bright * 0.9, bright);
    else if (tint < 0.5) sc.setRGB(bright, bright * 0.94, bright * 0.8);
    else sc.setRGB(bright, bright, bright);
    starCol[i * 3] = sc.r;
    starCol[i * 3 + 1] = sc.g;
    starCol[i * 3 + 2] = sc.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 3.1,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -96;
  stars.frustumCulled = false;
  scene.add(stars);

  // Диск солнца / луны с текстурами короны и кратеров
  const sunGlowTex = createSunGlowTexture();
  const moonTex = createMoonTexture();
  const sunDiscGeo = new THREE.PlaneGeometry(180, 180);
  const sunDiscMat = new THREE.MeshBasicMaterial({
    map: sunGlowTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: false,
  });
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  sunDisc.renderOrder = -92;
  scene.add(sunDisc);

  // Многослойные процедурные кучевые облака (2 текстурные вариации)
  const clouds = new THREE.Group();
  const cloudTexA = createCumulusTexture(101);
  const cloudTexB = createCumulusTexture(307);
  const cloudMatA = new THREE.SpriteMaterial({
    map: cloudTexA,
    color: 0xffffff,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    fog: true,
  });
  const cloudMatB = new THREE.SpriteMaterial({
    map: cloudTexB,
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    fog: true,
  });
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2 + (i % 5) * 0.13;
    const dist = 360 + (i % 6) * 195;
    const sp = new THREE.Sprite(i % 2 === 0 ? cloudMatA : cloudMatB);
    sp.position.set(Math.cos(angle) * dist, 130 + (i % 5) * 32, Math.sin(angle) * dist);
    const w = 210 + (i % 4) * 65;
    sp.scale.set(w, w * 0.42, 1);
    clouds.add(sp);
  }
  scene.add(clouds);

  // Сохраняем rainPoints в интерфейсе для совместимости, а рисуем косые струи дождя LineSegments
  const rainPoints = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
  rainPoints.visible = false;

  const rainCount = 900;
  const rainLineVerts = new Float32Array(rainCount * 2 * 3);
  const rainSeeds: { x: number; y: number; z: number; len: number; spd: number }[] = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({
      x: (Math.random() - 0.5) * 86,
      y: Math.random() * 44,
      z: (Math.random() - 0.5) * 86,
      len: 0.85 + Math.random() * 0.65,
      spd: 34 + Math.random() * 14,
    });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainLineVerts, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xc2daf2,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  scene.add(rainLines);

  const fog = new THREE.Fog(0xd1dde6, 200, 960);
  scene.fog = fog;
  scene.background = new THREE.Color(0xd1dde6);

  let cycleAngle = 0.85;
  let twinkleT = 0;
  const colZenith = new THREE.Color();
  const colMid = new THREE.Color();
  const colHorizon = new THREE.Color();
  const colGround = new THREE.Color();
  const colSun = new THREE.Color();
  const colSky = new THREE.Color();
  const colHemiGnd = new THREE.Color();
  const sunDirVec = new THREE.Vector3();

  const update = (
    dt: number,
    carPos: THREE.Vector3,
    mode: TimeOfDayMode,
    autoCycle: boolean,
    weather: WeatherMode,
    graphics: GraphicsSettings,
    nightLights: THREE.MeshStandardMaterial[],
  ) => {
    twinkleT += dt;
    if (autoCycle) {
      cycleAngle = (cycleAngle + dt * 0.035) % (Math.PI * 2);
    }

    let sunElev = 0.65;
    let sunAz = 0.7;
    let sunIntensity = 2.25;
    let hemiIntensity = 0.95;
    let emissive = 0.08;
    let starOpacity = 0;
    let haloStrength = 1.0;

    const effectiveMode: TimeOfDayMode = autoCycle
      ? Math.sin(cycleAngle) < -0.15
        ? 'night'
        : Math.abs(Math.sin(cycleAngle)) < 0.35
          ? 'sunset'
          : 'day'
      : mode;

    if (effectiveMode === 'day') {
      colZenith.setHex(0x2867bc);
      colMid.setHex(0x6eaee7);
      colHorizon.setHex(0xd8e6f2);
      colGround.setHex(0x889e86);
      colSun.setHex(0xfff4d6);
      colSky.setHex(0xa8d2f8);
      colHemiGnd.setHex(0x62734d);
      sunElev = autoCycle ? Math.max(0.45, Math.sin(cycleAngle)) : 0.72;
      sunAz = autoCycle ? cycleAngle : 0.68;
      sunIntensity = 2.15;
      hemiIntensity = 0.58;
      emissive = 0.06;
      starOpacity = 0;
      haloStrength = 1.0;
      sunDiscMat.map = sunGlowTex;
      sunDiscMat.opacity = 0.92;
      cloudMatA.opacity = 0.68;
      cloudMatB.opacity = 0.60;
    } else if (effectiveMode === 'sunset') {
      colZenith.setHex(0x22325e);
      colMid.setHex(0xab6262);
      colHorizon.setHex(0xf7aa68);
      colGround.setHex(0x5c4239);
      colSun.setHex(0xffb880);
      colSky.setHex(0x8fa6cc);
      colHemiGnd.setHex(0x56504e);
      sunElev = 0.18;
      sunAz = 0.55;
      sunIntensity = 1.65;
      hemiIntensity = 0.78;
      emissive = 1.15;
      starOpacity = 0.32;
      haloStrength = 1.25;
      sunDiscMat.map = sunGlowTex;
      sunDiscMat.opacity = 0.95;
      cloudMatA.opacity = 0.66;
      cloudMatB.opacity = 0.58;
    } else {
      colZenith.setHex(0x050a16);
      colMid.setHex(0x0e192e);
      colHorizon.setHex(0x1b2b47);
      colGround.setHex(0x0c121e);
      colSun.setHex(0x8eaee0);
      colSky.setHex(0x2a3e63);
      colHemiGnd.setHex(0x141a24);
      sunElev = 0.54;
      sunAz = 1.15;
      sunIntensity = 0.58;
      hemiIntensity = 0.34;
      emissive = 2.15;
      starOpacity = 0.88 + Math.sin(twinkleT * 1.4) * 0.06;
      haloStrength = 0.32;
      sunDiscMat.map = moonTex;
      sunDiscMat.opacity = 0.95;
      // Ночные облака строго темнее лунного горизонта, без эффекта «светящихся серых пятен»
      cloudMatA.opacity = 0.34;
      cloudMatB.opacity = 0.28;
    }

    if (weather === 'rain') {
      colZenith.lerp(new THREE.Color(effectiveMode === 'night' ? 0x0b121c : 0x455263), 0.78);
      colMid.lerp(new THREE.Color(effectiveMode === 'night' ? 0x111a26 : 0x5c6b7e), 0.78);
      colHorizon.lerp(new THREE.Color(effectiveMode === 'night' ? 0x182330 : 0x7e8ea1), 0.78);
      sunIntensity *= 0.48;
      hemiIntensity *= 0.82;
      sunDiscMat.opacity *= 0.16;
      starOpacity *= 0.08;
      haloStrength *= 0.2;
      const rainCloud = effectiveMode === 'night' ? 0x111926 : 0x6f7c8c;
      cloudMatA.color.setHex(rainCloud);
      cloudMatB.color.setHex(rainCloud);
      cloudMatA.opacity = effectiveMode === 'night' ? 0.52 : 0.85;
      cloudMatB.opacity = effectiveMode === 'night' ? 0.45 : 0.78;
    } else if (weather === 'fog') {
      const fogTone = effectiveMode === 'night' ? 0x1b2433 : 0xc5cdd6;
      colHorizon.lerp(new THREE.Color(fogTone), 0.7);
      colMid.lerp(new THREE.Color(effectiveMode === 'night' ? 0x151e2c : 0xb2bcc7), 0.6);
      sunIntensity *= 0.72;
      sunDiscMat.opacity *= 0.30;
      starOpacity *= 0.15;
      haloStrength *= 0.45;
      const fc = effectiveMode === 'night' ? 0x17202e : 0xd0d8e0;
      cloudMatA.color.setHex(fc);
      cloudMatB.color.setHex(fc);
    } else {
      const clearCloud =
        effectiveMode === 'sunset' ? 0xffc79e : effectiveMode === 'night' ? 0x0d1526 : 0xf7f9fc;
      cloudMatA.color.setHex(clearCloud);
      cloudMatB.color.setHex(clearCloud);
    }
    sunDiscMat.needsUpdate = false;

    sunDirVec.set(
      Math.cos(sunAz) * Math.cos(sunElev),
      Math.sin(sunElev),
      Math.sin(sunAz) * Math.cos(sunElev),
    ).normalize();

    skyMat.uniforms.zenithColor.value.copy(colZenith);
    skyMat.uniforms.midColor.value.copy(colMid);
    skyMat.uniforms.horizonColor.value.copy(colHorizon);
    skyMat.uniforms.groundColor.value.copy(colGround);
    skyMat.uniforms.sunDir.value.copy(sunDirVec);
    skyMat.uniforms.sunColor.value.copy(colSun);
    skyMat.uniforms.haloStrength.value = haloStrength;

    starMat.opacity = starOpacity;
    stars.visible = starOpacity > 0.02;
    stars.position.copy(carPos);

    (scene.background as THREE.Color).copy(colHorizon);
    fog.color.copy(colHorizon);
    fog.near = weather === 'fog' ? 35 : weather === 'rain' ? 82 : graphics.drawDistance * 0.34;
    fog.far = weather === 'fog' ? 275 : weather === 'rain' ? 460 : graphics.drawDistance * 1.12;

    sunLight.color.copy(colSun);
    sunLight.intensity = sunIntensity;
    hemiLight.color.copy(colSky);
    hemiLight.groundColor.copy(colHemiGnd);
    hemiLight.intensity = hemiIntensity;

    sunLight.position.set(
      carPos.x + sunDirVec.x * 110,
      carPos.y + Math.max(28, sunDirVec.y * 120),
      carPos.z + sunDirVec.z * 110,
    );
    sunLight.target.position.copy(carPos);

    skyMesh.position.copy(carPos);
    sunDisc.position.set(
      carPos.x + sunDirVec.x * 1480,
      carPos.y + sunDirVec.y * 1480,
      carPos.z + sunDirVec.z * 1480,
    );
    sunDisc.lookAt(carPos);
    clouds.position.set(carPos.x * 0.42, 0, carPos.z * 0.42);

    for (let i = 0; i < nightLights.length; i++) {
      nightLights[i].emissiveIntensity = emissive;
    }

    rainLines.visible = weather === 'rain';
    if (weather === 'rain') {
      rainLines.position.set(carPos.x, carPos.y, carPos.z);
      const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        const s = rainSeeds[i];
        s.y -= dt * s.spd;
        s.x -= dt * 3.5;
        if (s.y < -1) {
          s.y = 40 + Math.random() * 6;
          s.x = (Math.random() - 0.5) * 86;
          s.z = (Math.random() - 0.5) * 86;
        }
        const b = i * 2;
        posAttr.setXYZ(b, s.x, s.y, s.z);
        posAttr.setXYZ(b + 1, s.x + 0.14, s.y + s.len, s.z);
      }
      posAttr.needsUpdate = true;
    }
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    sunGlowTex.dispose();
    moonTex.dispose();
    sunDiscGeo.dispose();
    sunDiscMat.dispose();
    cloudTexA.dispose();
    cloudTexB.dispose();
    cloudMatA.dispose();
    cloudMatB.dispose();
    rainGeo.dispose();
    rainMat.dispose();
    rainPoints.geometry.dispose();
    (rainPoints.material as THREE.Material).dispose();
  };

  return {
    sunLight,
    hemiLight,
    fillLight,
    skyMesh,
    sunDisc,
    rainPoints,
    clouds,
    update,
    dispose,
  };
}
