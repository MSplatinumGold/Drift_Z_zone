import * as CANNON from 'cannon-es';
import { SURFACES } from '../data/surfaces';
import { torqueCurveFactor } from '../data/techTree';
import { WORLD_HALF_SIZE } from '../data/worldLocations';
import {
  AssistsSettings,
  CarBaseSpecs,
  EffectiveCarStats,
  SurfaceId,
  TuningSettings,
  VehicleTelemetry,
  WheelTelemetry,
} from '../types/game';
import { groundHeightAt, groundNormalAt, surfaceAt } from './terrain';

export interface ControlInput {
  throttle: number;
  brake: number;
  steer: number; // +1 = вправо (D / ArrowRight), -1 = влево (A / ArrowLeft)
  clutch: number;
  handbrake: boolean;
  nos: boolean;
  manualActive: boolean;
  gearUpJustPressed: boolean;
  gearDownJustPressed: boolean;
}

/**
 * Устойчивая simcade-физика с реальным весом, правильной жёсткостью пружин,
 * стабилизаторами поперечной устойчивости (anti-roll bars), правильным направлением руля
 * и строгим соблюдением разблокированных модулей дерева.
 */
export class VehiclePhysicsController {
  body: CANNON.Body;
  car: CarBaseSpecs;
  stats: EffectiveCarStats;
  tuning: TuningSettings;
  assists: AssistsSettings;

  gear = 1;
  rpm = 900;
  nosAmount = 1.0;
  visualDamage = 0;
  wheelRotation = [0, 0, 0, 0];
  wheelSteerRad = 0; // + = поворот вправо (D)
  wheelCompression = [0.35, 0.35, 0.35, 0.35];
  wheelOffsetY = [0, 0, 0, 0]; // смещение ступицы вверх/вниз относительно кузова
  wheelSurface: SurfaceId[] = ['asphalt_dry', 'asphalt_dry', 'asphalt_dry', 'asphalt_dry'];
  wheelSlipAngleDeg = [0, 0, 0, 0];
  wheelSlipRatio = [0, 0, 0, 0];
  wheelLoadN = [0, 0, 0, 0];
  wheelGrounded = [true, true, true, true];
  lastCollisionForce = 0;

  private shiftCooldown = 0;
  private absActive = false;
  private tcsActive = false;
  private espActive = false;
  private lastDownforceN = 0;
  private turboSpool = 0;
  private readonly restLenBase = 0.42;
  private readonly anchorYLocal = 0.12;

  private tmpForward = new CANNON.Vec3();
  private tmpRight = new CANNON.Vec3();
  private tmpUp = new CANNON.Vec3();
  private tmpVel = new CANNON.Vec3();
  private tmpWorldWheel = new CANNON.Vec3();
  private tmpForce = new CANNON.Vec3();
  private tmpRel = new CANNON.Vec3();
  private tmpPoint = new CANNON.Vec3();
  private tmpLocalForward = new CANNON.Vec3(0, 0, -1);
  private tmpLocalRight = new CANNON.Vec3(1, 0, 0);
  private tmpLocalUp = new CANNON.Vec3(0, 1, 0);
  private tmpZero = new CANNON.Vec3(0, 0, 0);

  constructor(
    world: CANNON.World,
    car: CarBaseSpecs,
    stats: EffectiveCarStats,
    tuning: TuningSettings,
    assists: AssistsSettings,
    spawnPos: [number, number, number],
    spawnYaw: number,
  ) {
    this.car = car;
    this.stats = stats;
    this.tuning = tuning;
    this.assists = assists;

    // Заниженный центр тяжести и приподнятое днище, чтобы бокс не цеплялся за стыки heightfield
    const bodyBox = new CANNON.Box(
      new CANNON.Vec3(car.widthM * 0.44, car.heightM * 0.24, car.lengthM * 0.45),
    );
    this.body = new CANNON.Body({
      mass: stats.massKg,
      shape: bodyBox,
      linearDamping: 0.04,
      angularDamping: 0.34,
    });
    // Реальный центр тяжести из паспорта машины (безопасно ограничен для стабильности simcade)
    const cgOffsetY = Math.max(0.24, Math.min(0.46, car.cgHeightM * 0.78));
    this.body.shapeOffsets[0].set(0, cgOffsetY, 0);
    this.body.updateMassProperties();

    const gY = groundHeightAt(spawnPos[0], spawnPos[2]);
    // Точная высота равновесия по индивидуальной частоте пружин конкретной машины
    this.body.position.set(spawnPos[0], gY + car.wheelRadiusM + this.getStaticBodyOffset() + 0.006, spawnPos[2]);
    this.body.quaternion.setFromEuler(0, spawnYaw, 0);

    this.body.addEventListener('collide', (ev: { contact: CANNON.ContactEquation }) => {
      const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (impact > 2.2) {
        this.lastCollisionForce = Math.max(this.lastCollisionForce, impact);
        if (impact > 6.0) {
          this.visualDamage = Math.min(1, this.visualDamage + impact * 0.015);
        }
      }
    });
    world.addBody(this.body);
    this.rpm = car.idleRpm;
  }

  /** Собственная частота подвески (Гц) зависит от эпохи, массы и класса авто */
  getNaturalFreqHz(): number {
    const c = this.car;
    if (c.bodyStyle === 'datsun_120' || c.bodyStyle === 'hilux_68' || c.bodyStyle === 'hilux_rn20') {
      return 1.32; // мягкие грузовые рессоры
    }
    if (c.year <= 1963) return 1.36;
    if (c.year <= 1967) return c.heightM < 1.24 ? 1.56 : 1.44;
    if (c.year <= 1973) return c.heightM < 1.28 ? 1.68 : 1.56;
    if (c.year <= 1979) return c.heightM < 1.32 ? 1.78 : 1.62;
    if (c.bodyStyle === 'honda_nsx' || c.bodyStyle === 'rx7_fd') return 2.10;
    if (c.bodyStyle === 'skyline_r34_gtr') return 2.16;
    if (c.bodyStyle === 'honda_s2000') return 2.18;
    if (c.bodyStyle === 'silvia_s15') return 2.08;
    if (c.bodyStyle === 'lancer_evo6') return 2.06;
    if (c.bodyStyle === 'civic_ek9') return 2.02;
    if (c.bodyStyle === 'skyline_r33_gtr') return 2.04;
    if (c.bodyStyle === 'skyline_r32_gtr' || c.bodyStyle === 'rx7_fc') return 1.98;
    if (c.bodyStyle === 'impreza_gc8') return 1.94;
    if (c.bodyStyle === 'civic_eg6') return 1.92;
    if (c.bodyStyle === 'silvia_s13' || c.bodyStyle === 'ae86_trueno' || c.bodyStyle === 'galant_vr4') return 1.88;
    if (c.bodyStyle === 'skyline_dr30' || c.bodyStyle === 'supra_a60') return 1.82;
    return 1.68;
  }

  /** Относительное демпфирование (от мягких 50-х к собранным спорткупе 90-х–2000-х) */
  private getDampingRatio(): number {
    const c = this.car;
    if (c.year <= 1965) return 0.62;
    if (c.year <= 1975) return 0.69;
    if (c.year <= 1983) return 0.74;
    if (c.year <= 1989) return c.drivetrain === 'AWD' || c.heightM < 1.31 ? 0.80 : 0.76;
    if (c.year <= 1995) return c.drivetrain === 'AWD' || c.heightM < 1.25 ? 0.84 : 0.82;
    return c.drivetrain === 'AWD' || c.heightM < 1.29 ? 0.86 : 0.84;
  }

  /** Жёсткость стабилизаторов поперечной устойчивости относительно пружины */
  private getAntiRollRatio(): number {
    const c = this.car;
    if (c.bodyStyle === 'datsun_120' || c.bodyStyle === 'hilux_68' || c.bodyStyle === 'hilux_rn20') {
      return 0.45;
    }
    if (c.year <= 1967) return 0.52;
    if (c.year <= 1977) return 0.64;
    if (c.year <= 1989) return c.heightM < 1.32 ? 0.82 : 0.72;
    if (c.year <= 1995) return c.heightM < 1.28 ? 0.86 : 0.78;
    return c.heightM < 1.30 ? 0.88 : 0.82;
  }

  /** Высота CG над центром колеса в статическом равновесии (для точной посадки шин на асфальт) */
  getStaticBodyOffset(): number {
    const effSpring = this.stats.unlockedSliders.has('springStiffness') ? this.tuning.springStiffness : 1.0;
    const effRideH = this.stats.unlockedSliders.has('rideHeight') ? this.tuning.rideHeight : 0;
    const omega = 2 * Math.PI * this.getNaturalFreqHz();
    const restLen = this.restLenBase + effRideH * 0.55;
    const staticComp = 9.81 / (omega * omega * effSpring);
    return restLen - staticComp - this.anchorYLocal;
  }

  updateConfig(car: CarBaseSpecs, stats: EffectiveCarStats, tuning: TuningSettings, assists: AssistsSettings): void {
    this.car = car;
    this.stats = stats;
    this.tuning = tuning;
    this.assists = assists;
    this.body.mass = stats.massKg;
    const cgOffsetY = Math.max(0.24, Math.min(0.46, car.cgHeightM * 0.78));
    this.body.shapeOffsets[0].set(0, cgOffsetY, 0);
    this.body.updateMassProperties();
  }

  teleport(x: number, z: number, yaw: number): void {
    const y = groundHeightAt(x, z) + this.car.wheelRadiusM + this.getStaticBodyOffset() + 0.01;
    this.body.position.set(x, y, z);
    this.body.velocity.set(0, 0, 0);
    this.body.angularVelocity.set(0, 0, 0);
    this.body.quaternion.setFromEuler(0, yaw, 0);
    this.gear = 1;
    this.rpm = this.car.idleRpm;
    this.turboSpool = 0;
  }

  resetUpright(): void {
    const e = new CANNON.Vec3();
    this.body.quaternion.toEuler(e);
    const gy = groundHeightAt(this.body.position.x, this.body.position.z);
    this.body.position.set(this.body.position.x, gy + this.car.wheelRadiusM + 0.28, this.body.position.z);
    this.body.quaternion.setFromEuler(0, e.y, 0);
    this.body.velocity.scale(0.15, this.body.velocity);
    this.body.angularVelocity.set(0, 0, 0);
  }

  step(dt: number, input: ControlInput, isRaining: boolean): void {
    const b = this.body;
    const car = this.car;
    const stats = this.stats;
    const unlocked = stats.unlockedSliders;

    // Строгая защита: заблокированные ползунки всегда берут заводское значение!
    const effSpring = unlocked.has('springStiffness') ? this.tuning.springStiffness : 1.0;
    const effDamping = unlocked.has('damping') ? this.tuning.damping : 1.0;
    const effRideH = unlocked.has('rideHeight') ? this.tuning.rideHeight : 0;
    const effFrontCamber = unlocked.has('frontCamber') ? this.tuning.frontCamber : -0.5;
    const effRearCamber = unlocked.has('rearCamber') ? this.tuning.rearCamber : 0;
    const effBrakeBal = unlocked.has('brakeBalance') ? this.tuning.brakeBalance : 0.62;
    const effFinalDrive = unlocked.has('finalDrive') ? this.tuning.finalDrive : 1.0;
    const effLsd = unlocked.has('lsdLock') ? this.tuning.lsdLock : 0.15;
    const effAero = stats.hasAeroOption && this.tuning.aeroEnabled;

    this.lastCollisionForce = Math.max(0, this.lastCollisionForce - dt * 18);
    this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
    this.absActive = false;
    this.tcsActive = false;
    this.espActive = false;

    b.quaternion.vmult(this.tmpLocalForward, this.tmpForward);
    b.quaternion.vmult(this.tmpLocalRight, this.tmpRight);
    b.quaternion.vmult(this.tmpLocalUp, this.tmpUp);

    const forwardSpeed = b.velocity.dot(this.tmpForward);
    const lateralSpeed = b.velocity.dot(this.tmpRight);
    const speedMs = Math.hypot(forwardSpeed, lateralSpeed);

    // Мягкий отбой от границ карты
    if (Math.abs(b.position.x) > WORLD_HALF_SIZE - 2) {
      b.position.x = Math.sign(b.position.x) * (WORLD_HALF_SIZE - 2);
      b.velocity.x *= -0.3;
      this.lastCollisionForce = Math.max(this.lastCollisionForce, 3.5);
    }
    if (Math.abs(b.position.z) > WORLD_HALF_SIZE - 2) {
      b.position.z = Math.sign(b.position.z) * (WORLD_HALF_SIZE - 2);
      b.velocity.z *= -0.3;
      this.lastCollisionForce = Math.max(this.lastCollisionForce, 3.5);
    }

    // === РУЛЕВОЕ УПРАВЛЕНИЕ (+steer = вправо, полный выворот в заносе и реверсе) ===
    const maxSteerRad = (stats.steerAngleDeg * Math.PI) / 180;
    const forwardSlipRad =
      forwardSpeed > 1.5
        ? Math.atan2(lateralSpeed, Math.max(2.0, forwardSpeed))
        : 0;
    const slideAmount = Math.max(0, Math.min(1, (Math.abs(forwardSlipRad) - 0.12) / 0.45));
    const baseSpeedFactor = Math.max(0.42, 1 / (1 + speedMs * 0.028));
    // В заносе и при движении задним ходом сохраняем большой выворот для контрруления и полицейского разворота
    const speedSteerFactor =
      forwardSpeed < -1.0
        ? speedMs < 20
          ? 1.0
          : Math.max(0.88, baseSpeedFactor)
        : baseSpeedFactor + (1 - baseSpeedFactor) * slideAmount;
    let targetSteer = input.steer * maxSteerRad * speedSteerFactor;

    if (
      this.assists.autoCountersteer &&
      !input.handbrake &&
      forwardSpeed > 2.5 &&
      Math.abs(lateralSpeed) > 1.2
    ) {
      // Авто-контрруление работает только вперёд и без ручника и не гасит активное руление игрока в 0°
      const sameAsCounter = input.steer * forwardSlipRad >= 0;
      if (Math.abs(input.steer) < 0.08) {
        targetSteer += Math.max(-maxSteerRad * 0.65, Math.min(maxSteerRad * 0.65, forwardSlipRad * 0.62));
      } else if (sameAsCounter) {
        targetSteer += Math.max(-maxSteerRad * 0.25, Math.min(maxSteerRad * 0.25, forwardSlipRad * 0.16));
      }
    }
    targetSteer = Math.max(-maxSteerRad, Math.min(maxSteerRad, targetSteer));
    const steerRate = input.handbrake || forwardSpeed < -1.0 ? 15 : 13;
    this.wheelSteerRad += (targetSteer - this.wheelSteerRad) * Math.min(1, dt * steerRate);

    // === КПП ===
    const finalRatio = car.gears.finalDrive * effFinalDrive;
    const gearCount = car.gears.gears.length;

    if (input.manualActive) {
      if (input.gearUpJustPressed && this.shiftCooldown <= 0 && this.gear < gearCount) {
        this.gear = this.gear === 0 ? 1 : this.gear + 1;
        this.shiftCooldown = 0.14;
      }
      if (input.gearDownJustPressed && this.shiftCooldown <= 0 && this.gear > -1) {
        this.gear = this.gear === 1 ? 0 : this.gear - 1;
        this.shiftCooldown = 0.14;
      }
    } else {
      if (input.brake > 0.25 && forwardSpeed < 1.0 && input.throttle < 0.1) {
        this.gear = -1;
      } else if (
        this.gear === -1 &&
        input.throttle > 0.15 &&
        (forwardSpeed > -1.0 || Math.abs(lateralSpeed) > Math.abs(forwardSpeed) * 0.85)
      ) {
        // Переход в 1-ю передачу после фактического разворота носа (~50–60°), чтобы isReverseFlick успел раскрутить кузов
        this.gear = 1;
      }
      if (this.gear >= 1 && this.shiftCooldown <= 0) {
        if (this.rpm > stats.redlineRpm * 0.9 && this.gear < gearCount) {
          this.gear++;
          this.shiftCooldown = 0.26;
        } else if (this.rpm < stats.redlineRpm * 0.42 && this.gear > 1) {
          this.gear--;
          this.shiftCooldown = 0.26;
        }
      }
    }

    const activeRatio =
      this.gear === -1
        ? car.gears.reverse * finalRatio
        : this.gear === 0
          ? 0
          : car.gears.gears[Math.max(0, this.gear - 1)] * finalRatio;

    const clutchEngaged = input.manualActive ? 1 - Math.max(0, Math.min(1, input.clutch)) : 1;
    const wheelRpm = (Math.abs(forwardSpeed) / (2 * Math.PI * car.wheelRadiusM)) * 60;
    const coupledRpm = Math.max(car.idleRpm, wheelRpm * Math.abs(activeRatio));
    const freeRevRpm = car.idleRpm + input.throttle * (stats.redlineRpm - car.idleRpm) * 0.96;
    const targetRpm =
      this.gear === 0 ? freeRevRpm : coupledRpm * clutchEngaged + freeRevRpm * (1 - clutchEngaged);
    this.rpm += (Math.min(stats.redlineRpm, targetRpm) - this.rpm) * Math.min(1, dt * 10);

    const nosActive = stats.hasNos && input.nos && this.nosAmount > 0.04 && input.throttle > 0.2;
    if (nosActive) this.nosAmount = Math.max(0, this.nosAmount - dt * 0.28);
    else this.nosAmount = Math.min(1, this.nosAmount + dt * 0.06);

    // Реальный раздув турбины (турбо-лаг на ранних JDM-турбо 80-х)
    let turboSurge = 1.0;
    if (stats.hasTurbo) {
      const spoolThreshold = car.peakTorqueRpm * 0.44;
      const rpmFactor = Math.max(0, Math.min(1, (this.rpm - spoolThreshold) / Math.max(600, car.peakTorqueRpm * 0.56)));
      const targetSpool = input.throttle > 0.12 && this.gear !== 0 ? rpmFactor * input.throttle : 0;
      const spoolRate = targetSpool > this.turboSpool ? 2.6 : 4.5;
      this.turboSpool += (targetSpool - this.turboSpool) * Math.min(1, dt * spoolRate);
      // На низах до раздува слегка меньше тяги, на полном бусте ощутимый подхват
      const boostCfg = unlocked.has('turboBoost') ? Math.max(0.1, this.tuning.turboBoost) : 0.45;
      turboSurge = 0.88 + this.turboSpool * (0.14 + boostCfg * 0.08);
    } else {
      this.turboSpool = 0;
    }

    // КПД трансмиссии по реальному типу привода
    const drivetrainEff = car.drivetrain === 'FWD' ? 0.91 : car.drivetrain === 'AWD' ? 0.82 : 0.87;
    const tCurve = torqueCurveFactor(this.rpm, car.peakTorqueRpm, stats.redlineRpm);
    const engineTorque = stats.torqueNm * tCurve * turboSurge * (nosActive ? 1.48 : 1.0);
    let driveForceTotal =
      activeRatio !== 0 ? (engineTorque * Math.abs(activeRatio) * drivetrainEff) / car.wheelRadiusM : 0;

    let throttleEff = input.throttle * clutchEngaged;
    if (this.gear === -1 && input.brake > 0.1 && !input.manualActive) {
      throttleEff = input.brake;
    }
    if (this.gear === -1) driveForceTotal = -Math.abs(driveForceTotal);

    if (this.assists.tcs && Math.abs(lateralSpeed) > 1.8 && throttleEff > 0.5) {
      throttleEff *= 0.65;
      this.tcsActive = true;
    }

    // === 4 КОЛЕСА: ИНДИВИДУАЛЬНАЯ ПОДВЕСКА С РЕАЛЬНОЙ РАЗВЕСОВКОЙ ПО ОСЯМ ===
    const halfTrack = car.trackWidthM * 0.5;
    const halfWB = car.wheelbaseM * 0.5;
    const restLen = this.restLenBase + effRideH * 0.55; // ход подвески
    const anchorYLocal = this.anchorYLocal; // верхняя чашка стойки относительно CG

    const quarterMass = stats.massKg * 0.25;
    const naturalOmega = 2 * Math.PI * this.getNaturalFreqHz();
    const springKBase = quarterMass * naturalOmega * naturalOmega * effSpring;
    const criticalDampBase = 2 * Math.sqrt(springKBase * quarterMass);
    const damperCBase = criticalDampBase * this.getDampingRatio() * effDamping;
    const antiRollK = springKBase * this.getAntiRollRatio();
    // Лёгкая балансировка жёсткости по реальной развесовке frontWeightDist (передняя/задняя ось)
    const frontBiasMul = Math.max(0.84, Math.min(1.18, car.frontWeightDist / 0.5));
    const rearBiasMul = Math.max(0.84, Math.min(1.18, (1 - car.frontWeightDist) / 0.5));

    const wheelLocals: [number, number][] = [
      [-halfTrack, -halfWB], // FL
      [halfTrack, -halfWB], // FR
      [-halfTrack, halfWB], // RL
      [halfTrack, halfWB], // RR
    ];

    const rawComps = [0, 0, 0, 0];
    const axArr = [0, 0, 0, 0];
    const ayArr = [0, 0, 0, 0];
    const azArr = [0, 0, 0, 0];
    const gYArr = [0, 0, 0, 0];

    for (let i = 0; i < 4; i++) {
      const [lx, lz] = wheelLocals[i];
      this.tmpPoint.set(lx, anchorYLocal, lz);
      b.quaternion.vmult(this.tmpPoint, this.tmpWorldWheel);
      axArr[i] = b.position.x + this.tmpWorldWheel.x;
      ayArr[i] = b.position.y + this.tmpWorldWheel.y;
      azArr[i] = b.position.z + this.tmpWorldWheel.z;
      gYArr[i] = groundHeightAt(axArr[i], azArr[i]);
      const dist = ayArr[i] - gYArr[i] - car.wheelRadiusM;
      rawComps[i] = Math.max(0, Math.min(restLen * 1.15, restLen - dist));
    }

    // Силы стабилизаторов поперечной устойчивости (anti-roll bars)
    const arbFront = (rawComps[0] - rawComps[1]) * antiRollK;
    const arbRear = (rawComps[2] - rawComps[3]) * antiRollK;
    const arbForces = [arbFront, -arbFront, arbRear, -arbRear];

    let groundedCount = 0;

    for (let i = 0; i < 4; i++) {
      const isFront = i < 2;
      const isRear = !isFront;
      const ax = axArr[i];
      const ay = ayArr[i];
      const az = azArr[i];
      const groundY = gYArr[i];
      const surfId = surfaceAt(ax, az, isRaining);
      const surf = SURFACES[surfId];
      this.wheelSurface[i] = surfId;

      const compression = rawComps[i];
      if (compression <= 0.001) {
        this.wheelGrounded[i] = false;
        this.wheelCompression[i] = 0;
        this.wheelOffsetY[i] = -restLen * 0.45;
        this.wheelLoadN[i] = 0;
        this.wheelSlipAngleDeg[i] = 0;
        this.wheelSlipRatio[i] = 0;
        continue;
      }

      groundedCount++;
      this.wheelGrounded[i] = true;
      this.wheelCompression[i] = compression / restLen;
      // Плавное сглаживание визуального хода колеса без микродрожи
      const staticComp = 9.81 / (naturalOmega * naturalOmega * effSpring);
      const targetOff = Math.max(-0.18, Math.min(0.18, (compression - staticComp) * 0.92));
      this.wheelOffsetY[i] += (targetOff - this.wheelOffsetY[i]) * Math.min(1, dt * 22);

      this.tmpPoint.set(ax, ay, az);
      b.getVelocityAtWorldPoint(this.tmpPoint, this.tmpVel);
      const vVert = this.tmpVel.dot(this.tmpUp);

      // Без высокочастотной дрожи на гладком асфальте/бетоне/льду; мягкая неровность только на грунте/гравии/брусчатке
      const roughMul = surf.bumpiness > 0.08 ? surf.bumpiness * 12 : 0;
      const roadBump =
        speedMs > 3.5 && roughMul > 0
          ? Math.sin(ax * 1.4 + az * 1.2) * roughMul * Math.min(speedMs, 18)
          : 0;
      const maxSuspForce = stats.massKg * 9.81 * 1.38;
      const axleSpringK = springKBase * (isFront ? frontBiasMul : rearBiasMul);
      const axleDamperC = damperCBase * Math.sqrt(isFront ? frontBiasMul : rearBiasMul);
      const normalForce = Math.max(
        0,
        Math.min(maxSuspForce, compression * axleSpringK - vVert * axleDamperC + arbForces[i] + roadBump),
      );
      this.wheelLoadN[i] = normalForce;

      const [nx, ny, nz] = groundNormalAt(ax, az);
      this.tmpRel.set(ax - b.position.x, ay - b.position.y, az - b.position.z);
      this.tmpForce.set(nx * normalForce, ny * normalForce, nz * normalForce);
      b.applyForce(this.tmpForce, this.tmpRel);

      // Локальные направления колеса (+wheelSteerRad = поворот вправо)
      const steer = isFront ? this.wheelSteerRad : 0;
      const cs = Math.cos(steer);
      const ss = Math.sin(steer);
      const wFwdX = this.tmpForward.x * cs + this.tmpRight.x * ss;
      const wFwdY = this.tmpForward.y * cs + this.tmpRight.y * ss;
      const wFwdZ = this.tmpForward.z * cs + this.tmpRight.z * ss;
      const wRightX = this.tmpRight.x * cs - this.tmpForward.x * ss;
      const wRightY = this.tmpRight.y * cs - this.tmpForward.y * ss;
      const wRightZ = this.tmpRight.z * cs - this.tmpForward.z * ss;

      const vLong = this.tmpVel.x * wFwdX + this.tmpVel.y * wFwdY + this.tmpVel.z * wFwdZ;
      const vLat = this.tmpVel.x * wRightX + this.tmpVel.y * wRightY + this.tmpVel.z * wRightZ;

      const slipAngleRad = Math.atan2(vLat, Math.max(1.2, Math.abs(vLong)));
      const slipDeg = Math.abs((slipAngleRad * 180) / Math.PI);
      this.wheelSlipAngleDeg[i] = Math.min(90, slipDeg);

      const wheelDriveShare =
        car.drivetrain === 'RWD'
          ? isRear ? 0.5 : 0
          : car.drivetrain === 'FWD'
            ? isFront ? 0.5 : 0
            : 0.25;

      let fLong = driveForceTotal * wheelDriveShare * throttleEff;
      if (isRear && car.drivetrain !== 'FWD') {
        fLong *= 1 + effLsd * 0.26 * Math.min(1, slipDeg / 25);
      }

      const isBrakingForward = input.brake > 0.05 && this.gear !== -1 && vLong > 0.4;
      const isBrakingReverse = input.throttle > 0.05 && this.gear === -1 && vLong < -0.4;
      // При торможении/перехвате задним ходом с вывернутым рулём смещаем баланс на заднюю (ведущую) ось для J-turn
      const isReverseFlick = isBrakingReverse && Math.abs(input.steer) > 0.35;
      const brakeShare = isReverseFlick ? (isFront ? 0.26 : 0.74) : isFront ? effBrakeBal : 1 - effBrakeBal;
      // Плавное прохождение нуля через tanh — полностью убирает «дёрганье» на месте и малой скорости
      const smoothSignLong = Math.tanh(vLong * 2.6);
      if (isBrakingForward || isBrakingReverse) {
        let brk =
          (isBrakingForward ? input.brake : input.throttle) *
          stats.massKg *
          9.0 *
          stats.brakeMul *
          brakeShare;
        if (this.assists.abs && slipDeg > 18 && speedMs > 7) {
          brk *= 0.72;
          this.absActive = true;
        }
        fLong -= smoothSignLong * brk;
      }

      // Торможение двигателем при сбросе газа на включённой передаче
      if (throttleEff < 0.05 && speedMs > 1.5 && activeRatio !== 0 && !isBrakingForward && !isBrakingReverse) {
        const engBrake = stats.massKg * 0.18 * Math.min(4.2, Math.abs(activeRatio) * 0.24) * 0.25;
        fLong -= smoothSignLong * engBrake;
      }

      let handbrakeLock = false;
      let handbrakeGripMul = 1.0;
      const isReverseSteerTurn = forwardSpeed < -1.5 && Math.abs(input.steer) > 0.25;
      if (input.handbrake && isRear) {
        const isAwdCenter = car.handbrakeType === 'awd_center';
        const hbFactor = isAwdCenter ? 0.55 : 1.0;
        const hbForce = stats.massKg * 7.2 * car.handbrakeStrength * hbFactor;
        fLong -= smoothSignLong * Math.min(hbForce, Math.abs(vLong) * stats.massKg * 3.0);
        handbrakeLock = !isAwdCenter;
        handbrakeGripMul = isReverseSteerTurn
          ? isAwdCenter
            ? 0.36
            : 0.22
          : isAwdCenter
            ? 0.48
            : 0.34;
      } else if (isReverseSteerTurn && isRear && Math.abs(input.steer) > 0.35 && forwardSpeed < -2.0) {
        // При движении задом задняя ось становится ведущей по курсу — даём естественный срыв для полицейского разворота
        handbrakeGripMul = 0.55;
      }

      fLong -= smoothSignLong * surf.rollingResistance * normalForce;

      const camberDeg = isFront ? Math.abs(effFrontCamber) : Math.abs(effRearCamber);
      const camberGrip = 1 + Math.min(0.08, camberDeg * 0.014) - Math.max(0, camberDeg - 4.5) * 0.025;

      // Лёгкий баланс недостаточной/избыточной поворачиваемости по развесовке машины
      const weightGripBias = isFront
        ? Math.max(0.94, Math.min(1.06, 1 + (0.5 - car.frontWeightDist) * 0.32))
        : Math.max(0.94, Math.min(1.06, 1 + (car.frontWeightDist - 0.5) * 0.32));
      const reverseFrontBite = isReverseSteerTurn && isFront ? 1.08 : 1.0;
      const gripBase = surf.muLat * stats.gripMul * camberGrip * weightGripBias * reverseFrontBite;
      const peakMu = gripBase * handbrakeGripMul;
      const loadFactor = Math.max(0.35, normalForce);
      // Более плавный спад после пика скольжения облегчает удержание угла 25–55°
      const slipNorm = Math.sin(1.52 * Math.atan(slipAngleRad * 5.2));
      const pacejkaLat = -slipNorm * peakMu * loadFactor * 1.15;
      const dampLat = -vLat * quarterMass * 4.5;
      const spinningJTurn =
        isReverseSteerTurn || (Math.abs(input.steer) > 0.25 && Math.abs(b.angularVelocity.y) > 0.6);
      // Плавный переход между вязким демпфированием и кривой сцепления без торможения разворота в реверсе
      let fLat = pacejkaLat;
      if (!input.handbrake && !spinningJTurn) {
        const blendRaw = Math.max(0, Math.min(1, (speedMs - 0.8) / 2.4));
        const blend = blendRaw * blendRaw * (3 - 2 * blendRaw);
        fLat = dampLat * (1 - blend) + pacejkaLat * blend;
        if (speedMs < 1.8 && input.throttle < 0.05 && input.brake < 0.05 && Math.abs(vLong) < 0.6) {
          fLong -= vLong * quarterMass * 3.5;
        }
      }

      const maxTotalF = surf.muLong * stats.gripMul * loadFactor * 1.35;
      const curMag = Math.hypot(fLong, fLat);
      if (curMag > maxTotalF && maxTotalF > 1) {
        if (isReverseSteerTurn && isFront) {
          // В реверсе не даём тяге FWD/AWD срезать боковое усилие рулящих передних колёс
          const fLatClamped = Math.sign(fLat) * Math.min(Math.abs(fLat), maxTotalF * 0.92);
          const remLong = Math.sqrt(Math.max(0, maxTotalF * maxTotalF - fLatClamped * fLatClamped));
          fLat = fLatClamped;
          fLong = Math.sign(fLong) * Math.min(Math.abs(fLong), remLong);
        } else {
          const scale = maxTotalF / curMag;
          fLong *= scale;
          fLat *= scale;
        }
        this.wheelSlipRatio[i] = Math.min(1, curMag / maxTotalF - 0.8);
      } else {
        this.wheelSlipRatio[i] = Math.max(0, slipDeg / 45);
      }

      if (this.assists.esp && !input.handbrake && !isReverseSteerTurn && slipDeg > 28 && speedMs > 8) {
        fLat *= 1.3;
        fLong *= 0.82;
        this.espActive = true;
      }

      // Плечо силы для реалистичного приседания/клевка/крена по высоте центра тяжести
      const forceArmY = -Math.max(0.05, Math.min(0.18, car.cgHeightM * 0.32));
      this.tmpRel.set(ax - b.position.x, forceArmY, az - b.position.z);
      this.tmpForce.set(
        wFwdX * fLong + wRightX * fLat,
        wFwdY * fLong + wRightY * fLat,
        wFwdZ * fLong + wRightZ * fLat,
      );
      b.applyForce(this.tmpForce, this.tmpRel);

      const spinDir = -vLong / Math.max(0.15, car.wheelRadiusM);
      this.wheelRotation[i] += spinDir * dt * (handbrakeLock ? 0.08 : 1.0);
    }

    // Аэродинамика (строго выключена по умолчанию)
    if (effAero && stats.downforceCoeff > 0) {
      const df = 0.5 * 1.225 * stats.downforceCoeff * speedMs * speedMs * 2.2;
      this.lastDownforceN = df;
      this.tmpForce.set(0, -df, 0);
      b.applyForce(this.tmpForce, this.tmpZero);
    } else {
      this.lastDownforceN = 0;
    }

    // Реальная лобовая площадь A ≈ ширина × высота × 0.78
    const frontalAreaM2 = car.widthM * car.heightM * 0.78;
    const drag = 0.5 * 1.225 * car.dragCoeff * frontalAreaM2 * speedMs * speedMs;
    if (drag > 0.1 && speedMs > 0.2) {
      this.tmpForce.set(-(b.velocity.x / speedMs) * drag, 0, -(b.velocity.z / speedMs) * drag);
      b.applyForce(this.tmpForce, this.tmpZero);
    }

    // Мягкое ограничение угловой скорости крена/тангажа для ощущения тяжёлого кузова
    if (groundedCount >= 2) {
      if (Math.abs(this.tmpRight.y) > 0.22) {
        b.angularVelocity.x *= 0.85;
        b.angularVelocity.z *= 0.85;
      }
      b.angularVelocity.y = Math.max(-3.8, Math.min(3.8, b.angularVelocity.y));
    }

    // Небольшой импульс разворота только при резком рулении на хорошем заднем ходе (помогает AWD/тяжёлым кузовам крутить J-turn)
    if (groundedCount >= 2 && forwardSpeed < -2.4 && Math.abs(input.steer) > 0.35) {
      const yawBoost = Math.min(1, (Math.abs(forwardSpeed) - 2.4) / 6.0) * input.steer * stats.massKg * 0.95;
      this.tmpForce.set(0, yawBoost * 1.45, 0);
      b.torque.y += this.tmpForce.y;
    }
  }

  getSpeedKmh(): number {
    return Math.hypot(this.body.velocity.x, this.body.velocity.z) * 3.6;
  }

  getDriftAngleDeg(): number {
    this.body.quaternion.vmult(this.tmpLocalForward, this.tmpForward);
    this.body.quaternion.vmult(this.tmpLocalRight, this.tmpRight);
    const vF = this.body.velocity.dot(this.tmpForward);
    const vR = this.body.velocity.dot(this.tmpRight);
    if (Math.hypot(vF, vR) < 3.5) return 0;
    // Честный угол 0–180° между курсом кузова и вектором скорости (обратный ход = 180°, разворот > 115°)
    return Math.abs((Math.atan2(vR, vF) * 180) / Math.PI);
  }

  buildWheelTelemetry(): WheelTelemetry[] {
    const names: ('FL' | 'FR' | 'RL' | 'RR')[] = ['FL', 'FR', 'RL', 'RR'];
    return names.map((name, i) => ({
      name,
      grounded: this.wheelGrounded[i],
      surface: this.wheelSurface[i],
      slipAngleDeg: Number(this.wheelSlipAngleDeg[i].toFixed(1)),
      slipRatio: Number(this.wheelSlipRatio[i].toFixed(2)),
      loadN: Math.round(this.wheelLoadN[i]),
      compression: Number(this.wheelCompression[i].toFixed(2)),
      rpm: Math.round(this.rpm),
    }));
  }

  getPartialTelemetry(): Pick<
    VehicleTelemetry,
    | 'speedKmh'
    | 'rpm'
    | 'redlineRpm'
    | 'gear'
    | 'gearLabel'
    | 'nosAmount'
    | 'absActive'
    | 'tcsActive'
    | 'espActive'
    | 'aeroEnabled'
    | 'downforceN'
    | 'visualDamage'
    | 'lastCollisionForce'
    | 'driftAngleDeg'
  > {
    return {
      speedKmh: this.getSpeedKmh(),
      rpm: this.rpm,
      redlineRpm: this.stats.redlineRpm,
      gear: this.gear,
      gearLabel: this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear),
      nosAmount: this.nosAmount,
      absActive: this.absActive,
      tcsActive: this.tcsActive,
      espActive: this.espActive,
      aeroEnabled: this.stats.hasAeroOption && this.tuning.aeroEnabled,
      downforceN: Math.round(this.lastDownforceN),
      visualDamage: this.visualDamage,
      lastCollisionForce: this.lastCollisionForce,
      driftAngleDeg: this.getDriftAngleDeg(),
    };
  }
}
