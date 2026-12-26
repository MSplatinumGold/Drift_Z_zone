import { KeyBindings } from '../types/game';
import { ControlInput } from './vehiclePhysics';

export interface EdgeActions {
  reset: boolean;
  camera: boolean;
  tuning: boolean;
  techTree: boolean;
  lights: boolean;
  mute: boolean;
  pause: boolean;
  debug: boolean;
}

/** Разделяет непрерывный ввод (held), edge-действия и Gamepad API с аналоговым сцеплением */
export class InputManager {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private prevGpButtons: boolean[] = [];
  private bindings: KeyBindings;
  public gamepadConnected = false;
  public gamepadName = 'Не подключён';

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;

  constructor(bindings: KeyBindings) {
    this.bindings = bindings;
    this.onKeyDownBound = (e) => {
      // Не перехватываем ввод в текстовых полях
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'F3'
      ) {
        e.preventDefault();
      }
      if (!this.held.has(e.code)) {
        this.justPressed.add(e.code);
      }
      this.held.add(e.code);
    };
    this.onKeyUpBound = (e) => {
      this.held.delete(e.code);
    };
    this.onBlurBound = () => {
      this.held.clear();
    };
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  setBindings(bindings: KeyBindings): void {
    this.bindings = bindings;
  }

  poll(
    gamepadManualEnabled: boolean,
    clutchAxisIndex: number,
  ): { control: ControlInput; actions: EdgeActions } {
    const b = this.bindings;

    // Клавиатура (на клавиатуре коробка строго автомат)
    let throttle = this.held.has(b.throttle) || this.held.has('ArrowUp') ? 1 : 0;
    let brake = this.held.has(b.brake) || this.held.has('ArrowDown') ? 1 : 0;
    let steer =
      (this.held.has(b.right) || this.held.has('ArrowRight') ? 1 : 0) -
      (this.held.has(b.left) || this.held.has('ArrowLeft') ? 1 : 0);
    let handbrake = this.held.has(b.handbrake);
    let nos = this.held.has(b.nos);
    let clutch = 0;
    let gearUpJust = false;
    let gearDownJust = false;
    let manualActive = false;

    const gps = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const gp = gps.find((g) => g && g.connected) ?? null;

    if (gp) {
      this.gamepadConnected = true;
      this.gamepadName = gp.id;
      const deadzone = (v: number, dz = 0.12) => (Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz));

      const steerAxis = deadzone(gp.axes[0] ?? 0, 0.12);
      if (Math.abs(steerAxis) > 0.01) steer = steerAxis;

      const rt = gp.buttons[7]?.value ?? 0;
      const lt = gp.buttons[6]?.value ?? 0;
      if (rt > 0.05) throttle = Math.max(throttle, rt);
      if (lt > 0.05) brake = Math.max(brake, lt);
      if (gp.buttons[0]?.pressed) handbrake = true;
      if (gp.buttons[3]?.pressed) nos = true;

      // Механика и аналоговое сцепление активны ТОЛЬКО при игре с геймпада
      if (gamepadManualEnabled) {
        manualActive = true;
        const rawClutch = gp.axes[clutchAxisIndex] ?? -1;
        clutch = Math.max(0, Math.min(1, (rawClutch + 1) * 0.5));
        const rb = Boolean(gp.buttons[5]?.pressed);
        const lb = Boolean(gp.buttons[4]?.pressed);
        if (rb && !this.prevGpButtons[5]) gearUpJust = true;
        if (lb && !this.prevGpButtons[4]) gearDownJust = true;
      }
      this.prevGpButtons = gp.buttons.map((bt) => bt.pressed);
    } else {
      this.gamepadConnected = false;
      this.gamepadName = 'Не подключён';
      this.prevGpButtons = [];
    }

    const actions: EdgeActions = {
      reset: this.justPressed.has(b.reset),
      camera: this.justPressed.has(b.camera),
      tuning: this.justPressed.has(b.tuning),
      techTree: this.justPressed.has(b.techTree),
      lights: this.justPressed.has(b.lights),
      mute: this.justPressed.has(b.mute),
      pause: this.justPressed.has('Escape'),
      debug: this.justPressed.has('F3'),
    };
    this.justPressed.clear();

    return {
      control: {
        throttle,
        brake,
        steer,
        clutch,
        handbrake,
        nos,
        manualActive,
        gearUpJustPressed: gearUpJust,
        gearDownJustPressed: gearDownJust,
      },
      actions,
    };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
  }
}
