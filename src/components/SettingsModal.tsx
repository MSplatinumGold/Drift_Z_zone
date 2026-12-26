import React, { useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { exportSaveJson, getGraphicsPresetConfig } from '../state/saveManager';
import {
  GraphicsPreset,
  KeyBindings,
  SaveState,
  TextureFilterMode,
  TimeOfDayMode,
  WeatherMode,
} from '../types/game';

interface SettingsModalProps {
  save: SaveState;
  onUpdate: (patch: Partial<SaveState>) => void;
  onImportJson: (raw: string) => void;
  onResetSave: () => void;
  onClose: () => void;
}

const KEY_LABELS: Record<keyof KeyBindings, string> = {
  throttle: 'Газ',
  brake: 'Тормоз / Задний ход',
  left: 'Влево',
  right: 'Вправо',
  handbrake: 'Ручной тормоз',
  reset: 'Сброс машины',
  camera: 'Смена камеры',
  tuning: 'Гараж / Тюнинг',
  techTree: 'Дерево прокачки',
  lights: 'Фары',
  mute: 'Мут звука',
  nos: 'Закись азота (NOS)',
  gearUp: 'Передача + (резерв)',
  gearDown: 'Передача - (резерв)',
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  onUpdate,
  onImportJson,
  onResetSave,
  onClose,
}) => {
  const [rebindingKey, setRebindingKey] = useState<keyof KeyBindings | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const handleBind = (key: keyof KeyBindings) => {
    setRebindingKey(key);
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onUpdate({ keyBindings: { ...save.keyBindings, [key]: e.code } });
      setRebindingKey(null);
      window.removeEventListener('keydown', handler, true);
    };
    window.addEventListener('keydown', handler, true);
  };

  const handleExport = () => {
    const blob = new Blob([exportSaveJson(save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'drift_tech_jp_save.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJson(String(reader.result ?? ''));
        setImportMsg('Сохранение загружено.');
      } catch (err) {
        setImportMsg(`Ошибка: ${(err as Error).message}`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0c1016]/86 p-4">
      <div className="flex max-h-[90vh] w-full max-w-[820px] flex-col overflow-hidden rounded-xl border border-[#f5efe2]/20 bg-[#141a22] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5efe2]/12 bg-[#1a222c] px-5 py-3">
          <h2 className="text-lg font-extrabold text-[#f7f2e7]">Настройки</h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-[#252f3d] p-1.5 text-[#f3efe5] hover:bg-[#324054]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 text-xs md:grid-cols-2">
          {/* ГРАФИКА */}
          <div className="space-y-3 rounded-lg border border-[#f5efe2]/12 bg-[#1a212b] p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#f2b84b]">
              Графика и текстуры
            </h3>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    onUpdate({
                      graphics: {
                        ...getGraphicsPresetConfig(p),
                        carStyle: save.graphics.carStyle === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel',
                      },
                    })
                  }
                  className={`cursor-pointer rounded py-1.5 text-[10px] font-bold uppercase ${
                    save.graphics.preset === p
                      ? 'bg-[#f2b84b] text-[#14181e]'
                      : 'bg-[#252e3a] text-[#e6dfd2]'
                  }`}
                >
                  {p === 'low' ? 'Низкие' : p === 'medium' ? 'Средние' : p === 'high' ? 'Высокие' : 'Ультра'}
                </button>
              ))}
            </div>

            <div>
              <div className="mb-1 text-[11px] text-[#c7c0b3]">Стиль кузова (Эпоха V — для VI–VII всегда гибрид)</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdate({ graphics: { ...save.graphics, carStyle: 'voxel' } })}
                  className={`cursor-pointer rounded py-1.5 text-[10px] font-bold ${
                    save.graphics.carStyle !== 'voxel_hybrid'
                      ? 'bg-[#f2b84b] text-[#14181e]'
                      : 'bg-[#252e3a] text-[#e6dfd2]'
                  }`}
                >
                  Старый воксель
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ graphics: { ...save.graphics, carStyle: 'voxel_hybrid' } })}
                  className={`cursor-pointer rounded py-1.5 text-[10px] font-bold ${
                    save.graphics.carStyle === 'voxel_hybrid'
                      ? 'bg-[#7ec3f5] text-[#14181e]'
                      : 'bg-[#252e3a] text-[#e6dfd2]'
                  }`}
                >
                  Гибридный воксель
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] text-[#c7c0b3]">Фильтрация / мип-мапы</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['pixel_sharp', 'Пиксель'],
                    ['pixel_mip', 'Мип-мапы'],
                    ['smooth', 'Сглаженно'],
                  ] as [TextureFilterMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdate({ graphics: { ...save.graphics, textureFilter: m } })}
                    className={`cursor-pointer rounded py-1 text-[10px] font-bold ${
                      save.graphics.textureFilter === m
                        ? 'bg-[#7ec3f5] text-[#0e151d]'
                        : 'bg-[#252e3a] text-[#e6dfd2]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <div className="flex justify-between">
                <span>Дальность прорисовки</span>
                <span className="tabular-nums text-[#f2b84b]">{save.graphics.drawDistance} м</span>
              </div>
              <input
                type="range"
                min={250}
                max={1200}
                step={50}
                value={save.graphics.drawDistance}
                onChange={(e) =>
                  onUpdate({ graphics: { ...save.graphics, drawDistance: Number(e.target.value) } })
                }
                className="w-full accent-[#f2b84b]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between">
                <span>Плотность растительности</span>
                <span className="tabular-nums text-[#f2b84b]">{Math.round(save.graphics.foliageDensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={save.graphics.foliageDensity}
                onChange={(e) =>
                  onUpdate({ graphics: { ...save.graphics, foliageDensity: Number(e.target.value) } })
                }
                className="w-full accent-[#f2b84b]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between">
                <span>Масштаб разрешения</span>
                <span className="tabular-nums text-[#f2b84b]">{Math.round(save.graphics.renderScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.25}
                step={0.05}
                value={save.graphics.renderScale}
                onChange={(e) =>
                  onUpdate({ graphics: { ...save.graphics, renderScale: Number(e.target.value) } })
                }
                className="w-full accent-[#f2b84b]"
              />
            </label>

            <div>
              <div className="mb-1 text-[11px] text-[#c7c0b3]">Отражения кузова</div>
              <select
                value={save.graphics.reflections}
                onChange={(e) =>
                  onUpdate({
                    graphics: {
                      ...save.graphics,
                      reflections: e.target.value as SaveState['graphics']['reflections'],
                    },
                  })
                }
                className="w-full rounded border border-[#3d4756] bg-[#10151c] px-2 py-1.5 text-white"
              >
                <option value="studio">Студийная карта (быстро)</option>
                <option value="dynamic_low">Динамические (средне)</option>
                <option value="dynamic_high">Динамические (ультра)</option>
              </select>
            </div>
          </div>

          {/* АТМОСФЕРА И ЗВУК */}
          <div className="space-y-3 rounded-lg border border-[#f5efe2]/12 bg-[#1a212b] p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#f2b84b]">
              Время суток, погода и звук
            </h3>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['day', 'День'],
                  ['sunset', 'Закат'],
                  ['night', 'Ночь'],
                ] as [TimeOfDayMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdate({ timeOfDay: m, dayCycleAuto: false })}
                  className={`cursor-pointer rounded py-1.5 text-[10px] font-bold ${
                    save.timeOfDay === m && !save.dayCycleAuto
                      ? 'bg-[#f2b84b] text-[#14181e]'
                      : 'bg-[#252e3a] text-[#e6dfd2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between">
              <span>Автоматический цикл дня/ночи</span>
              <input
                type="checkbox"
                checked={save.dayCycleAuto}
                onChange={(e) => onUpdate({ dayCycleAuto: e.target.checked })}
                className="accent-[#f2b84b]"
              />
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['clear', 'Ясно'],
                  ['rain', 'Дождь'],
                  ['fog', 'Туман'],
                ] as [WeatherMode, string][]
              ).map(([w, label]) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onUpdate({ weather: w })}
                  className={`cursor-pointer rounded py-1.5 text-[10px] font-bold ${
                    save.weather === w ? 'bg-[#7ec3f5] text-[#0e151d]' : 'bg-[#252e3a] text-[#e6dfd2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#f5efe2]/10 pt-3">
              {(['master', 'engine', 'tires', 'effects'] as const).map((ch) => (
                <label key={ch} className="block">
                  <div className="flex justify-between">
                    <span>
                      {ch === 'master'
                        ? 'Общая громкость'
                        : ch === 'engine'
                          ? 'Двигатель'
                          : ch === 'tires'
                            ? 'Шины'
                            : 'Эффекты / UI'}
                    </span>
                    <span className="tabular-nums text-[#f2b84b]">{Math.round(save.audio[ch] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={save.audio[ch]}
                    onChange={(e) =>
                      onUpdate({ audio: { ...save.audio, [ch]: Number(e.target.value) } })
                    }
                    className="w-full accent-[#f2b84b]"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* АССИСТЕНТЫ И ГЕЙМПАД */}
          <div className="space-y-2.5 rounded-lg border border-[#f5efe2]/12 bg-[#1a212b] p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#f2b84b]">
              Помощники и геймпад
            </h3>
            {(
              [
                ['abs', 'ABS (антиблокировка)'],
                ['tcs', 'TCS (антибукс)'],
                ['esp', 'ESP (стабилизация)'],
                ['autoCountersteer', 'Авто-контрруление'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={save.assists[k]}
                  onChange={(e) => onUpdate({ assists: { ...save.assists, [k]: e.target.checked } })}
                  className="accent-[#f2b84b]"
                />
              </label>
            ))}

            <div className="border-t border-[#f5efe2]/10 pt-2.5">
              <label className="flex items-center justify-between">
                <span>Механическая КПП (только геймпад)</span>
                <input
                  type="checkbox"
                  checked={save.gamepadManualTransmission}
                  onChange={(e) => onUpdate({ gamepadManualTransmission: e.target.checked })}
                  className="accent-[#f2b84b]"
                />
              </label>
              <label className="mt-2 block">
                <div className="flex justify-between text-[11px]">
                  <span>Ось стика сцепления (Gamepad API)</span>
                  <span className="tabular-nums text-[#f2b84b]">Axis {save.gamepadClutchAxis}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={save.gamepadClutchAxis}
                  onChange={(e) => onUpdate({ gamepadClutchAxis: Number(e.target.value) })}
                  className="w-full accent-[#f2b84b]"
                />
              </label>
            </div>
          </div>

          {/* ПЕРЕНАЗНАЧЕНИЕ КЛАВИШ И СЕЙВ */}
          <div className="space-y-3 rounded-lg border border-[#f5efe2]/12 bg-[#1a212b] p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#f2b84b]">
              Управление и сохранение
            </h3>
            <div className="max-h-[175px] space-y-1.5 overflow-y-auto pr-1">
              {(Object.keys(KEY_LABELS) as (keyof KeyBindings)[]).map((k) => (
                <div key={k} className="flex items-center justify-between text-[11px]">
                  <span className="text-[#c7c0b3]">{KEY_LABELS[k]}</span>
                  <button
                    type="button"
                    onClick={() => handleBind(k)}
                    className={`min-w-[88px] cursor-pointer rounded px-2 py-0.5 font-mono-tech text-[10px] font-bold ${
                      rebindingKey === k
                        ? 'bg-[#f2b84b] text-[#14181e]'
                        : 'bg-[#252e3a] text-[#f3efe5] hover:bg-[#324054]'
                    }`}
                  >
                    {rebindingKey === k ? 'Нажми...' : save.keyBindings[k]}
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[#f5efe2]/10 pt-3">
              <button
                type="button"
                onClick={handleExport}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#2c3a4b] px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-[#394b61]"
              >
                <Download className="h-3.5 w-3.5" /> Экспорт JSON
              </button>
              <label className="flex cursor-pointer items-center gap-1 rounded bg-[#2c3a4b] px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-[#394b61]">
                <Upload className="h-3.5 w-3.5" /> Импорт JSON
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <button
                type="button"
                onClick={onResetSave}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#7a2621] px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-[#993029]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Сброс сейва
              </button>
            </div>
            {importMsg && <div className="text-[11px] text-[#7ec3f5]">{importMsg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
