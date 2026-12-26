import React from 'react';
import { X } from 'lucide-react';
import { SURFACES } from '../data/surfaces';
import { WORLD_ZONES } from '../data/worldLocations';
import { PerfTelemetry, SaveState, VehicleTelemetry } from '../types/game';
import type { CarRenderStyle } from '../engine/carBuilder';

interface DebugPanelProps {
  save: SaveState;
  vehicle: VehicleTelemetry;
  perf: PerfTelemetry;
  demoCarStyle: CarRenderStyle;
  onChangeDemoCarStyle: (style: CarRenderStyle) => void;
  onSelectTestCar: () => void;
  onSelectCompareCar?: (carId: string) => void;
  onClose: () => void;
  onAddMoney: (amount: number) => void;
  onAddXp: (amount: number) => void;
  onUnlockAll: () => void;
  onTeleport: (zoneId: string) => void;
  onResetCar: () => void;
  onResetSave: () => void;
  onUpdateSave: (patch: Partial<SaveState>) => void;
}

/**
 * Встроенная админ-дебаг-панель (открывается на F3, активна в релизе).
 * Показывает только реальные измеряемые метрики без секретов и токенов.
 */
export const DebugPanel: React.FC<DebugPanelProps> = ({
  save,
  vehicle,
  perf,
  demoCarStyle,
  onChangeDemoCarStyle,
  onSelectTestCar,
  onSelectCompareCar,
  onClose,
  onAddMoney,
  onAddXp,
  onUnlockAll,
  onTeleport,
  onResetCar,
  onResetSave,
  onUpdateSave,
}) => {
  return (
    <div className="fixed left-3 top-3 z-50 flex max-h-[92vh] w-[360px] max-w-[94vw] flex-col overflow-hidden rounded-lg border border-[#f2b84b]/60 bg-[#0e1319]/95 font-mono-tech text-[11px] text-[#e6dfd2] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#f2b84b]/30 bg-[#182029] px-3 py-2">
        <span className="font-bold text-[#f2b84b]">DEBUG / ADMIN [F3]</span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded bg-[#26303d] p-1 text-white hover:bg-[#354457]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {/* Реальные метрики нагрузки */}
        <section className="space-y-1 rounded border border-[#2c3645] bg-[#131921] p-2">
          <div className="font-bold text-[#7ec3f5]">Производительность</div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 tabular-nums">
            <span>FPS: <b className="text-white">{perf.fps}</b></span>
            <span>Frame: <b>{perf.frameTimeMs} ms</b></span>
            <span>Physics: <b>{perf.physicsStepMs} ms</b></span>
            <span>Bodies: <b>{perf.physicsBodies}</b></span>
            <span>Draw calls: <b>{perf.drawCalls}</b></span>
            <span>Tris: <b>{perf.triangles}</b></span>
            <span>Geos / Tex: <b>{perf.geometries} / {perf.textures}</b></span>
            <span>Long Tasks: <b>{perf.longTaskCount}</b></span>
            <span>
              JS Heap:{' '}
              <b>
                {perf.jsHeapMb !== null ? `${perf.jsHeapMb}/${perf.jsHeapLimitMb} MB` : 'огран. браузером'}
              </b>
            </span>
            <span>Storage: <b>{perf.localStorageKb} KB</b></span>
            <span>SoftGL: <b>{perf.isSoftwareGl ? 'да' : 'нет'}</b></span>
            <span>Audio: <b>{perf.audioState}</b></span>
          </div>
          <div className="pt-0.5 text-[10px] text-[#9ea7b3]">
            Gamepad: {perf.gamepadConnected ? perf.gamepadName : 'нет'} · MP: {perf.multiplayerStatus}
          </div>
        </section>

        {/* Телеметрия машины и колёс */}
        <section className="space-y-1.5 rounded border border-[#2c3645] bg-[#131921] p-2">
          <div className="font-bold text-[#7ec3f5]">Физика / Колёса</div>
          <div className="tabular-nums text-[10px]">
            pos: ({vehicle.pos.map((v) => v.toFixed(1)).join(', ')}) · yaw: {vehicle.yawDeg}° ·{' '}
            {vehicle.speedKmh.toFixed(1)} км/ч · {Math.round(vehicle.rpm)} об/мин · aero: {vehicle.downforceN} Н
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {vehicle.wheels.map((w) => (
              <div key={w.name} className="rounded bg-[#1a222c] p-1.5 text-[10px] tabular-nums">
                <div className="font-bold text-[#f2b84b]">
                  {w.name} {w.grounded ? '●' : '○'} {SURFACES[w.surface].name}
                </div>
                <div>slip: {w.slipAngleDeg}° / {w.slipRatio}</div>
                <div>load: {w.loadN} Н · c:{w.compression}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Сравнение старого (0.04 м) и гибридного воксельного стиля (вся Эпоха V) */}
        <section className="space-y-1.5 rounded border border-[#7ec3f5]/40 bg-[#131d29] p-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#7ec3f5]">Модели авто</span>
            <span className="text-[10px] text-[#b9c4d2]">
              {demoCarStyle === 'voxel_hybrid' ? 'Гибрид (Эпоха V)' : 'Старый (0.04 м)'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeDemoCarStyle('voxel')}
              className={`cursor-pointer rounded py-1 text-[10px] font-bold ${
                demoCarStyle === 'voxel'
                  ? 'bg-[#f2b84b] text-black'
                  : 'bg-[#232d3a] text-[#d5dce6] hover:bg-[#314052]'
              }`}
            >
              Старый воксель
            </button>
            <button
              type="button"
              onClick={() => onChangeDemoCarStyle('voxel_hybrid')}
              className={`cursor-pointer rounded py-1 text-[10px] font-bold ${
                demoCarStyle === 'voxel_hybrid'
                  ? 'bg-[#7ec3f5] text-black'
                  : 'bg-[#232d3a] text-[#d5dce6] hover:bg-[#314052]'
              }`}
            >
              Гибрид (Эпоха V)
            </button>
          </div>
          {onSelectCompareCar && (
            <div className="space-y-1.5">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#9ea7b3]">
                Эпоха V (старый / гибрид)
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['jp_toyota_ae86_trueno_1984', 'AE86 (0.025 м)'],
                    ['jp_mazda_rx7_fc_1985', 'RX-7 FC (0.026 м)'],
                    ['jp_mitsubishi_galant_vr4_1987', 'Galant VR-4 (0.028 м)'],
                    ['jp_nissan_silvia_s13_1988', 'Silvia S13 (0.026 м)'],
                    ['jp_nissan_skyline_r32_gtr_1989', 'R32 GT-R (0.028 м)'],
                  ] as const
                ).map(([carId, label]) => (
                  <button
                    key={carId}
                    type="button"
                    onClick={() => onSelectCompareCar(carId)}
                    className={`cursor-pointer rounded py-1 text-[10px] font-bold ${
                      carId === 'jp_nissan_skyline_r32_gtr_1989' ? 'col-span-2 ' : ''
                    }${
                      save.activeCarId === carId
                        ? 'bg-[#3b5e3d] text-white'
                        : 'bg-[#263342] text-[#dce4ee] hover:bg-[#33465a]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="pt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#7ec3f5]">
                Эпоха VI (только гибрид)
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['jp_honda_civic_eg6_1992', 'Civic EG6 (0.025 м)'],
                    ['jp_mazda_rx7_fd_1991', 'RX-7 FD (0.025 м)'],
                    ['jp_subaru_impreza_gc8_1992', 'Impreza GC8 (0.027 м)'],
                    ['jp_honda_nsx_1990', 'Honda NSX (0.026 м)'],
                    ['jp_nissan_skyline_r33_gtr_1995', 'R33 GT-R (0.028 м)'],
                  ] as const
                ).map(([carId, label]) => (
                  <button
                    key={carId}
                    type="button"
                    onClick={() => onSelectCompareCar(carId)}
                    className={`cursor-pointer rounded py-1 text-[10px] font-bold ${
                      carId === 'jp_nissan_skyline_r33_gtr_1995' ? 'col-span-2 ' : ''
                    }${
                      save.activeCarId === carId
                        ? 'bg-[#2d627d] text-white'
                        : 'bg-[#21303f] text-[#d5e6f5] hover:bg-[#2c4257]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="pt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#f2b84b]">
                Эпоха VII (только гибрид)
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['jp_honda_civic_ek9_1997', 'Civic EK9 (0.025 м)'],
                    ['jp_nissan_silvia_s15_1999', 'Silvia S15 (0.026 м)'],
                    ['jp_mitsubishi_lancer_evo6_1999', 'Evo VI (0.027 м)'],
                    ['jp_honda_s2000_1999', 'S2000 AP1 (0.025 м)'],
                    ['jp_nissan_skyline_r34_gtr_1999', 'R34 GT-R (0.028 м)'],
                  ] as const
                ).map(([carId, label]) => (
                  <button
                    key={carId}
                    type="button"
                    onClick={() => onSelectCompareCar(carId)}
                    className={`cursor-pointer rounded py-1 text-[10px] font-bold ${
                      carId === 'jp_nissan_skyline_r34_gtr_1999' ? 'col-span-2 ' : ''
                    }${
                      save.activeCarId === carId
                        ? 'bg-[#8f6a1c] text-white'
                        : 'bg-[#2a2417] text-[#f4dfae] hover:bg-[#3d331f]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="text-[10px] text-[#9ea7b3]">
            {[
              'jp_honda_civic_eg6_1992',
              'jp_mazda_rx7_fd_1991',
              'jp_subaru_impreza_gc8_1992',
              'jp_honda_nsx_1990',
              'jp_nissan_skyline_r33_gtr_1995',
              'jp_honda_civic_ek9_1997',
              'jp_nissan_silvia_s15_1999',
              'jp_mitsubishi_lancer_evo6_1999',
              'jp_honda_s2000_1999',
              'jp_nissan_skyline_r34_gtr_1999',
            ].includes(save.activeCarId)
              ? 'Эпохи VI–VII всегда отображаются в гибридном вокселе.'
              : [
                    'jp_toyota_ae86_trueno_1984',
                    'jp_mazda_rx7_fc_1985',
                    'jp_mitsubishi_galant_vr4_1987',
                    'jp_nissan_silvia_s13_1988',
                    'jp_nissan_skyline_r32_gtr_1989',
                  ].includes(save.activeCarId)
                ? 'Для этой машины доступны оба варианта.'
                : 'Гибридный воксель доступен для Эпохи V (на выбор) и всегда активен для Эпох VI–VII.'}
          </div>
          <button
            type="button"
            onClick={onSelectTestCar}
            className="w-full cursor-pointer rounded bg-[#2d5278] py-1 text-[10px] font-bold text-white hover:bg-[#386796]"
          >
            {save.activeCarId === 'jp_nissan_skyline_gtr_1969'
              ? 'Активна: Nissan Skyline GT-R 1969'
              : 'Выдать и выбрать Hakosuka 1969'}
          </button>
        </section>

        {/* Чит-инструменты тестирования */}
        <section className="space-y-2 rounded border border-[#f2b84b]/30 bg-[#171e26] p-2">
          <div className="font-bold text-[#f2b84b]">Инструменты теста</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onAddMoney(15000)}
              className="cursor-pointer rounded bg-[#3b5e3d] py-1 font-bold text-white hover:bg-[#49754c]"
            >
              +15 000 ¥
            </button>
            <button
              type="button"
              onClick={() => onAddXp(2500)}
              className="cursor-pointer rounded bg-[#2d5278] py-1 font-bold text-white hover:bg-[#386796]"
            >
              +2 500 XP авто
            </button>
            <button
              type="button"
              onClick={onUnlockAll}
              className="col-span-2 cursor-pointer rounded bg-[#a87822] py-1 font-bold text-white hover:bg-[#c48d29]"
            >
              Открыть все машины и модули
            </button>
            <button
              type="button"
              onClick={onResetCar}
              className="cursor-pointer rounded bg-[#334050] py-1 font-bold text-white hover:bg-[#415266]"
            >
              Сброс авто
            </button>
            <button
              type="button"
              onClick={onResetSave}
              className="cursor-pointer rounded bg-[#7a2621] py-1 font-bold text-white hover:bg-[#993029]"
            >
              Сброс сейва
            </button>
          </div>

          <div className="flex flex-wrap gap-1 pt-1">
            {(['day', 'sunset', 'night'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateSave({ timeOfDay: t, dayCycleAuto: false })}
                className={`cursor-pointer rounded px-2 py-0.5 text-[10px] ${
                  save.timeOfDay === t ? 'bg-[#f2b84b] text-black' : 'bg-[#26303d]'
                }`}
              >
                {t}
              </button>
            ))}
            {(['clear', 'rain', 'fog'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onUpdateSave({ weather: w })}
                className={`cursor-pointer rounded px-2 py-0.5 text-[10px] ${
                  save.weather === w ? 'bg-[#7ec3f5] text-black' : 'bg-[#26303d]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </section>

        {/* Телепорты */}
        <section className="space-y-1.5 rounded border border-[#2c3645] bg-[#131921] p-2">
          <div className="font-bold text-[#7ec3f5]">Телепорт</div>
          <div className="grid grid-cols-2 gap-1">
            {WORLD_ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => onTeleport(z.id)}
                className="cursor-pointer truncate rounded bg-[#232d3a] px-2 py-1 text-left text-[10px] hover:bg-[#314052]"
              >
                {z.name}
              </button>
            ))}
          </div>
        </section>

        {/* Журнал ошибок */}
        <section className="space-y-1 rounded border border-[#2c3645] bg-[#131921] p-2">
          <div className="font-bold text-[#eb7063]">Журнал ошибок ({perf.errors.length})</div>
          {perf.errors.length === 0 ? (
            <div className="text-[10px] text-[#8d96a3]">Ошибок нет</div>
          ) : (
            <div className="max-h-24 space-y-1 overflow-y-auto text-[10px]">
              {perf.errors.map((e, i) => (
                <div key={i} className="text-[#f28b82]">
                  [{e.time}] {e.message}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
