import React from 'react';
import {
  GitBranch,
  Pause,
  Settings,
  ShoppingBag,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { SURFACES } from '../data/surfaces';
import { CarBaseSpecs, SaveState, VehicleTelemetry } from '../types/game';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  car: CarBaseSpecs;
  save: SaveState;
  telemetry: VehicleTelemetry;
  onOpenTechTree: () => void;
  onOpenTuning: () => void;
  onOpenDealership: () => void;
  onOpenCollectorShop: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onTeleport: (zoneId: string) => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  car,
  save,
  telemetry,
  onOpenTechTree,
  onOpenTuning,
  onOpenDealership,
  onOpenCollectorShop,
  onOpenSettings,
  onPause,
  onToggleMute,
  onTeleport,
}) => {
  const carProgress = save.cars[car.id];
  const isRetro = car.hudTheme === 'retro_60s';
  const rpmRatio = Math.min(1, telemetry.rpm / Math.max(1000, telemetry.redlineRpm));
  const surfaceCfg = SURFACES[telemetry.wheels[2]?.surface ?? 'asphalt_dry'];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* ВЕРХНИЙ РЯД */}
      <div className="flex items-start justify-between gap-4">
        {/* Баланс и активное авто */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-lg border border-[#f5efe2]/20 bg-[#141921]/88 px-3.5 py-2 shadow-lg">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#b7b0a2]">
                Баланс
              </div>
              <div className="tabular-nums text-lg font-extrabold text-[#f2b84b]">
                {save.money.toLocaleString('ru-RU')} ¥
              </div>
            </div>
            <div className="h-7 w-px bg-[#f5efe2]/15" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#b7b0a2]">
                XP ({car.year})
              </div>
              <div className="tabular-nums text-lg font-extrabold text-[#7ec3f5]">
                {carProgress.xp.toLocaleString('ru-RU')}
              </div>
            </div>
            <div className="h-7 w-px bg-[#f5efe2]/15" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#b7b0a2]">
                Ур. игрока
              </div>
              <div className="tabular-nums text-lg font-extrabold text-[#f3efe5]">
                {save.playerLevel}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenTechTree}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#1d242e]/90 px-2.5 py-1.5 text-xs font-semibold text-[#f3efe5] hover:bg-[#2a3442]"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#7ec3f5]" /> Ветка [G]
            </button>
            <button
              type="button"
              onClick={onOpenTuning}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#1d242e]/90 px-2.5 py-1.5 text-xs font-semibold text-[#f3efe5] hover:bg-[#2a3442]"
            >
              <Wrench className="h-3.5 w-3.5 text-[#f2b84b]" /> Тюнинг [T]
            </button>
            <button
              type="button"
              onClick={onOpenDealership}
              className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded bg-[#1d242e]/90 px-2.5 py-1.5 text-xs font-semibold text-[#f3efe5] hover:bg-[#2a3442]"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#eb7063]" /> Автосалон
            </button>
            <button
              type="button"
              onClick={onOpenCollectorShop}
              className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded bg-[#1d242e]/90 px-2.5 py-1.5 text-xs font-semibold text-[#f2cf7c] hover:bg-[#2a3442]"
            >
              Коллекция
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#1d242e]/90 px-2.5 py-1.5 text-xs font-semibold text-[#f3efe5] hover:bg-[#2a3442]"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex cursor-pointer items-center justify-center rounded bg-[#1d242e]/90 p-1.5 text-[#f3efe5] hover:bg-[#2a3442]"
            >
              {save.audio.muted ? <VolumeX className="h-3.5 w-3.5 text-[#eb7063]" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              className="flex cursor-pointer items-center justify-center rounded bg-[#1d242e]/90 p-1.5 text-[#f3efe5] hover:bg-[#2a3442]"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* ЦЕНТР: ДРИФТ-СЧЁТЧИК И НАГРАДЫ */}
        <div className="flex flex-1 flex-col items-center gap-2 pt-1">
          {telemetry.driftBankMoney > 0 && (
            <div className="min-w-[230px] rounded-lg border border-[#f2b84b]/60 bg-[#141921]/90 px-4 py-2 text-center shadow-lg">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#f2b84b]">
                <span>Дрифт {telemetry.driftAngleDeg.toFixed(0)}°</span>
                <span className="tabular-nums">x{telemetry.driftCombo.toFixed(1)}</span>
              </div>
              <div className="tabular-nums text-2xl font-black text-[#fff8e7]">
                +{telemetry.driftBankMoney} ¥{' '}
                <span className="text-sm font-bold text-[#7ec3f5]">+{telemetry.driftBankXp} XP</span>
              </div>
              {/* Полоса таймера фиксации и риска сгорания */}
              <div className="mt-1 flex gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded bg-[#2a313c]">
                  <div
                    className="h-full bg-[#52c472]"
                    style={{ width: `${Math.round(telemetry.driftTimerRatio * 100)}%` }}
                  />
                </div>
                <div className="h-1.5 w-14 overflow-hidden rounded bg-[#2a313c]" title="Риск сгорания">
                  <div
                    className="h-full bg-[#e0483a]"
                    style={{ width: `${Math.round(telemetry.driftRisk * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {telemetry.lastRewardText && (
            <div
              className={`rounded px-3 py-1 text-xs font-bold tracking-wide shadow ${
                telemetry.lastRewardKind === 'burn'
                  ? 'bg-[#b32d25]/92 text-white'
                  : telemetry.lastRewardKind === 'activity'
                    ? 'bg-[#2a6fa8]/92 text-white'
                    : 'bg-[#1a222b]/92 text-[#f2b84b]'
              }`}
            >
              {telemetry.lastRewardText}
            </div>
          )}

          {telemetry.nearBorderRatio > 0.15 && (
            <div className="rounded border border-[#ff4d42] bg-[#8a1c17]/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
              Граница карты — развернитесь
            </div>
          )}
        </div>

        {/* Правый верхний угол: миникарта */}
        <Minimap
          pos={telemetry.pos}
          yawDeg={telemetry.yawDeg}
          save={save}
          activeCar={car}
          onTeleport={onTeleport}
        />
      </div>

      {/* НИЖНИЙ РЯД */}
      <div className="flex items-end justify-between gap-4">
        {/* Левый низ: активная машина и покрытие под колёсами */}
        <div className="flex flex-col gap-1.5">
          {telemetry.nearbyZone && (
            <div className="pointer-events-auto rounded-lg border border-[#f2b84b]/60 bg-[#141921]/92 px-3 py-1.5 text-xs font-semibold text-[#f3efe5]">
              Зона: <span className="text-[#f2b84b]">{telemetry.nearbyZone.name}</span>
              {telemetry.nearbyZone.kind === 'garage' && (
                <button
                  type="button"
                  onClick={onOpenTuning}
                  className="ml-2 cursor-pointer rounded bg-[#f2b84b] px-2 py-0.5 text-[11px] font-bold text-[#15181d]"
                >
                  Войти [T]
                </button>
              )}
              {telemetry.nearbyZone.kind === 'dealership' && (
                <button
                  type="button"
                  onClick={onOpenDealership}
                  className="ml-2 cursor-pointer rounded bg-[#d9483b] px-2 py-0.5 text-[11px] font-bold text-white"
                >
                  Автосалон
                </button>
              )}
            </div>
          )}
          <div className="rounded-lg border border-[#f5efe2]/15 bg-[#141921]/84 px-3 py-2 text-xs text-[#e6dfd2]">
            <div className="font-bold text-[#fff8e7]">
              {car.year} {car.name} <span className="text-[#f2b84b]">• {car.drivetrain}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#c2bbb0]">
              <span>Покрытие: {surfaceCfg.name}</span>
              <span>•</span>
              <span className={telemetry.speedIncomeActive ? 'text-[#52c472]' : 'text-[#8c9199]'}>
                {telemetry.speedIncomeActive ? '+доход за скорость' : 'от 20 км/ч'}
              </span>
            </div>
          </div>
        </div>

        {/* Правый низ: приборная панель (зависит от эпохи машины!) */}
        {isRetro ? (
          <div className="flex items-center gap-3 rounded-2xl border-2 border-[#c7ab76]/60 bg-[#1a1612]/92 px-4 py-2.5 shadow-xl">
            {/* Аналоговый SVG-спидометр классики 60-х */}
            <svg width="96" height="96" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="46" fill="#211b15" stroke="#c7ab76" strokeWidth="3" />
              <circle cx="50" cy="50" r="40" fill="none" stroke="#63533d" strokeWidth="1" />
              <path
                d="M 18 72 A 40 40 0 1 1 82 72"
                fill="none"
                stroke="#4d4131"
                strokeWidth="5"
              />
              <path
                d="M 18 72 A 40 40 0 1 1 82 72"
                fill="none"
                stroke="#d95338"
                strokeWidth="5"
                strokeDasharray="195"
                strokeDashoffset={195 - Math.min(1, telemetry.speedKmh / 200) * 195}
              />
              <text x="50" y="56" textAnchor="middle" fill="#f7eedc" fontSize="24" fontWeight="800" className="tabular-nums font-retro">
                {Math.round(telemetry.speedKmh)}
              </text>
              <text x="50" y="72" textAnchor="middle" fill="#c7ab76" fontSize="9" fontWeight="700">
                КМ/Ч
              </text>
            </svg>
            <div className="flex flex-col gap-1 min-w-[96px]">
              <div className="flex items-baseline justify-between">
                <span className="font-retro text-[11px] uppercase text-[#c7ab76]">Передача</span>
                <span className="tabular-nums text-2xl font-black text-[#f7eedc]">{telemetry.gearLabel}</span>
              </div>
              <div className="text-[10px] font-bold uppercase text-[#c7ab76]">
                Об/мин: <span className="tabular-nums text-[#f7eedc]">{Math.round(telemetry.rpm)}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded bg-[#2d251d]">
                <div
                  className={`h-full ${rpmRatio > 0.88 ? 'bg-[#e0483a]' : 'bg-[#d9a441]'}`}
                  style={{ width: `${Math.round(rpmRatio * 100)}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5 text-[9px] font-bold">
                <span className={`rounded px-1 ${telemetry.manualActive ? 'bg-[#d9a441] text-[#15120e]' : 'bg-[#2f2820] text-[#b3a38d]'}`}>
                  {telemetry.manualActive ? 'МКП' : 'АКП'}
                </span>
                {telemetry.absActive && <span className="rounded bg-[#e09d38] px-1 text-black">ABS</span>}
                {telemetry.tcsActive && <span className="rounded bg-[#3fa9f5] px-1 text-black">TCS</span>}
                {telemetry.espActive && <span className="rounded bg-[#52c472] px-1 text-black">ESP</span>}
                {telemetry.aeroEnabled && <span className="rounded bg-[#7b8fa6] px-1 text-white">AERO</span>}
              </div>
              {telemetry.manualActive && (
                <div className="text-[9px] text-[#c7ab76]">
                  Сцепление: {Math.round(telemetry.clutch * 100)}%
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-[#7ec3f5]/40 bg-[#10151d]/92 px-4 py-2.5 shadow-xl">
            <div className="text-right">
              <div className="tabular-nums font-mono-tech text-4xl font-black text-white">
                {Math.round(telemetry.speedKmh)}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#7ec3f5]">KM/H</div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="tabular-nums text-2xl font-black text-[#f2b84b]">{telemetry.gearLabel}</div>
              <div className="h-2 w-24 overflow-hidden rounded bg-[#232b36]">
                <div className="h-full bg-[#7ec3f5]" style={{ width: `${Math.round(rpmRatio * 100)}%` }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
