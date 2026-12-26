import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { CAR_MAP } from '../data/cars/japan';
import { SURFACES } from '../data/surfaces';
import { computeEffectiveCarStats } from '../data/techTree';
import { WORLD_ACTIVITIES, WORLD_ZONES } from '../data/worldLocations';
import { getLocalStorageSizeKb } from '../state/saveManager';
import {
  CameraMode,
  PerfTelemetry,
  SaveState,
  VehicleTelemetry,
  WorldZone,
} from '../types/game';
import { AtmosphereRig, createAtmosphereRig } from './atmosphere';
import { AudioEngine } from './audioEngine';
import { CarMeshRig, CarRenderStyle, buildCarMesh } from './carBuilder';
import { InputManager } from './inputManager';
import {
  TextureBundle,
  createTextureBundle,
  updateBundleFilter,
} from './proceduralTextures';
import { SkidmarkSystem } from './skidmarks';
import { groundHeightAt } from './terrain';
import { VehiclePhysicsController } from './vehiclePhysics';
import { BuiltWorld, buildOpenWorld } from './worldBuilder';

export type EngineMode = 'title' | 'playing' | 'garage_studio' | 'garage_street' | 'paused';

export interface EngineCallbacks {
  onTelemetry: (v: VehicleTelemetry, p: PerfTelemetry) => void;
  onReward: (moneyDelta: number, xpDelta: number, reason: string, activityId?: string, score?: number) => void;
  onOpenTuning: () => void;
  onOpenTechTree: () => void;
  onTogglePause: () => void;
  onToggleDebug: () => void;
  onSavePatch: (patch: Partial<SaveState>) => void;
}

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private studioScene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envTexture: THREE.Texture;
  private cubeRenderTarget: THREE.WebGLCubeRenderTarget;
  private cubeCamera: THREE.CubeCamera;
  private cubeFrameCounter = 0;

  private world: CANNON.World;
  private textures: TextureBundle;
  private builtWorld: BuiltWorld;
  private atmosphere: AtmosphereRig;
  private skidmarks: SkidmarkSystem;
  private input: InputManager;
  private audio: AudioEngine;
  private carMesh: CarMeshRig;
  private physics: VehiclePhysicsController;

  private saveRef: SaveState;
  private callbacks: EngineCallbacks;
  private mode: EngineMode = 'title';
  private headlightsOn = false;
  private debugOpen = false;
  private demoCarStyle: CarRenderStyle = 'voxel';

  // Экономика и дрифт
  private driftBankMoney = 0;
  private driftBankXp = 0;
  private driftCombo = 1;
  private driftIdleTimer = 0;
  private driftActive = false;
  private driftLastSide = 0;
  private driftPeakAngle = 0;
  private speedPayAccum = 0;
  private speedXpAccum = 0;
  private lastRewardText: string | null = null;
  private lastRewardKind: VehicleTelemetry['lastRewardKind'] = null;
  private lastRewardTs = 0;
  private activityCooldown = new Map<string, number>();

  // Камера / орбита для гаража и динамическая chase-камера (FH4 / NFS)
  private orbitYaw = 0.72;
  private orbitPitch = 0.24;
  private orbitDist = 5.4;
  private orbitYawTarget = 0.72;
  private orbitPitchTarget = 0.24;
  private orbitDistTarget = 5.4;
  private driveOrbitYaw = 0;
  private driveOrbitPitch = 0;
  private driveOrbitDistAdd = 0;
  private driveOrbitYawTarget = 0;
  private driveOrbitPitchTarget = 0;
  private driveOrbitDistAddTarget = 0;
  private driveOrbitIdle = 0;
  private draggingOrbit = false;
  private activePointerId: number | null = null;
  private lastPtrX = 0;
  private lastPtrY = 0;
  private camShake = 0;
  private camPosCurrent = new THREE.Vector3(-56, 4.5, 92);
  private camLookCurrent = new THREE.Vector3(-56, 1.2, 80);
  private camYawCurrent = 0;
  private camPitchCurrent = 0.14;
  private camLagDist = 0;
  private camLateralOffset = 0;
  private camRollCurrent = 0;
  private camShiftKick = 0;
  private camLastGear = 1;
  private camPrevForwardSpeed = 0;
  private camAccelFiltered = 0;
  private camSmoothBaseY = 0;
  private camNeedsSnap = true;
  private camUpVec = new THREE.Vector3(0, 1, 0);
  private camRightVec = new THREE.Vector3(1, 0, 0);
  private camFwdVec = new THREE.Vector3(0, 0, -1);
  private titleAngle = 0.4;

  // Интерполяция между шагами физики и кадрами рендера (убирает микро-подёргивание)
  private prevBodyPos = new THREE.Vector3();
  private prevBodyQuat = new THREE.Quaternion();
  private interpPos = new THREE.Vector3();
  private interpQuat = new THREE.Quaternion();
  private hasPrevPhysics = false;

  // Метрики
  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private accumulator = 0;
  private hudTick = 0;
  private fpsSamples: number[] = [];
  private lastFrameMs = 16.6;
  private lastPhysicsMs = 0;
  private longTaskCount = 0;
  private lastLongTaskMs = 0;
  private errorLog: { time: string; message: string }[] = [];
  private longTaskObserver: PerformanceObserver | null = null;
  private destroyed = false;

  private tmpVec = new THREE.Vector3();
  private tmpForward = new THREE.Vector3();

  private onResizeBound: () => void;
  private onPtrDownBound: (e: PointerEvent) => void;
  private onPtrMoveBound: (e: PointerEvent) => void;
  private onPtrUpBound: (e: PointerEvent) => void;
  private onBlurBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onErrorBound: (e: ErrorEvent) => void;

  constructor(container: HTMLElement, initialSave: SaveState, callbacks: EngineCallbacks) {
    this.container = container;
    this.saveRef = initialSave;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = !isSoftwareGl && initialSave.graphics.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyPixelRatio();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      2600,
    );

    // Уличная PMREM-среда (небо, горизонт, земля) для реалистичных бликов ЛКП и стёкол
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 32, 16);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(0x3a6499) },
        uHorizon: { value: new THREE.Color(0x9ab0c8) },
        uGround: { value: new THREE.Color(0x323730) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.6, -0.65).normalize() },
      },
      vertexShader:
        'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uGround, uSunDir;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(uHorizon * 0.68, uGround, pow(clamp(-h, 0.0, 1.0), 0.4));
          float sun = pow(max(dot(normalize(vDir), uSunDir), 0.0), 72.0);
          col += vec3(1.0, 0.96, 0.88) * sun * 0.95;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const envDome = new THREE.Mesh(envGeo, envMat);
    envScene.add(envDome);
    this.envTexture = this.pmrem.fromScene(envScene, 0.03).texture;
    envGeo.dispose();
    envMat.dispose();
    this.scene.environment = this.envTexture;

    this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.cubeCamera = new THREE.CubeCamera(1.2, 600, this.cubeRenderTarget);
    this.scene.add(this.cubeCamera);

    // Студийный бокс для гаража
    this.studioScene = new THREE.Scene();
    this.studioScene.background = new THREE.Color(0x1f252e);
    this.studioScene.environment = this.envTexture;
    this.buildStudioBox();

    // Физика cannon-es с повышенной точностью решателя для плавных контактов
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -9.81, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    this.world.defaultContactMaterial.friction = 0.08;
    this.world.defaultContactMaterial.restitution = 0.02;
    (this.world.solver as CANNON.GSSolver).iterations = 10;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTextureBundle(initialSave.graphics.textureFilter, maxAniso);
    this.builtWorld = buildOpenWorld(this.world, this.textures, initialSave.graphics);
    this.scene.add(this.builtWorld.root);
    this.atmosphere = createAtmosphereRig(this.scene);
    this.skidmarks = new SkidmarkSystem(this.scene);
    this.input = new InputManager(initialSave.keyBindings);
    this.audio = new AudioEngine(initialSave.audio);

    // В игре активны воксельные стили (старый и гибридный прототип для AE86/R32; прошлые 3D-модели сохранены в carBuilder.ts)
    this.demoCarStyle = initialSave.graphics.carStyle === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel';
    const activeCar = CAR_MAP[initialSave.activeCarId];
    const progress = initialSave.cars[activeCar.id];
    const stats = computeEffectiveCarStats(activeCar, progress.researchedModules, progress.tuning);
    this.carMesh = buildCarMesh(activeCar, progress.visual, this.textures, this.demoCarStyle);
    this.carMesh.applyVisual(
      progress.visual,
      progress.tuning.rideHeight,
      progress.tuning.frontCamber,
      progress.tuning.rearCamber,
    );
    this.scene.add(this.carMesh.root);

    const startZone = WORLD_ZONES[0];
    this.physics = new VehiclePhysicsController(
      this.world,
      activeCar,
      stats,
      progress.tuning,
      initialSave.assists,
      [startZone.x, 0, startZone.z],
      startZone.spawnYaw,
    );

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Мониторинг Long Tasks
    try {
      if (typeof PerformanceObserver !== 'undefined') {
        this.longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            this.longTaskCount++;
            this.lastLongTaskMs = entry.duration;
          }
        });
        this.longTaskObserver.observe({ type: 'longtask', buffered: false });
      }
    } catch {
      // не все браузеры поддерживают longtask
    }

    this.onResizeBound = () => this.handleResize();
    this.onPtrDownBound = (e) => {
      this.audio.unlock();
      if (e.button !== 0 && e.button !== 2) return;
      if (
        this.mode === 'garage_studio' ||
        this.mode === 'garage_street' ||
        this.mode === 'playing' ||
        this.saveRef.cameraMode === 'orbit'
      ) {
        this.draggingOrbit = true;
        this.activePointerId = e.pointerId;
        this.lastPtrX = e.clientX;
        this.lastPtrY = e.clientY;
        try {
          this.renderer.domElement.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore if capture is unavailable
        }
        if (this.mode === 'playing') this.driveOrbitIdle = 0;
      }
    };
    this.onPtrMoveBound = (e) => {
      if (!this.draggingOrbit) return;
      if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
      // Ограничиваем разовый скачок указателя (потеря фокуса/мультитач), чтобы камера не дёргалась
      const dx = Math.max(-65, Math.min(65, e.clientX - this.lastPtrX));
      const dy = Math.max(-65, Math.min(65, e.clientY - this.lastPtrY));
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      if (this.mode === 'playing' && this.saveRef.cameraMode !== 'orbit') {
        const nextYaw = this.driveOrbitYawTarget - dx * 0.0068;
        this.driveOrbitYawTarget = Math.atan2(Math.sin(nextYaw), Math.cos(nextYaw));
        this.driveOrbitPitchTarget = Math.max(-0.10, Math.min(0.68, this.driveOrbitPitchTarget + dy * 0.0052));
        this.driveOrbitIdle = 0;
      } else {
        const nextYaw = this.orbitYawTarget - dx * 0.0072;
        this.orbitYawTarget = Math.atan2(Math.sin(nextYaw), Math.cos(nextYaw));
        this.orbitPitchTarget = Math.max(0.06, Math.min(1.1, this.orbitPitchTarget + dy * 0.0056));
      }
    };
    this.onPtrUpBound = (e) => {
      if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
      if (this.activePointerId !== null) {
        try {
          this.renderer.domElement.releasePointerCapture?.(this.activePointerId);
        } catch {
          // ignore
        }
      }
      this.draggingOrbit = false;
      this.activePointerId = null;
    };
    this.onBlurBound = () => {
      this.draggingOrbit = false;
      this.activePointerId = null;
    };
    this.onWheelBound = (e) => {
      if (this.mode === 'playing' && this.saveRef.cameraMode !== 'orbit') {
        this.driveOrbitDistAddTarget = Math.max(-1.8, Math.min(6.0, this.driveOrbitDistAddTarget + e.deltaY * 0.004));
        this.driveOrbitIdle = 0;
      } else if (
        this.mode === 'garage_studio' ||
        this.mode === 'garage_street' ||
        this.saveRef.cameraMode === 'orbit'
      ) {
        this.orbitDistTarget = Math.max(3.1, Math.min(11, this.orbitDistTarget + e.deltaY * 0.004));
      }
    };
    this.onErrorBound = (e) => {
      this.errorLog.unshift({
        time: new Date().toLocaleTimeString('ru-RU'),
        message: e.message || 'Ошибка выполнения',
      });
      if (this.errorLog.length > 20) this.errorLog.pop();
    };

    window.addEventListener('resize', this.onResizeBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPtrDownBound);
    window.addEventListener('pointermove', this.onPtrMoveBound);
    window.addEventListener('pointerup', this.onPtrUpBound);
    window.addEventListener('pointercancel', this.onPtrUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('error', this.onErrorBound);

    this.applyGraphics(initialSave.graphics);
    this.scheduleNextFrame();
  }

  private buildStudioBox(): void {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({ color: 0x2d343f, roughness: 0.42, metalness: 0.25 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.studioScene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.75, 48),
      new THREE.MeshBasicMaterial({ color: 0xf4b34a, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.studioScene.add(ring);

    const dome = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 9, 32, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x252c36, roughness: 0.88, side: THREE.BackSide }),
    );
    dome.position.y = 4.5;
    this.studioScene.add(dome);

    const key = new THREE.DirectionalLight(0xfff2dc, 2.3);
    key.position.set(6, 9, 7);
    key.castShadow = true;
    const rim = new THREE.DirectionalLight(0x88bfff, 1.1);
    rim.position.set(-7, 5, -6);
    const hemi = new THREE.HemisphereLight(0xdbe8ff, 0x303640, 0.8);
    this.studioScene.add(key, rim, hemi);

    // Световые панели на потолке бокса
    const panelMat = new THREE.MeshBasicMaterial({ color: 0xfff6e3 });
    [-3.5, 0, 3.5].forEach((px) => {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 7.5), panelMat);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(px, 6.2, 0);
      this.studioScene.add(strip);
    });
  }

  private applyPixelRatio(): void {
    const scale = isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio * this.saveRef.graphics.renderScale);
    this.renderer.setPixelRatio(Math.max(0.6, scale));
  }

  public syncSave(nextSave: SaveState): void {
    const prevCarId = this.saveRef.activeCarId;
    const prevGraphics = this.saveRef.graphics;
    this.saveRef = nextSave;

    this.input.setBindings(nextSave.keyBindings);
    this.audio.updateSettings(nextSave.audio);

    if (prevCarId !== nextSave.activeCarId) {
      this.swapActiveCar(nextSave.activeCarId);
    } else {
      const car = CAR_MAP[nextSave.activeCarId];
      const prog = nextSave.cars[car.id];
      const stats = computeEffectiveCarStats(car, prog.researchedModules, prog.tuning);
      this.physics.updateConfig(car, stats, prog.tuning, nextSave.assists);
      this.carMesh.applyVisual(
        prog.visual,
        prog.tuning.rideHeight,
        prog.tuning.frontCamber,
        prog.tuning.rearCamber,
      );
    }

    const desiredStyle: CarRenderStyle =
      nextSave.graphics.carStyle === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel';
    if (this.demoCarStyle !== desiredStyle) {
      this.setDemoCarStyle(desiredStyle);
    }

    if (JSON.stringify(prevGraphics) !== JSON.stringify(nextSave.graphics)) {
      this.applyGraphics(nextSave.graphics);
    }
  }

  private swapActiveCar(carId: string): void {
    const car = CAR_MAP[carId];
    const prog = this.saveRef.cars[carId];
    const stats = computeEffectiveCarStats(car, prog.researchedModules, prog.tuning);

    const oldPos: [number, number, number] = [
      this.physics.body.position.x,
      this.physics.body.position.y,
      this.physics.body.position.z,
    ];
    const e = new CANNON.Vec3();
    this.physics.body.quaternion.toEuler(e);

    const parent = this.carMesh.root.parent;
    parent?.remove(this.carMesh.root);
    this.carMesh.dispose();
    this.world.removeBody(this.physics.body);

    this.carMesh = buildCarMesh(car, prog.visual, this.textures, this.demoCarStyle);
    this.carMesh.applyVisual(
      prog.visual,
      prog.tuning.rideHeight,
      prog.tuning.frontCamber,
      prog.tuning.rearCamber,
    );
    this.applyCarEnvMap();
    (this.mode === 'garage_studio' ? this.studioScene : this.scene).add(this.carMesh.root);

    this.physics = new VehiclePhysicsController(
      this.world,
      car,
      stats,
      prog.tuning,
      this.saveRef.assists,
      [oldPos[0], Math.max(0, oldPos[1] - 0.8), oldPos[2]],
      e.y,
    );
    this.syncPrevPhysicsState();
  }

  private applyCarEnvMap(): void {
    if (this.saveRef.graphics.reflections === 'studio') {
      this.carMesh.setEnvMap(this.envTexture);
    } else {
      this.carMesh.setEnvMap(this.cubeRenderTarget.texture);
    }
  }

  public setDemoCarStyle(style: CarRenderStyle): void {
    const next: CarRenderStyle = style === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel';
    if (this.demoCarStyle === next) return;
    this.demoCarStyle = next;
    const car = CAR_MAP[this.saveRef.activeCarId];
    const prog = this.saveRef.cars[car.id];
    const parent = this.carMesh.root.parent;
    const prevPos = this.carMesh.root.position.clone();
    const prevQuat = this.carMesh.root.quaternion.clone();
    parent?.remove(this.carMesh.root);
    this.carMesh.dispose();

    this.carMesh = buildCarMesh(car, prog.visual, this.textures, this.demoCarStyle);
    this.carMesh.applyVisual(
      prog.visual,
      prog.tuning.rideHeight,
      prog.tuning.frontCamber,
      prog.tuning.rearCamber,
    );
    this.carMesh.root.position.copy(prevPos);
    this.carMesh.root.quaternion.copy(prevQuat);
    this.applyCarEnvMap();
    parent?.add(this.carMesh.root);
  }

  private syncPrevPhysicsState(): void {
    this.prevBodyPos.set(
      this.physics.body.position.x,
      this.physics.body.position.y,
      this.physics.body.position.z,
    );
    this.prevBodyQuat.set(
      this.physics.body.quaternion.x,
      this.physics.body.quaternion.y,
      this.physics.body.quaternion.z,
      this.physics.body.quaternion.w,
    );
    this.interpPos.copy(this.prevBodyPos);
    this.interpQuat.copy(this.prevBodyQuat);
    this.hasPrevPhysics = true;
  }

  public applyGraphics(g: SaveState['graphics']): void {
    this.applyPixelRatio();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    updateBundleFilter(this.textures, g.textureFilter, maxAniso);
    this.builtWorld.applyGraphics(g);

    const shadowsOn = !isSoftwareGl && g.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.atmosphere.sunLight.castShadow = shadowsOn;
    const sz =
      g.shadowQuality === 'ultra' ? 4096 : g.shadowQuality === 'high' ? 2048 : g.shadowQuality === 'medium' ? 1024 : 512;
    this.atmosphere.sunLight.shadow.mapSize.set(sz, sz);
    this.atmosphere.sunLight.shadow.map?.dispose();
    this.atmosphere.sunLight.shadow.map = null;

    if (g.reflections === 'studio') {
      this.carMesh.setEnvMap(this.envTexture);
    } else {
      this.carMesh.setEnvMap(this.cubeRenderTarget.texture);
    }
    // Никогда не обрезаем сферу скайбокса (радиус 1800 м) и диск солнца (1500 м)
    this.camera.far = Math.max(2600, g.drawDistance * 2.4);
    this.camera.updateProjectionMatrix();
  }

  public setMode(nextMode: EngineMode): void {
    const prev = this.mode;
    this.mode = nextMode;
    this.audio.unlock();

    if (nextMode === 'garage_studio' && prev !== 'garage_studio') {
      this.scene.remove(this.carMesh.root);
      this.studioScene.add(this.carMesh.root);
      this.carMesh.root.position.set(0, 0, 0);
      this.carMesh.root.rotation.set(0, 0.35, 0);
      this.orbitYaw = 0.7;
      this.orbitPitch = 0.24;
      this.orbitDist = 5.2;
      this.orbitYawTarget = 0.7;
      this.orbitPitchTarget = 0.24;
      this.orbitDistTarget = 5.2;
    } else if (prev === 'garage_studio' && nextMode !== 'garage_studio') {
      this.studioScene.remove(this.carMesh.root);
      this.scene.add(this.carMesh.root);
      this.camNeedsSnap = true;
    } else if (prev === 'title' && nextMode === 'playing') {
      this.camNeedsSnap = true;
    }
  }

  public setDebugOpen(open: boolean): void {
    this.debugOpen = open;
  }

  public teleportToZone(zoneId: string): void {
    const z = WORLD_ZONES.find((w) => w.id === zoneId);
    if (!z) return;
    this.physics.teleport(z.x, z.z, z.spawnYaw);
    this.syncPrevPhysicsState();
    this.camNeedsSnap = true;
    this.camLagDist = 0;
    this.camLateralOffset = 0;
    this.camRollCurrent = 0;
    this.camShiftKick = 0;
    this.camPrevForwardSpeed = 0;
    this.camAccelFiltered = 0;
    this.camLastGear = 1;
    this.driveOrbitYaw = 0;
    this.driveOrbitPitch = 0;
    this.driveOrbitYawTarget = 0;
    this.driveOrbitPitchTarget = 0;
    this.driftBankMoney = 0;
    this.driftBankXp = 0;
    this.driftActive = false;
    this.driftCombo = 1;
    this.pushNotice(`Телепорт: ${z.name}`, 'activity');
  }

  public resetVehicle(): void {
    this.physics.resetUpright();
    this.syncPrevPhysicsState();
    this.camNeedsSnap = true;
    this.physics.visualDamage = 0;
    this.carMesh.setVisualDamage(0);
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
  }

  public cycleCamera(): void {
    const modes: CameraMode[] = ['chase_drift', 'chase_rigid', 'hood', 'bumper', 'orbit'];
    const idx = modes.indexOf(this.saveRef.cameraMode);
    const next = modes[(idx + 1) % modes.length];
    this.camNeedsSnap = true;
    this.callbacks.onSavePatch({ cameraMode: next });
  }

  public pushNotice(text: string, kind: VehicleTelemetry['lastRewardKind']): void {
    this.lastRewardText = text;
    this.lastRewardKind = kind;
    this.lastRewardTs = performance.now();
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    const dt = Math.min(rawDt, 0.05);
    this.lastTime = now;
    this.lastFrameMs = rawDt * 1000;
    this.elapsed += dt;

    this.fpsSamples.push(1 / Math.max(0.004, rawDt));
    if (this.fpsSamples.length > 24) this.fpsSamples.shift();

    const { control, actions } = this.input.poll(
      this.saveRef.gamepadManualTransmission,
      this.saveRef.gamepadClutchAxis,
    );

    if (actions.debug) this.callbacks.onToggleDebug();
    if (actions.mute) {
      this.callbacks.onSavePatch({ audio: { ...this.saveRef.audio, muted: !this.saveRef.audio.muted } });
    }
    if (this.mode === 'playing') {
      if (actions.pause) this.callbacks.onTogglePause();
      if (actions.camera) this.cycleCamera();
      if (actions.lights) this.toggleHeadlights();
      if (actions.reset) this.resetVehicle();
      if (actions.tuning) this.callbacks.onOpenTuning();
      if (actions.techTree) this.callbacks.onOpenTechTree();
    }

    const activeCar = CAR_MAP[this.saveRef.activeCarId];
    const isRaining = this.saveRef.weather === 'rain';

    // === ШАГ ФИЗИКИ ===
    const prevImpact = this.physics.lastCollisionForce;
    const fixed = 1 / 120;
    if (this.mode === 'playing') {
      const t0 = performance.now();
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= fixed && steps < 6) {
        this.prevBodyPos.set(
          this.physics.body.position.x,
          this.physics.body.position.y,
          this.physics.body.position.z,
        );
        this.prevBodyQuat.set(
          this.physics.body.quaternion.x,
          this.physics.body.quaternion.y,
          this.physics.body.quaternion.z,
          this.physics.body.quaternion.w,
        );
        this.hasPrevPhysics = true;
        this.physics.step(fixed, control, isRaining);
        this.world.step(fixed);
        this.accumulator -= fixed;
        steps++;
      }
      // Ограничиваем остаток аккумулятора, чтобы alpha не залипал на 1.0 после пика кадра
      if (this.accumulator >= fixed) {
        this.accumulator = 0;
      }
      this.lastPhysicsMs = performance.now() - t0;

      if (this.physics.lastCollisionForce > prevImpact + 1.5) {
        this.camShake = Math.min(1.0, this.physics.lastCollisionForce * 0.085);
        this.audio.playImpact(this.physics.lastCollisionForce);
        this.carMesh.setVisualDamage(this.physics.visualDamage);
        // Сильный удар сжигает текущий дрифт-банк
        if (this.driftActive && this.physics.lastCollisionForce > 5.0 && this.driftBankMoney > 10) {
          this.driftBankMoney = 0;
          this.driftBankXp = 0;
          this.driftCombo = 1;
          this.driftActive = false;
          this.pushNotice('Сгорело: столкновение!', 'burn');
          this.audio.playChime(false);
        }
      }

      this.updateEconomyAndActivities(dt, control, activeCar.earningsMultiplier);
    }

    // === СИНХРОНИЗАЦИЯ МЕША МАШИНЫ (с интерполяцией между подшагами физики) ===
    const alpha = this.mode === 'playing' && this.hasPrevPhysics
      ? Math.min(1, Math.max(0, this.accumulator / fixed))
      : 1;
    const curPos = this.tmpVec.set(
      this.physics.body.position.x,
      this.physics.body.position.y,
      this.physics.body.position.z,
    );
    if (this.mode === 'playing' && this.hasPrevPhysics) {
      this.interpPos.lerpVectors(this.prevBodyPos, curPos, alpha);
      this.interpQuat.set(
        this.physics.body.quaternion.x,
        this.physics.body.quaternion.y,
        this.physics.body.quaternion.z,
        this.physics.body.quaternion.w,
      );
      this.interpQuat.slerpQuaternions(this.prevBodyQuat, this.interpQuat, alpha);
    } else {
      this.interpPos.copy(curPos);
      this.interpQuat.set(
        this.physics.body.quaternion.x,
        this.physics.body.quaternion.y,
        this.physics.body.quaternion.z,
        this.physics.body.quaternion.w,
      );
    }
    const carPos = this.interpPos;

    const activeProg = this.saveRef.cars[activeCar.id];
    const effRideH = this.physics.stats.unlockedSliders.has('rideHeight')
      ? activeProg.tuning.rideHeight
      : 0;
    const isDriving = this.mode === 'playing';
    this.carMesh.bodyGroup.position.y = isDriving ? 0 : effRideH * 0.55;

    if (this.mode !== 'garage_studio') {
      // Точное равновесие пружины конкретной машины минус высота слоя покрытия (0.008 м)
      const staticBodyOffset = this.physics.getStaticBodyOffset();
      this.carMesh.root.position.set(
        carPos.x,
        carPos.y - (activeCar.wheelRadiusM + staticBodyOffset - 0.008),
        carPos.z,
      );
      this.carMesh.root.quaternion.copy(this.interpQuat);
      this.carMesh.updateSuspensionVisuals(
        this.physics.wheelOffsetY,
        this.physics.wheelSteerRad,
        this.physics.wheelRotation,
      );
    } else {
      this.carMesh.updateSuspensionVisuals([0, 0, 0, 0], 0.16, [0, 0, 0, 0]);
    }

    const isNightish = this.saveRef.timeOfDay === 'night';
    const hlOn = this.headlightsOn || isNightish;
    this.carMesh.headlightMat.emissiveIntensity = hlOn ? 1.8 : 0.25;
    this.carMesh.headlightSpotL.intensity = hlOn ? 22 : 0;
    this.carMesh.headlightSpotR.intensity = hlOn ? 22 : 0;
    this.carMesh.brakeLightsMat.emissiveIntensity =
      control.brake > 0.1 || control.handbrake ? 2.1 : hlOn ? 0.65 : 0.16;
    this.carMesh.updateFeatures?.(dt, hlOn, isRaining, this.physics.getSpeedKmh());

    // Следы от шин (ТОЛЬКО при торможении или езде вне асфальта/грунта)
    if (this.mode === 'playing' && this.physics.getSpeedKmh() > 14) {
      const e = new CANNON.Vec3();
      this.physics.body.quaternion.toEuler(e);
      for (let i = 2; i < 4; i++) {
        if (!this.physics.wheelGrounded[i]) continue;
        const surfId = this.physics.wheelSurface[i];
        const surf = SURFACES[surfId];
        const slip = this.physics.wheelSlipAngleDeg[i];
        const shouldMark = control.brake > 0.2 || control.handbrake || slip >= 22 || surf.isOffroadOrSpecial;
        if (shouldMark) {
          const lx = (i % 2 === 0 ? -1 : 1) * activeCar.trackWidthM * 0.5;
          const lz = activeCar.wheelbaseM * 0.5;
          const wp = new THREE.Vector3(lx, 0, lz).applyQuaternion(this.carMesh.root.quaternion).add(carPos);
          this.skidmarks.addMark(wp.x, groundHeightAt(wp.x, wp.z), wp.z, e.y, surf.skidColor, activeCar.wheelWidthM + 0.08);
        }
      }
    }

    // Граница мира (красные полосы при приближении)
    const borderRatio = this.builtWorld.updateBorder(carPos.x, carPos.z, this.elapsed);

    // Вращение колец активностей
    for (const ar of this.builtWorld.activityRings) {
      ar.mesh.scale.setScalar(1 + Math.sin(this.elapsed * 2.2) * 0.04);
    }

    // Атмосфера и тени
    this.atmosphere.update(
      dt,
      carPos,
      this.saveRef.timeOfDay,
      this.saveRef.dayCycleAuto,
      this.saveRef.weather,
      this.saveRef.graphics,
      this.builtWorld.nightLights,
    );

    // Динамические отражения на кузове: только когда машина медленно катится/стоит,
    // чтобы 6-проходный CubeCamera.update не вызывал периодические рывки на скорости
    if (
      !isSoftwareGl &&
      this.mode !== 'garage_studio' &&
      this.saveRef.graphics.reflections !== 'studio' &&
      (this.mode !== 'playing' || this.physics.getSpeedKmh() < 6)
    ) {
      this.cubeFrameCounter++;
      const interval = this.saveRef.graphics.reflections === 'dynamic_high' ? 20 : 40;
      if (this.cubeFrameCounter % interval === 0) {
        this.carMesh.root.visible = false;
        this.cubeCamera.position.set(carPos.x, carPos.y + 1.1, carPos.z);
        this.cubeCamera.update(this.renderer, this.scene);
        this.carMesh.root.visible = true;
      }
    }

    // === КАМЕРА ===
    this.updateCamera(dt, carPos);

    // === ЗВУК ===
    const rearSlip = Math.max(this.physics.wheelSlipAngleDeg[2], this.physics.wheelSlipAngleDeg[3]);
    const surfSqueal = Math.max(
      SURFACES[this.physics.wheelSurface[2]].tireSqueal,
      SURFACES[this.physics.wheelSurface[3]].tireSqueal,
    );
    this.audio.updateFrame(
      this.physics.rpm,
      this.physics.stats.redlineRpm,
      control.throttle,
      rearSlip,
      surfSqueal,
      this.mode !== 'playing',
    );

    // === РЕНДЕР ===
    const activeScene = this.mode === 'garage_studio' ? this.studioScene : this.scene;
    this.renderer.render(activeScene, this.camera);

    // === СНИМОК ТЕЛЕМЕТРИИ В REACT (троттлим до ~12 Гц, не каждый кадр) ===
    this.hudTick += dt;
    const minInterval = this.debugOpen ? 0.08 : 0.1;
    if (this.hudTick >= minInterval) {
      this.hudTick = 0;
      this.emitTelemetry(control, borderRatio);
    }

    this.scheduleNextFrame();
  }

  private updateEconomyAndActivities(dt: number, control: { brake: number; handbrake: boolean }, carMult: number): void {
    const speedKmh = this.physics.getSpeedKmh();
    const angle = this.physics.getDriftAngleDeg();
    const levelMult = 1 + (this.saveRef.playerLevel - 1) * 0.05;

    // 1. Заработок просто за езду (начинается с 20 км/ч, растёт со скоростью)
    if (speedKmh >= 20) {
      const norm = Math.min(3.5, Math.pow((speedKmh - 15) / 55, 1.35));
      this.speedPayAccum += dt * (4 + norm * 16) * carMult * levelMult;
      this.speedXpAccum += dt * (1.2 + norm * 4.5) * carMult;
      if (this.speedPayAccum >= 25) {
        const m = Math.floor(this.speedPayAccum);
        const x = Math.floor(this.speedXpAccum);
        this.speedPayAccum -= m;
        this.speedXpAccum -= x;
        this.callbacks.onReward(m, Math.max(1, x), 'speed');
      }
    }

    // 2. Дрифт-система с комбо и риском сгорания (оплата только от 25°)
    const inDrift = speedKmh >= 20 && angle >= 25 && angle <= 112;
    if (inDrift) {
      this.driftActive = true;
      this.driftIdleTimer = 0;
      this.driftPeakAngle = Math.max(this.driftPeakAngle, angle);
      // Определение перекладки (смена знака локальной боковой скорости)
      const rightAxis = this.tmpForward.set(1, 0, 0).applyQuaternion(this.carMesh.root.quaternion);
      const localLatSpeed =
        this.physics.body.velocity.x * rightAxis.x +
        this.physics.body.velocity.y * rightAxis.y +
        this.physics.body.velocity.z * rightAxis.z;
      const latSign = Math.abs(localLatSpeed) > 1.0 ? Math.sign(localLatSpeed) : 0;
      if (this.driftLastSide !== 0 && latSign !== 0 && latSign !== this.driftLastSide && angle >= 25) {
        this.driftCombo = Math.min(10, Number((this.driftCombo + 0.5).toFixed(1)));
      }
      this.driftLastSide = latSign || this.driftLastSide;

      const rate = (angle * 0.45 + speedKmh * 0.25) * this.driftCombo * carMult * levelMult;
      this.driftBankMoney += dt * rate * 1.45;
      this.driftBankXp += dt * rate * 0.42;
    } else if (this.driftActive) {
      if (angle > 115 && speedKmh > 12) {
        // Разворот >115° сжигает связку
        this.driftBankMoney = 0;
        this.driftBankXp = 0;
        this.driftCombo = 1;
        this.driftActive = false;
        this.driftLastSide = 0;
        this.pushNotice('Сгорело: разворот!', 'burn');
        this.audio.playChime(false);
      } else {
        this.driftIdleTimer += dt;
        if (this.driftIdleTimer >= 1.6) {
          const rewardM = Math.round(this.driftBankMoney);
          const rewardX = Math.max(1, Math.round(this.driftBankXp));
          if (rewardM >= 10) {
            this.callbacks.onReward(rewardM, rewardX, 'drift');
            this.pushNotice(`ДРИФТ x${this.driftCombo.toFixed(1)}: +${rewardM} ¥  +${rewardX} XP`, 'drift');
            this.audio.playChime(true);
          }
          this.driftBankMoney = 0;
          this.driftBankXp = 0;
          this.driftCombo = 1;
          this.driftActive = false;
          this.driftIdleTimer = 0;
          this.driftLastSide = 0;
        }
      }
    }

    // 3. Проверка активностей (радары, дрифт-зоны, трамплины, секреты)
    const px = this.physics.body.position.x;
    const pz = this.physics.body.position.z;
    for (const act of WORLD_ACTIVITIES) {
      const cd = (this.activityCooldown.get(act.id) ?? 0) - dt;
      if (cd > 0) {
        this.activityCooldown.set(act.id, cd);
        continue;
      }
      const dist = Math.hypot(px - act.x, pz - act.z);
      if (dist > act.radius) continue;

      if (act.kind === 'secret') {
        const already = this.saveRef.activities[act.id]?.discovered;
        if (!already) {
          this.callbacks.onReward(act.rewardMoney, act.rewardXp, 'activity', act.id, 1);
          this.pushNotice(`${act.name}: +${act.rewardMoney} ¥`, 'activity');
          this.audio.playChime(true);
        }
        this.activityCooldown.set(act.id, 15);
      } else if (act.kind === 'speed_trap' && speedKmh >= act.targetValue) {
        this.callbacks.onReward(act.rewardMoney, act.rewardXp, 'activity', act.id, Math.round(speedKmh));
        this.pushNotice(`${act.name} (${Math.round(speedKmh)} км/ч): +${act.rewardMoney} ¥`, 'activity');
        this.audio.playChime(true);
        this.activityCooldown.set(act.id, 12);
      } else if (act.kind === 'drift_zone' && inDrift && angle >= 25) {
        this.callbacks.onReward(act.rewardMoney, act.rewardXp, 'activity', act.id, Math.round(this.driftBankMoney));
        this.pushNotice(`${act.name}: +${act.rewardMoney} ¥`, 'activity');
        this.audio.playChime(true);
        this.activityCooldown.set(act.id, 14);
      } else if (act.kind === 'jump' && this.physics.body.position.y > groundHeightAt(px, pz) + 1.8) {
        this.callbacks.onReward(act.rewardMoney, act.rewardXp, 'activity', act.id, Math.round(speedKmh));
        this.pushNotice(`${act.name}: +${act.rewardMoney} ¥`, 'activity');
        this.audio.playChime(true);
        this.activityCooldown.set(act.id, 10);
      }
    }
    void control;
  }

  private updateCamera(dt: number, carPos: THREE.Vector3): void {
    const safeDt = Math.max(0.004, Math.min(0.05, dt));
    this.camShake = Math.max(0, this.camShake - safeDt * 2.8);
    this.camShiftKick = Math.max(0, this.camShiftKick - safeDt * 5.2);

    // Сброс крена для не-преследующих камер
    if (this.mode !== 'playing' || (this.saveRef.cameraMode !== 'chase_drift' && this.saveRef.cameraMode !== 'chase_rigid')) {
      this.camera.up.set(0, 1, 0);
      this.camRollCurrent = 0;
    }

    if (this.mode === 'title') {
      this.titleAngle += safeDt * 0.22;
      const r = 7.4;
      const tx = carPos.x + Math.sin(this.titleAngle) * r;
      const tz = carPos.z + Math.cos(this.titleAngle) * r;
      this.camera.position.set(tx, carPos.y + 1.95, tz);
      this.camera.lookAt(carPos.x, carPos.y + 0.72, carPos.z);
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.mode === 'garage_studio') {
      const oDiff = Math.atan2(Math.sin(this.orbitYawTarget - this.orbitYaw), Math.cos(this.orbitYawTarget - this.orbitYaw));
      this.orbitYaw += oDiff * (1 - Math.exp(-16 * safeDt));
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.orbitPitchTarget, 16, safeDt);
      this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.orbitDistTarget, 14, safeDt);
      const cx = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = Math.sin(this.orbitPitch) * this.orbitDist + 0.8;
      const cz = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 0.72, 0);
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.mode === 'garage_street' || this.saveRef.cameraMode === 'orbit') {
      const oDiff = Math.atan2(Math.sin(this.orbitYawTarget - this.orbitYaw), Math.cos(this.orbitYawTarget - this.orbitYaw));
      this.orbitYaw += oDiff * (1 - Math.exp(-16 * safeDt));
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.orbitPitchTarget, 16, safeDt);
      this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.orbitDistTarget, 14, safeDt);
      const cx = carPos.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cz = carPos.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = Math.max(groundHeightAt(cx, cz) + 0.7, carPos.y + Math.sin(this.orbitPitch) * this.orbitDist + 0.72);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(carPos.x, carPos.y + 0.75, carPos.z);
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Векторы кузова и физические скорости для инерционной камеры
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.carMesh.root.quaternion);
    this.tmpForward.y = 0;
    if (this.tmpForward.lengthSq() > 0.0001) this.tmpForward.normalize();
    else this.tmpForward.set(0, 0, -1);
    this.camRightVec.set(-this.tmpForward.z, 0, this.tmpForward.x);

    const velX = this.physics.body.velocity.x;
    const velZ = this.physics.body.velocity.z;
    const forwardSpeed = velX * this.tmpForward.x + velZ * this.tmpForward.z;
    const lateralSpeed = velX * this.camRightVec.x + velZ * this.camRightVec.z;
    const speedKmh = this.physics.getSpeedKmh();
    const rawAccel = (forwardSpeed - this.camPrevForwardSpeed) / safeDt;
    const clampedAccel = Math.max(-16, Math.min(16, rawAccel));
    this.camPrevForwardSpeed = forwardSpeed;
    // Фильтруем продольное ускорение, чтобы дискретные 1/2 подшага физики не дёргали дистанцию и FOV
    this.camAccelFiltered = THREE.MathUtils.damp(this.camAccelFiltered, clampedAccel, 6.2, safeDt);
    const longAccel = this.camAccelFiltered;

    // Лёгкий толчок камеры при переключении передачи вверх под газом
    if (this.physics.gear > this.camLastGear && this.physics.gear >= 2 && forwardSpeed > 4) {
      this.camShiftKick = 1.0;
    }
    this.camLastGear = this.physics.gear;

    // Вибрация только на реально неровном покрытии или от удара (без паразитной дрожи на ровном асфальте)
    const rearSurf = SURFACES[this.physics.wheelSurface[2]];
    const roadBuzz =
      speedKmh > 25 && rearSurf.bumpiness > 0.08
        ? Math.min(1, (speedKmh - 25) / 140) * rearSurf.bumpiness * 0.014
        : 0;
    const t = this.elapsed;
    const vibX = (Math.sin(t * 19.3) * 0.6 + Math.sin(t * 31.1) * 0.4) * (roadBuzz + this.camShake * 0.06);
    const vibY = (Math.sin(t * 23.7 + 1.1) * 0.65 + Math.cos(t * 37.3) * 0.35) * (roadBuzz * 1.1 + this.camShake * 0.05);

    if (this.saveRef.cameraMode === 'hood') {
      const targetFov = Math.min(86, 58 + Math.pow(Math.min(1, speedKmh / 210), 1.1) * 24 + Math.max(0, longAccel) * 0.25);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, safeDt);
      this.camera.updateProjectionMatrix();
      const hp = this.tmpForward.clone().multiplyScalar(0.38).add(carPos);
      this.camera.position.set(hp.x + vibX * 0.5, hp.y + 1.04 + vibY * 0.5, hp.z);
      this.camera.lookAt(hp.x + this.tmpForward.x * 18, hp.y + 0.88 + vibY * 0.3, hp.z + this.tmpForward.z * 18);
      return;
    }

    if (this.saveRef.cameraMode === 'bumper') {
      const targetFov = Math.min(88, 60 + Math.pow(Math.min(1, speedKmh / 200), 1.05) * 24 + Math.max(0, longAccel) * 0.28);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, safeDt);
      this.camera.updateProjectionMatrix();
      const bp = this.tmpForward.clone().multiplyScalar(1.88).add(carPos);
      this.camera.position.set(bp.x + vibX * 0.65, bp.y + 0.36 + vibY * 0.65, bp.z);
      this.camera.lookAt(bp.x + this.tmpForward.x * 20, bp.y + 0.34, bp.z + this.tmpForward.z * 20);
      return;
    }

    // === ПРЕСЛЕДУЮЩАЯ КАМЕРА В СТИЛЕ FORZA HORIZON 4 / NEED FOR SPEED ===
    const smoothstep = (e0: number, e1: number, x: number) => {
      const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return u * u * (3 - 2 * u);
    };
    const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

    if (!this.draggingOrbit && speedKmh > 10) {
      this.driveOrbitIdle += safeDt;
      if (this.driveOrbitIdle > 1.9) {
        // Возврат ручного обзора строго по кратчайшей дуге (без раскрутки на 360°)
        const backDiff = wrapAngle(-this.driveOrbitYawTarget);
        this.driveOrbitYawTarget = wrapAngle(this.driveOrbitYawTarget + backDiff * (1 - Math.exp(-3.1 * safeDt)));
        this.driveOrbitPitchTarget = THREE.MathUtils.damp(this.driveOrbitPitchTarget, 0, 2.6, safeDt);
      }
    }

    // Плавно подтягиваем пользовательский обзор к цели — убирает рывки от дискретных событий мыши
    const orbitYawDiff = wrapAngle(this.driveOrbitYawTarget - this.driveOrbitYaw);
    this.driveOrbitYaw = wrapAngle(this.driveOrbitYaw + orbitYawDiff * (1 - Math.exp(-16 * safeDt)));
    this.driveOrbitPitch = THREE.MathUtils.damp(this.driveOrbitPitch, this.driveOrbitPitchTarget, 16, safeDt);
    this.driveOrbitDistAdd = THREE.MathUtils.damp(this.driveOrbitDistAdd, this.driveOrbitDistAddTarget, 12, safeDt);

    const orbitActive = smoothstep(0.08, 0.85, Math.abs(this.driveOrbitYaw));
    const isDriftCam = this.saveRef.cameraMode === 'chase_drift';
    const carLen = this.physics.car.lengthM;

    // 1. Угловое следование без векторного lerp через 0 (устраняет 180°/360° срывы в глубоком заносе!)
    const carBehindYaw = Math.atan2(-this.tmpForward.x, -this.tmpForward.z);
    const velLen = Math.hypot(velX, velZ);
    let velLead = 0;
    if (forwardSpeed > 2.8 && velLen > 1.5) {
      const velBehindYaw = Math.atan2(-velX, -velZ);
      const rawVelDelta = wrapAngle(velBehindYaw - carBehindYaw);
      const speedWeight = smoothstep(2.8, 13.5, forwardSpeed);
      // В развороте/слишком глубоком угле заноса (>53°..100°) мягко гасим увод по скорости
      const slipWeight = 1 - smoothstep(0.92, 1.75, Math.abs(rawVelDelta));
      const maxYawLead = isDriftCam ? 0.52 : 0.16;
      const desiredLead = rawVelDelta * (isDriftCam ? 0.56 : 0.22);
      velLead = Math.max(-maxYawLead, Math.min(maxYawLead, desiredLead)) * speedWeight * slipWeight;
    }
    const targetBaseYaw = carBehindYaw + velLead;
    const targetYaw = targetBaseYaw + this.driveOrbitYaw;

    // Низкая посадка как в FH4 / NFS (8–10° вместо высокого дрона)
    const basePitch = isDriftCam ? 0.145 : 0.118;
    const targetPitch = Math.max(-0.04, Math.min(0.68, basePitch + this.driveOrbitPitch));

    // 2. Инерционная пружина дистанции (отъезд на разгоне/переключении, сжатие на торможении)
    const targetLag = Math.max(-0.34, Math.min(0.58, longAccel * 0.052)) + this.camShiftKick * 0.24;
    this.camLagDist = THREE.MathUtils.damp(this.camLagDist, targetLag, 5.8, safeDt);

    // 3. Боковой сдвиг и крен мягко гаснут при ручном вращении мыши (без щелчков)
    const autoWeight = 1 - orbitActive;
    const targetLat = forwardSpeed > 3
      ? Math.max(-0.68, Math.min(0.68, -lateralSpeed * (isDriftCam ? 0.068 : 0.022))) * autoWeight
      : 0;
    this.camLateralOffset = THREE.MathUtils.damp(this.camLateralOffset, targetLat, 4.8, safeDt);

    const targetRoll = forwardSpeed > 4
      ? Math.max(-0.036, Math.min(0.036, -lateralSpeed * (isDriftCam ? 0.0032 : 0.0014))) * autoWeight
      : 0;
    this.camRollCurrent = THREE.MathUtils.damp(this.camRollCurrent, targetRoll, 5.4, safeDt);

    // 4. Динамический FOV
    const baseFov = isDriftCam ? 54 : 56;
    const speedFovAdd = Math.pow(Math.min(1, speedKmh / 215), 1.12) * (isDriftCam ? 22 : 18);
    const accelFovAdd = Math.max(0, longAccel) * 0.34 + this.camShiftKick * 2.2;
    const targetFov = Math.min(82, baseFov + speedFovAdd + accelFovAdd);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.8, safeDt);
    this.camera.updateProjectionMatrix();

    // Кратчайший угловой поворот камеры без рывков на больших dt
    const yawDamp = this.draggingOrbit ? 16 : isDriftCam ? 5.8 + Math.min(2.2, speedKmh / 85) : 13.0;
    if (this.camNeedsSnap) {
      this.camYawCurrent = targetYaw;
      this.camPitchCurrent = targetPitch;
    } else {
      const yawDiff = wrapAngle(targetYaw - this.camYawCurrent);
      this.camYawCurrent = wrapAngle(this.camYawCurrent + yawDiff * (1 - Math.exp(-yawDamp * safeDt)));
      this.camPitchCurrent = THREE.MathUtils.damp(this.camPitchCurrent, targetPitch, this.draggingOrbit ? 15 : 6.5, safeDt);
    }

    const baseDist = carLen * (isDriftCam ? 1.24 : 1.12);
    const speedPull = Math.min(0.72, speedKmh * 0.0044);
    const dist = Math.max(2.9, Math.min(11.5, baseDist + speedPull + this.camLagDist + this.driveOrbitDistAdd));
    const horizDist = Math.cos(this.camPitchCurrent) * dist;

    const behindX = Math.sin(this.camYawCurrent);
    const behindZ = Math.cos(this.camYawCurrent);
    const sideX = Math.cos(this.camYawCurrent);
    const sideZ = -Math.sin(this.camYawCurrent);

    const desiredPosX = carPos.x + behindX * horizDist + sideX * this.camLateralOffset;
    const desiredPosZ = carPos.z + behindZ * horizDist + sideZ * this.camLateralOffset;
    const groundUnderCam = groundHeightAt(desiredPosX, desiredPosZ);

    if (this.camNeedsSnap) {
      this.camSmoothBaseY = carPos.y;
    } else {
      this.camSmoothBaseY = THREE.MathUtils.damp(this.camSmoothBaseY, carPos.y, 11, safeDt);
    }
    const desiredPosY = Math.max(
      groundUnderCam + 0.62,
      this.camSmoothBaseY + Math.sin(this.camPitchCurrent) * dist + 0.72,
    );
    this.camPosCurrent.set(desiredPosX, desiredPosY, desiredPosZ);

    // Плавный lookAhead без скачка на |driveOrbitYaw| === 0.35
    const baseLookAhead = (isDriftCam ? 2.6 : 3.2) + Math.min(3.2, speedKmh * 0.024);
    const lookAhead = THREE.MathUtils.lerp(baseLookAhead, 0.25, orbitActive);
    const lookDirX = -behindX;
    const lookDirZ = -behindZ;
    const lookX = carPos.x + THREE.MathUtils.lerp(this.tmpForward.x, lookDirX, 0.35) * lookAhead;
    const lookY = this.camSmoothBaseY + 0.76 - this.camShiftKick * 0.04;
    const lookZ = carPos.z + THREE.MathUtils.lerp(this.tmpForward.z, lookDirZ, 0.35) * lookAhead;
    this.camLookCurrent.set(lookX, lookY, lookZ);
    if (this.camNeedsSnap) {
      this.camNeedsSnap = false;
    }

    this.camFwdVec.subVectors(this.camLookCurrent, this.camPosCurrent);
    if (this.camFwdVec.lengthSq() > 0.0001) this.camFwdVec.normalize();
    else this.camFwdVec.set(0, 0, -1);
    this.camUpVec.set(0, 1, 0).applyAxisAngle(this.camFwdVec, this.camRollCurrent);
    this.camera.up.copy(this.camUpVec);

    this.camera.position.set(
      this.camPosCurrent.x + vibX,
      this.camPosCurrent.y + vibY,
      this.camPosCurrent.z + vibX * 0.4,
    );
    this.camera.lookAt(this.camLookCurrent);
  }

  private emitTelemetry(control: { throttle: number; brake: number; steer: number; clutch: number; handbrake: boolean; nos: boolean; manualActive: boolean }, borderRatio: number): void {
    const px = this.physics.body.position.x;
    const pz = this.physics.body.position.z;
    let nearbyZone: WorldZone | null = null;
    for (const z of WORLD_ZONES) {
      if (Math.hypot(px - z.x, pz - z.z) <= z.radius) {
        nearbyZone = z;
        break;
      }
    }

    const e = new CANNON.Vec3();
    this.physics.body.quaternion.toEuler(e);
    const part = this.physics.getPartialTelemetry();

    const vehicle: VehicleTelemetry = {
      ...part,
      throttle: control.throttle,
      brake: control.brake,
      steer: control.steer,
      clutch: control.clutch,
      handbrake: control.handbrake,
      nosActive: this.physics.stats.hasNos && control.nos && this.physics.nosAmount > 0.04,
      manualActive: control.manualActive,
      isDrifting: this.driftActive && this.driftIdleTimer < 0.25,
      driftBankMoney: Math.round(this.driftBankMoney),
      driftBankXp: Math.round(this.driftBankXp),
      driftCombo: this.driftCombo,
      driftTimerRatio: this.driftActive ? Math.max(0, 1 - this.driftIdleTimer / 1.6) : 0,
      driftRisk: this.driftActive ? Math.min(1, part.driftAngleDeg / 115) : 0,
      speedIncomeActive: part.speedKmh >= 20,
      nearBorderRatio: borderRatio,
      wheels: this.physics.buildWheelTelemetry(),
      pos: [px, this.physics.body.position.y, pz],
      yawDeg: Math.round((e.y * 180) / Math.PI),
      pitchDeg: Math.round((e.x * 180) / Math.PI),
      rollDeg: Math.round((e.z * 180) / Math.PI),
      hpCurrent: this.physics.stats.hp,
      headlightsOn: this.headlightsOn,
      nearbyZone,
      lastRewardText: performance.now() - this.lastRewardTs < 2800 ? this.lastRewardText : null,
      lastRewardKind: this.lastRewardKind,
      lastRewardTs: this.lastRewardTs,
    };

    const avgFps =
      this.fpsSamples.length > 0
        ? Math.round(this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length)
        : 0;
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
    const info = this.renderer.info;

    const perf: PerfTelemetry = {
      fps: avgFps,
      frameTimeMs: Number(this.lastFrameMs.toFixed(1)),
      physicsStepMs: Number(this.lastPhysicsMs.toFixed(2)),
      longTaskCount: this.longTaskCount,
      lastLongTaskMs: Number(this.lastLongTaskMs.toFixed(1)),
      jsHeapMb: mem ? Number((mem.usedJSHeapSize / 1048576).toFixed(1)) : null,
      jsHeapLimitMb: mem ? Number((mem.jsHeapSizeLimit / 1048576).toFixed(0)) : null,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      physicsBodies: this.world.bodies.length,
      localStorageKb: getLocalStorageSizeKb(),
      isSoftwareGl,
      gamepadConnected: this.input.gamepadConnected,
      gamepadName: this.input.gamepadName,
      audioState: this.audio.getState(),
      multiplayerStatus: 'отложено (Шаг 19)',
      errors: this.errorLog,
    };

    this.callbacks.onTelemetry(vehicle, perf);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.longTaskObserver?.disconnect();

    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPtrDownBound);
    window.removeEventListener('pointermove', this.onPtrMoveBound);
    window.removeEventListener('pointerup', this.onPtrUpBound);
    window.removeEventListener('pointercancel', this.onPtrUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('error', this.onErrorBound);

    this.input.dispose();
    this.audio.dispose();
    this.skidmarks.dispose();
    this.atmosphere.dispose();
    this.builtWorld.dispose();
    this.carMesh.dispose();
    this.textures.all.forEach((t) => t.dispose());
    this.cubeRenderTarget.dispose();
    this.envTexture.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
