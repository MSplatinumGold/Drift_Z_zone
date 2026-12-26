import React, { useState } from 'react';
import { Lock, Plus, Trash2, X } from 'lucide-react';
import { CAR_MAP } from '../data/cars/japan';
import { computeEffectiveCarStats, sanitizeTuningForCar } from '../data/techTree';
import {
  AeroKit,
  PaintFinish,
  RimStyle,
  SaveState,
  TuningSettings,
  VinylLayer,
  VisualCustomization,
} from '../types/game';
import { DynoChart } from './DynoChart';

interface GarageOverlayProps {
  save: SaveState;
  previewMode: 'studio' | 'street';
  onChangePreviewMode: (mode: 'studio' | 'street') => void;
  onUpdateTuning: (patch: Partial<TuningSettings>) => void;
  onUpdateVisual: (patch: Partial<VisualCustomization>) => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (tuning: Partial<TuningSettings>) => void;
  onClose: () => void;
}

type GarageTab = 'dyno' | 'visual' | 'vinyls';

const VINYL_SHAPES: { id: VinylLayer['shape']; label: string }[] = [
  { id: 'stripe_center', label: 'Центр. полоса' },
  { id: 'stripe_side', label: 'Боковая полоса' },
  { id: 'diagonal', label: 'Диагональ' },
  { id: 'circle_num', label: 'Круг с номером' },
  { id: 'rising_sun', label: 'Лучи' },
  { id: 'checkers', label: 'Шашки' },
];

export const GarageOverlay: React.FC<GarageOverlayProps> = ({
  save,
  previewMode,
  onChangePreviewMode,
  onUpdateVisual,
  onClose,
}) => {
  const [tab, setTab] = useState<GarageTab>('dyno');

  const car = CAR_MAP[save.activeCarId];
  const prog = save.cars[car.id];
  const t = sanitizeTuningForCar(car, prog.researchedModules, prog.tuning);
  const stats = computeEffectiveCarStats(car, prog.researchedModules, t);
  const v = prog.visual;

  const addVinyl = (shape: VinylLayer['shape']) => {
    const layer: VinylLayer = {
      id: `v_${Date.now()}`,
      shape,
      color: '#f2ece1',
      x: 0.5,
      y: 0.5,
      scale: 0.9,
      rotation: 0,
      text: '65',
    };
    onUpdateVisual({ vinyls: [...v.vinyls, layer] });
  };

  const updateVinyl = (id: string, patch: Partial<VinylLayer>) => {
    onUpdateVisual({
      vinyls: v.vinyls.map((ly) => (ly.id === id ? { ...ly, ...patch } : ly)),
    });
  };

  const removeVinyl = (id: string) => {
    onUpdateVisual({ vinyls: v.vinyls.filter((ly) => ly.id !== id) });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-stretch justify-end p-3">
      {/* Подсказка управления камерой слева */}
      <div className="pointer-events-auto mr-auto flex flex-col justify-between">
        <div className="flex items-center gap-2 rounded-lg border border-[#f5efe2]/20 bg-[#141921]/90 p-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => onChangePreviewMode('studio')}
            className={`cursor-pointer rounded px-3 py-1 text-xs font-bold ${
              previewMode === 'studio' ? 'bg-[#f2b84b] text-[#14181e]' : 'text-[#d9d2c3] hover:bg-[#242e3b]'
            }`}
          >
            Студия
          </button>
          <button
            type="button"
            onClick={() => onChangePreviewMode('street')}
            className={`cursor-pointer rounded px-3 py-1 text-xs font-bold ${
              previewMode === 'street' ? 'bg-[#f2b84b] text-[#14181e]' : 'text-[#d9d2c3] hover:bg-[#242e3b]'
            }`}
          >
            На улице
          </button>
        </div>
        <div className="rounded bg-[#141921]/80 px-3 py-1.5 text-[11px] text-[#e6dfd2]">
          Тяните мышью — вращать камеру · Колёсико — масштаб
        </div>
      </div>

      {/* Правая панель гаража (компактная, не закрывает машину) */}
      <div className="pointer-events-auto flex h-full w-full max-w-[385px] flex-col overflow-hidden rounded-xl border border-[#f5efe2]/20 bg-[#131921]/95 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5efe2]/12 bg-[#1a222c] px-4 py-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#f2b84b]">
              Гараж • {car.year}
            </div>
            <div className="text-sm font-black text-[#f7f2e7]">{car.name}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-[#252f3d] p-1.5 text-[#f3efe5] hover:bg-[#324054]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Вкладки (ручная настройка временно скрыта до финального этапа) */}
        <div className="grid grid-cols-3 border-b border-[#f5efe2]/12 bg-[#171e27] text-[11px] font-bold">
          {(
            [
              ['dyno', 'Дино'],
              ['visual', 'Стайлинг'],
              ['vinyls', 'Винилы'],
            ] as [GarageTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`cursor-pointer border-b-2 py-2.5 transition ${
                tab === id
                  ? 'border-[#f2b84b] bg-[#1f2834] text-[#f2b84b]'
                  : 'border-transparent text-[#aeb6c2] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {tab === 'dyno' && <DynoChart stats={stats} />}

          {tab === 'visual' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[#d9d2c3]">Основной цвет</span>
                  <input
                    type="color"
                    value={v.primaryColor}
                    onChange={(e) => onUpdateVisual({ primaryColor: e.target.value })}
                    className="h-8 w-full cursor-pointer rounded border border-[#3d4756] bg-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-[#d9d2c3]">Второй цвет</span>
                  <input
                    type="color"
                    value={v.secondaryColor}
                    onChange={(e) => onUpdateVisual({ secondaryColor: e.target.value })}
                    className="h-8 w-full cursor-pointer rounded border border-[#3d4756] bg-transparent"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between rounded bg-[#1a212b] px-3 py-2">
                <span>Двухцветная покраска</span>
                <input
                  type="checkbox"
                  checked={v.twoTone}
                  onChange={(e) => onUpdateVisual({ twoTone: e.target.checked })}
                  className="accent-[#f2b84b]"
                />
              </label>

              <div>
                <div className="mb-1 text-[11px] font-semibold text-[#d9d2c3]">Покрытие кузова</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['gloss', 'Глянец'],
                      ['metallic', 'Металлик'],
                      ['matte', 'Матовый'],
                      ['pearl', 'Перламутр'],
                      ['chrome', 'Хром'],
                    ] as [PaintFinish, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdateVisual({ paintFinish: id })}
                      className={`cursor-pointer rounded py-1.5 text-[10px] font-bold ${
                        v.paintFinish === id ? 'bg-[#f2b84b] text-[#14181e]' : 'bg-[#252e3a] text-[#e6dfd2]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-semibold text-[#d9d2c3]">Обвес</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['stock', 'Сток'],
                      ['street_lip', 'Передняя губа'],
                      ['gt_wing', 'Утиный хвост'],
                      ['wide_rally', 'Ралли-фендеры'],
                    ] as [AeroKit, string][]
                  ).map(([id, label]) => {
                    const ok = stats.unlockedKits.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={!ok}
                        onClick={() => onUpdateVisual({ aeroKit: id })}
                        className={`rounded py-1.5 text-[10px] font-bold ${
                          v.aeroKit === id
                            ? 'bg-[#f2b84b] text-[#14181e]'
                            : ok
                              ? 'cursor-pointer bg-[#252e3a] text-[#e6dfd2]'
                              : 'cursor-not-allowed bg-[#1a2027] text-[#66707d]'
                        }`}
                      >
                        {label} {!ok && '🔒'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-semibold text-[#d9d2c3]">Диски</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['steel_classic', 'Классика'],
                      ['spoke_5', '5 спиц'],
                      ['mesh_vintage', 'Сетка'],
                      ['deep_dish', 'Полка'],
                    ] as [RimStyle, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdateVisual({ rimStyle: id })}
                      className={`cursor-pointer rounded py-1.5 text-[10px] font-bold ${
                        v.rimStyle === id ? 'bg-[#f2b84b] text-[#14181e]' : 'bg-[#252e3a] text-[#e6dfd2]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block">
                  <div className="flex justify-between text-[11px]">
                    <span>Радиус дисков</span>
                    <span className="tabular-nums text-[#f2b84b]">{Math.round(v.rimSize * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.18}
                    step={0.02}
                    value={v.rimSize}
                    onChange={(e) => onUpdateVisual({ rimSize: parseFloat(e.target.value) })}
                    className="w-full accent-[#f2b84b]"
                  />
                </label>
                <label className="block">
                  <div className="flex justify-between text-[11px]">
                    <span>Вылет колёс</span>
                    <span className="tabular-nums text-[#f2b84b]">{Math.round(v.wheelOffset * 100)} см</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.1}
                    step={0.01}
                    value={v.wheelOffset}
                    onChange={(e) => onUpdateVisual({ wheelOffset: parseFloat(e.target.value) })}
                    className="w-full accent-[#f2b84b]"
                  />
                </label>
                <label className="block">
                  <div className="flex justify-between text-[11px]">
                    <span>Тонировка стёкол</span>
                    <span className="tabular-nums text-[#f2b84b]">{Math.round(v.windowTint * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.95}
                    step={0.05}
                    value={v.windowTint}
                    onChange={(e) => onUpdateVisual({ windowTint: parseFloat(e.target.value) })}
                    className="w-full accent-[#f2b84b]"
                  />
                </label>
              </div>

              <div className={`grid gap-2 ${car.hudTheme === 'retro_60s' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#b7b0a2]">Цвет дисков</span>
                  <input
                    type="color"
                    value={v.rimColor}
                    onChange={(e) => onUpdateVisual({ rimColor: e.target.value })}
                    className="h-7 w-full cursor-pointer rounded bg-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#b7b0a2]">Цвет фар</span>
                  <input
                    type="color"
                    value={v.headlightColor}
                    onChange={(e) => onUpdateVisual({ headlightColor: e.target.value })}
                    className="h-7 w-full cursor-pointer rounded bg-transparent"
                  />
                </label>
                {car.hudTheme !== 'retro_60s' && (
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#b7b0a2]">Цвет неона</span>
                    <input
                      type="color"
                      value={v.neonColor}
                      onChange={(e) => onUpdateVisual({ neonColor: e.target.value })}
                      className="h-7 w-full cursor-pointer rounded bg-transparent"
                    />
                  </label>
                )}
              </div>

              {car.hudTheme !== 'retro_60s' && (
                <label className="flex items-center justify-between rounded bg-[#1a212b] px-3 py-2">
                  <span>Неоновая подсветка днища</span>
                  <input
                    type="checkbox"
                    checked={v.neonEnabled}
                    onChange={(e) => onUpdateVisual({ neonEnabled: e.target.checked })}
                    className="accent-[#f2b84b]"
                  />
                </label>
              )}
            </div>
          )}

          {tab === 'vinyls' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {VINYL_SHAPES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => addVinyl(s.id)}
                    className="flex cursor-pointer items-center justify-center gap-1 rounded bg-[#252e3a] py-1.5 text-[10px] font-bold text-[#f3efe5] hover:bg-[#324052]"
                  >
                    <Plus className="h-3 w-3 text-[#f2b84b]" /> {s.label}
                  </button>
                ))}
              </div>

              {v.vinyls.length === 0 ? (
                <div className="rounded border border-dashed border-[#3b4554] p-4 text-center text-[11px] text-[#98a2b0]">
                  Слоёв пока нет — добавьте полосу, лучи или номер.
                </div>
              ) : (
                <div className="space-y-2">
                  {v.vinyls.map((ly) => (
                    <div key={ly.id} className="space-y-2 rounded-lg border border-[#f5efe2]/12 bg-[#1a212b] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#f2b84b]">
                          {VINYL_SHAPES.find((s) => s.id === ly.shape)?.label}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={ly.color}
                            onChange={(e) => updateVinyl(ly.id, { color: e.target.value })}
                            className="h-6 w-8 cursor-pointer rounded bg-transparent"
                          />
                          <button
                            type="button"
                            onClick={() => removeVinyl(ly.id)}
                            className="cursor-pointer text-[#e0584a] hover:text-[#ff786a]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <label>
                          X
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={ly.x}
                            onChange={(e) => updateVinyl(ly.id, { x: parseFloat(e.target.value) })}
                            className="w-full accent-[#f2b84b]"
                          />
                        </label>
                        <label>
                          Y
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={ly.y}
                            onChange={(e) => updateVinyl(ly.id, { y: parseFloat(e.target.value) })}
                            className="w-full accent-[#f2b84b]"
                          />
                        </label>
                        <label>
                          Масштаб
                          <input
                            type="range"
                            min={0.3}
                            max={2.2}
                            step={0.05}
                            value={ly.scale}
                            onChange={(e) => updateVinyl(ly.id, { scale: parseFloat(e.target.value) })}
                            className="w-full accent-[#f2b84b]"
                          />
                        </label>
                        <label>
                          Угол
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={5}
                            value={ly.rotation}
                            onChange={(e) => updateVinyl(ly.id, { rotation: parseFloat(e.target.value) })}
                            className="w-full accent-[#f2b84b]"
                          />
                        </label>
                      </div>
                      {ly.shape === 'circle_num' && (
                        <input
                          value={ly.text ?? '65'}
                          maxLength={3}
                          onChange={(e) => updateVinyl(ly.id, { text: e.target.value })}
                          className="w-full rounded border border-[#3d4756] bg-[#10151c] px-2 py-1 text-xs text-white"
                          placeholder="Номер"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
