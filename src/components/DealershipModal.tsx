import React, { useMemo, useState } from 'react';
import { Check, Lock, ShoppingBag, X } from 'lucide-react';
import { CAR_RENDER_IMAGES } from '../data/cardImages';
import { CAR_MAP, JAPAN_CARS } from '../data/cars/japan';
import { getCarResearchProgress, isCarFullyResearched } from '../data/techTree';
import { CarBaseSpecs, SaveState } from '../types/game';
import { CarThumbnail } from './TechIcons';

interface DealershipModalProps {
  save: SaveState;
  initialTab?: 'main' | 'collector';
  onClose: () => void;
  onBuyCar: (carId: string) => void;
  onSelectCar: (carId: string) => void;
}

type CollectorFilter = 'all' | 'rare' | 'classic' | 'utility';

const COLLECTOR_CATEGORY_LABELS: Record<NonNullable<CarBaseSpecs['collectorCategory']>, string> = {
  rare: 'Редкая',
  classic: 'Классика',
  utility: 'Пикап',
};

const COLLECTOR_FILTERS: { id: CollectorFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'rare', label: 'Редкие' },
  { id: 'classic', label: 'Классика' },
  { id: 'utility', label: 'Пикапы' },
];

export const DealershipModal: React.FC<DealershipModalProps> = ({
  save,
  initialTab = 'main',
  onClose,
  onBuyCar,
  onSelectCar,
}) => {
  const [tab, setTab] = useState<'main' | 'collector'>(initialTab);
  const [collectorFilter, setCollectorFilter] = useState<CollectorFilter>('all');

  const mainCars = useMemo(
    () => JAPAN_CARS.filter((c) => !c.isCollector).sort((a, b) => a.priceMoney - b.priceMoney),
    [],
  );

  const collectorCars = useMemo(() => {
    const list = JAPAN_CARS.filter((c) => Boolean(c.isCollector));
    const filtered =
      collectorFilter === 'all' ? list : list.filter((c) => c.collectorCategory === collectorFilter);
    return filtered.sort((a, b) => a.priceMoney - b.priceMoney);
  }, [collectorFilter]);

  const collectorTotalCount = useMemo(
    () => JAPAN_CARS.filter((c) => Boolean(c.isCollector)).length,
    [],
  );

  const visibleCars = tab === 'main' ? mainCars : collectorCars;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0c1016]/86 p-4">
      <div className="flex max-h-[88vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-xl border border-[#f5efe2]/15 bg-[#141a22] shadow-2xl">
        {/* Шапка автосалона / магазина коллекционных */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#f5efe2]/10 bg-[#18202a] px-5 py-3.5">
          <div>
            <h2 className="text-lg font-extrabold text-[#f7f2e7]">
              {tab === 'main' ? 'Автосалон «Япония»' : 'Магазин коллекционных'}
            </h2>
            <p className="text-xs text-[#a5aebc]">
              {tab === 'main'
                ? 'Основная ветка: гоночные и среднеклассные модели, покупка после исследования.'
                : 'Редкие, нишевые и утилитарные модели — пока доступны все сразу, условия добавятся позже.'}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="tabular-nums text-sm font-bold text-[#f2b84b]">
              {save.money.toLocaleString('ru-RU')} ¥
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть магазин"
              className="cursor-pointer rounded-lg bg-[#252f3d] p-2 text-[#f3efe5] hover:bg-[#324054]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Переключатель магазинов + фильтр для коллекции */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#f5efe2]/10 bg-[#121821] px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#0d1219] p-1">
            <button
              type="button"
              onClick={() => setTab('main')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${
                tab === 'main'
                  ? 'bg-[#263242] text-[#f7f2e7]'
                  : 'text-[#9aa6b5] hover:text-[#e7e2d6]'
              }`}
            >
              Основная ветка ({mainCars.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('collector')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors ${
                tab === 'collector'
                  ? 'bg-[#362b16] text-[#f2cf7c]'
                  : 'text-[#9aa6b5] hover:text-[#f2cf7c]'
              }`}
            >
              Коллекционные ({collectorTotalCount})
            </button>
          </div>

          {tab === 'collector' && (
            <div className="flex items-center gap-1 rounded-lg bg-[#0d1219] p-1">
              {COLLECTOR_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCollectorFilter(f.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    collectorFilter === f.id
                      ? 'bg-[#2a3442] text-[#f7f2e7]'
                      : 'text-[#8e9cae] hover:text-[#e2e7ee]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Сетка карточек с 2.5D-рендерами */}
        <div className="grid min-h-0 flex-1 auto-rows-max content-start gap-4 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleCars.map((car) => {
            const p = save.cars[car.id];
            const isCollector = Boolean(car.isCollector);
            const prevCarSpec = !isCollector && car.requiresCarId ? CAR_MAP[car.requiresCarId] : null;
            const prevProg = !isCollector && car.requiresCarId ? save.cars[car.requiresCarId] : null;
            const prevFullOk =
              isCollector ||
              !prevCarSpec ||
              !prevProg ||
              isCarFullyResearched(prevCarSpec, prevProg.researchedModules);
            const prevCounts =
              prevCarSpec && prevProg
                ? getCarResearchProgress(prevCarSpec, prevProg.researchedModules)
                : null;
            const canBuy =
              !p.owned &&
              save.money >= car.priceMoney &&
              (isCollector || (p.researched && prevFullOk));
            const renderUrl = CAR_RENDER_IMAGES[car.bodyStyle];
            const catLabel = car.collectorCategory
              ? COLLECTOR_CATEGORY_LABELS[car.collectorCategory]
              : null;

            return (
              <div
                key={car.id}
                className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-[#19212c] transition-colors ${
                  isCollector ? 'border-[#b98e41]/35' : 'border-[#f5efe2]/12'
                }`}
              >
                <div>
                  {/* 2.5D студийный рендер (соотношение 16:9 без обрезки кузова) */}
                  <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#151c26]">
                    {renderUrl ? (
                      <img
                        src={renderUrl}
                        alt={car.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-3">
                        <CarThumbnail bodyStyle={car.bodyStyle} color={p.visual.primaryColor} />
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#19212c] to-transparent" />
                  </div>

                  <div className="px-4 pt-2">
                    {/* Чистая текстовая метастрока без плашек */}
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9aa6b5] tabular-nums">
                      <span className={isCollector ? 'text-[#e8c673]' : 'text-[#d8dee6]'}>
                        {car.year}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{car.drivetrain}</span>
                      {catLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#c9a962]">{catLabel}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="text-[#f2b84b]">×{car.earningsMultiplier.toFixed(2)}</span>
                    </div>

                    <h3 className="mt-1 text-base font-black text-[#f7f2e7]">{car.name}</h3>
                    <p className="mb-3 text-[11px] text-[#9aa6b5]">{car.subtitle}</p>

                    <div className="grid grid-cols-3 gap-2 border-t border-[#f5efe2]/10 pt-2.5 text-[11px] tabular-nums">
                      <div>
                        <div className="text-[10px] text-[#8390a1]">Мощность</div>
                        <div className="font-bold text-[#e7e2d6]">{car.horsepower} л.с.</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8390a1]">Момент</div>
                        <div className="font-bold text-[#e7e2d6]">{car.torqueNm} Н·м</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8390a1]">Масса</div>
                        <div className="font-bold text-[#e7e2d6]">{car.massKg} кг</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-3.5">
                  {p.owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCar(car.id);
                        onClose();
                      }}
                      className={`flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg py-2 text-xs font-bold ${
                        save.activeCarId === car.id
                          ? 'bg-[#26382b] text-[#7ae096]'
                          : 'bg-[#366491] text-white hover:bg-[#4378ab]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {save.activeCarId === car.id ? 'Активна' : 'Выбрать'}
                    </button>
                  ) : !isCollector && !prevFullOk ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-lg bg-[#242c37] py-2 text-center text-[11px] font-semibold text-[#e6a468]">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Прокачайте {prevCarSpec?.name} ({prevCounts?.done}/{prevCounts?.total})
                      </span>
                    </div>
                  ) : !isCollector && !p.researched ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-lg bg-[#242c37] py-2 text-xs font-semibold text-[#8f9cae]">
                      <Lock className="h-3.5 w-3.5" /> Не исследована в ветке
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => onBuyCar(car.id)}
                      className={`flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg py-2 text-xs font-bold tabular-nums ${
                        canBuy
                          ? isCollector
                            ? 'cursor-pointer bg-[#d8a64c] text-[#17130c] hover:bg-[#e8b95d]'
                            : 'cursor-pointer bg-[#f2b84b] text-[#15181e] hover:bg-[#ffc65d]'
                          : 'cursor-not-allowed bg-[#2b323d] text-[#85909f]'
                      }`}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Купить · {car.priceMoney.toLocaleString('ru-RU')} ¥
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
