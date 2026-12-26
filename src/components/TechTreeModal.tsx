import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Compass,
  Lock,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import { CAR_RENDER_IMAGES } from '../data/cardImages';
import { CAR_MAP, JAPAN_CARS } from '../data/cars/japan';
import {
  BlueprintModuleItem,
  JP_BRANCHES,
  JP_COLLECTOR_NODES,
  JP_EPOCHS,
  JP_MAP_NODES,
  NATIONS,
  NationId,
  TechMapCarNode,
} from '../data/techMapCatalog';
import {
  getCarResearchProgress,
  getTechTreeForCar,
  isCarFullyResearched,
} from '../data/techTree';
import { CarBaseSpecs, ModuleBranch, SaveState, TechModuleNode } from '../types/game';
import { BlueprintThumbnail, CarThumbnail, ModuleIcon, NationFlag } from './TechIcons';

interface TechTreeModalProps {
  save: SaveState;
  onClose: () => void;
  onResearchModule: (carId: string, moduleId: string) => void;
  onResearchCar: (carId: string) => void;
  onSelectCar: (carId: string) => void;
  onOpenDealership: () => void;
  onOpenCollectorShop: () => void;
  onOpenTuning: () => void;
}

const CARD_RENDER_IMAGES: Record<string, string> = CAR_RENDER_IMAGES;

const BRANCH_LABELS: Record<ModuleBranch, string> = {
  engine: 'Двигатель',
  transmission: 'Трансмиссия',
  suspension: 'Подвеска',
  tires: 'Шины / Тормоза',
  body: 'Кузов / Аэро',
};

const MODULE_ROWS: ModuleBranch[] = ['engine', 'transmission', 'suspension', 'tires', 'body'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ZOOM_LEVELS = [0.75, 1, 1.25] as const;

// Компактная 3-рядная сетка I–VII эпох (31 знаковая машина без дублей и пересечений)
const CARD_W = 204;
const CARD_H = 128;
const COL_STEP = 256;
const ROW_STEP = 160;
const PAD_LEFT = 28;
const PAD_TOP = 32;
const E1_WIDTH = PAD_LEFT + 2 * COL_STEP - 24;
const E2_WIDTH = 2 * COL_STEP;
const E3_WIDTH = 2 * COL_STEP;
const E4_WIDTH = 2 * COL_STEP;
const E5_WIDTH = 2 * COL_STEP;
const E6_WIDTH = 2 * COL_STEP;
const E7_WIDTH = 2 * COL_STEP + 24;
const DETAILED_WIDTH = E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH + E5_WIDTH + E6_WIDTH + E7_WIDTH;
const MAIN_GRID_H = 516;
const TOTAL_CANVAS_H = MAIN_GRID_H;
const HEADER_H = 42;
const ROADMAP_COL_W = 204;
const ROADMAP_GAP = 16;

const getNodeRect = (node: TechMapCarNode) => ({
  x: PAD_LEFT + node.col * COL_STEP,
  y: PAD_TOP + node.row * ROW_STEP,
  w: CARD_W,
  h: CARD_H,
});

const formatXp = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));
const formatYen = (v: number) => `${v.toLocaleString('ru-RU')} ¥`;

const ALL_JP_NODES_BY_ID: Record<string, TechMapCarNode> = Object.fromEntries(
  [...JP_MAP_NODES, ...JP_COLLECTOR_NODES].map((n) => [n.id, n]),
);

const buildEdgePath = (from: TechMapCarNode, to: TechMapCarNode): string => {
  const a = getNodeRect(from);
  const b = getNodeRect(to);
  const x1 = a.x + a.w;
  const x2 = b.x;
  const sy = a.y + a.h / 2;
  const ty = b.y + b.h / 2;

  if (Math.abs(sy - ty) < 2) {
    return `M ${x1} ${sy} L ${x2} ${ty}`;
  }

  // Все диагональные переходы (Publica -> S600, S600 -> 510) идут через пустой зазор между колонками
  const midX = x1 + 26;
  return `M ${x1} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${x2} ${ty}`;
};

type HoveredModuleItem =
  | { kind: 'module'; node: TechModuleNode; isDone: boolean; reqOk: boolean; canBuy: boolean }
  | { kind: 'blueprint_module'; item: BlueprintModuleItem }
  | {
      kind: 'next_car';
      car: CarBaseSpecs;
      doneCount: number;
      totalCount: number;
      isResearched: boolean;
      isOwned: boolean;
      allModulesDone: boolean;
      canBuy: boolean;
    };

/** Универсальный превью-слот: 2.5D-рендер для готовых карточек, SVG-силуэт для остальных */
const CarCardMedia: React.FC<{
  node: TechMapCarNode;
  color: string;
  className?: string;
}> = ({ node, color, className = '' }) => {
  const renderUrl = CARD_RENDER_IMAGES[node.silhouette];
  if (renderUrl) {
    return (
      <img
        src={renderUrl}
        alt={node.name}
        draggable={false}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        className={`h-full w-full select-none object-cover object-center ${className}`}
      />
    );
  }
  return (
    <div className={`flex h-full w-full items-center justify-center bg-[#151c26] px-2 ${className}`}>
      <BlueprintThumbnail
        silhouette={node.silhouette}
        color={color}
        accentColor={node.accentColor}
        className="h-auto w-full"
      />
    </div>
  );
};

/**
 * Двухэкранное дерево исследований для ПК в стиле World of Tanks:
 * 1) 2D-прокручиваемая «Карта исследований» с 2.5D-карточками (только картинка + название + XP),
 *    флагами наций слева, эпохами I–X (1955–2026) и золотым коллекционным рядом внутри сетки.
 * 2) Экран «Модули машины» при клике по любой карточке.
 */
export const TechTreeModal: React.FC<TechTreeModalProps> = ({
  save,
  onClose,
  onResearchModule,
  onResearchCar,
  onSelectCar,
  onOpenDealership,
  onOpenCollectorShop,
  onOpenTuning,
}) => {
  const [view, setView] = useState<'map' | 'modules'>('map');
  const [selectedNation, setSelectedNation] = useState<NationId>('jp');
  const [selectedMapNodeId, setSelectedMapNodeId] = useState<string>(() => {
    const match = JP_MAP_NODES.find((n) => n.playableCarId === save.activeCarId);
    return match ? match.id : JP_MAP_NODES[0].id;
  });
  const [hoveredMapNode, setHoveredMapNode] = useState<TechMapCarNode | null>(null);
  const [hoveredModule, setHoveredModule] = useState<HoveredModuleItem | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  // Полноценная 2D-прокрутка мышью (зажатая ЛКМ двигает и X, и Y)
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
    moved: false,
  });

  const nation = NATIONS.find((n) => n.id === selectedNation) ?? NATIONS[0];
  const selectedMapNode = ALL_JP_NODES_BY_ID[selectedMapNodeId] ?? JP_MAP_NODES[0];
  const activePlayableId = selectedMapNode.playableCarId ?? null;
  const playableCar = activePlayableId ? CAR_MAP[activePlayableId] : null;
  const playableProg = activePlayableId ? save.cars[activePlayableId] : null;

  const playableModules = useMemo(
    () => (playableCar ? getTechTreeForCar(playableCar) : []),
    [playableCar],
  );

  // Входящие/исходящие связи для подсветки на карте при наведении
  const highlightedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!hoveredMapNode) return set;
    set.add(hoveredMapNode.id);
    for (const p of hoveredMapNode.parents) set.add(p.carId);
    for (const candidate of JP_MAP_NODES) {
      if (candidate.parents.some((p) => p.carId === hoveredMapNode.id)) {
        set.add(candidate.id);
      }
    }
    return set;
  }, [hoveredMapNode]);

  const childMapNodes = useMemo(
    () => JP_MAP_NODES.filter((n) => n.parents.some((p) => p.carId === selectedMapNode.id)),
    [selectedMapNode.id],
  );

  const openCarModules = (nodeId: string) => {
    if (dragState.current.moved) return;
    const resolved =
      ALL_JP_NODES_BY_ID[nodeId] ??
      JP_MAP_NODES.find((n) => n.playableCarId === nodeId);
    setSelectedMapNodeId(resolved ? resolved.id : nodeId);
    setHoveredModule(null);
    setView('modules');
  };

  const scrollToOffset = (left: number, top?: number) => {
    scrollRef.current?.scrollTo({
      left: left * zoom,
      top: top !== undefined ? top * zoom : scrollRef.current.scrollTop,
      behavior: 'smooth',
    });
  };

  const handleMapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollRef.current) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: scrollRef.current.scrollLeft,
      scrollTop: scrollRef.current.scrollTop,
      moved: false,
    };
  };

  const handleMapPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || !scrollRef.current) return;
    const dx = e.clientX - dragState.current.startX;
    const dy = e.clientY - dragState.current.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) dragState.current.moved = true;
    if (dragState.current.moved) {
      scrollRef.current.scrollLeft = dragState.current.scrollLeft - dx;
      scrollRef.current.scrollTop = dragState.current.scrollTop - dy;
    }
  };

  const handleMapPointerUp = () => {
    dragState.current.active = false;
    window.setTimeout(() => {
      dragState.current.moved = false;
    }, 0);
  };

  // Обычное колесо = вертикальный скролл; Shift + колесо = горизонтальный
  const handleMapWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!scrollRef.current) return;
    if (e.shiftKey && Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      scrollRef.current.scrollLeft += e.deltaY;
    }
  };

  const activeCarProg = save.cars[save.activeCarId];
  const activeCar = CAR_MAP[save.activeCarId];

  // Минималистичная карточка в стиле WoT: ТОЛЬКО картинка, название и XP
  const renderMinimalCard = (
    node: TechMapCarNode,
    pos: { left: number; top: number; width: number; height: number },
    isCollector = false,
  ) => {
    const cp = node.playableCarId ? save.cars[node.playableCarId] : null;
    const isHovered = hoveredMapNode?.id === node.id;
    const isLinked = hoveredMapNode ? highlightedNodeIds.has(node.id) : false;
    const isDimmed = hoveredMapNode && !isCollector ? !isLinked : false;
    const branchColor = isCollector
      ? '#d8a64c'
      : JP_BRANCHES.find((b) => b.id === node.branch)?.color ?? '#8b99ad';

    const isOwned = Boolean(cp?.owned);
    const isResearched = Boolean(cp?.researched && !cp.owned);
    const isActiveCar = Boolean(node.playableCarId && node.playableCarId === save.activeCarId);
    const isUnlocked = isOwned || isResearched;

    let borderClass = isCollector
      ? 'border-[#b98e41] hover:border-[#ffd97d]'
      : 'border-[#333f50] hover:border-[#7c90aa]';
    if (isActiveCar) borderClass = 'border-[#6ee08e] shadow-[0_0_12px_rgba(110,224,142,0.35)]';
    else if (isOwned) borderClass = 'border-[#4d9c63] hover:border-[#76d491]';
    else if (isResearched) borderClass = 'border-[#4f86c6] hover:border-[#7eb6f2]';
    else if (node.playableCarId) borderClass = 'border-[#7a6845] hover:border-[#f2b84b]';
    if (isHovered) borderClass = isCollector ? 'border-[#ffe08a]' : 'border-[#f2b84b]';

    const footerBg = isCollector
      ? 'bg-[#211b10]'
      : isOwned
        ? 'bg-[#12291a]'
        : isResearched
          ? 'bg-[#122436]'
          : 'bg-[#0e131b]';

    const mediaStateClass = isUnlocked
      ? 'brightness-100 contrast-[1.03]'
      : isCollector
        ? 'grayscale-[35%] brightness-[0.76] group-hover:grayscale-0 group-hover:brightness-95'
        : 'grayscale-[62%] brightness-[0.58] group-hover:grayscale-[15%] group-hover:brightness-90';

    const xpText = isOwned && cp
      ? `${formatXp(cp.xp)} XP`
      : node.researchXpCost > 0
        ? `${formatXp(node.researchXpCost)} XP`
        : '0 XP';

    return (
      <button
        key={node.id}
        type="button"
        onClick={() => openCarModules(node.id)}
        onMouseEnter={() => setHoveredMapNode(node)}
        onMouseLeave={() => setHoveredMapNode((cur) => (cur?.id === node.id ? null : cur))}
        onFocus={() => setHoveredMapNode(node)}
        style={{
          left: pos.left,
          top: pos.top,
          width: pos.width,
          height: pos.height,
        }}
        className={`group absolute flex cursor-pointer flex-col overflow-hidden rounded-lg border-2 bg-[#151c26] text-left shadow-md transition-opacity ${borderClass} ${
          isDimmed ? 'opacity-35' : 'opacity-100'
        }`}
      >
        {/* Тонкая полоска направления ветки */}
        <div
          className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-[2px]"
          style={{ backgroundColor: isUnlocked ? branchColor : isCollector ? '#b98e41' : '#4a5668' }}
        />

        {/* Иконка статуса в правом верхнем углу (без текстового шума) */}
        <div className="pointer-events-none absolute right-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center">
          {isOwned ? (
            <span className="flex h-full w-full items-center justify-center rounded-full border border-[#72e092]/70 bg-[#153620]/95 text-[#7ef09e]">
              <Check className="h-3 w-3 stroke-[3]" />
            </span>
          ) : isResearched ? (
            <span className="flex h-full w-full items-center justify-center rounded-full border border-[#7ec3f5]/70 bg-[#132b45]/95 text-[#8cd0ff]">
              <ShoppingBag className="h-2.5 w-2.5" />
            </span>
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-full border border-[#4a576a]/60 bg-[#0d121a]/85 text-[#90a0b5]">
              <Lock className="h-2.5 w-2.5" />
            </span>
          )}
        </div>

        {/* 2.5D-изображение (или SVG-силуэт): закрытые машины приглушены и обесцвечены */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <CarCardMedia
            node={node}
            color={cp ? cp.visual.primaryColor : node.color}
            className={`transition-all duration-150 ${mediaStateClass}`}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0d1219]/90 to-transparent" />
        </div>

        {/* Нижняя плашка: только название и опыт */}
        <div className={`flex h-[28px] shrink-0 items-center justify-between gap-2 px-2.5 ${footerBg}`}>
          <span
            className={`truncate text-[11px] font-extrabold tracking-wide ${
              isCollector ? 'text-[#fff0c4]' : isUnlocked ? 'text-[#f7f4ec]' : 'text-[#b7c2d0] group-hover:text-[#f3efe5]'
            }`}
          >
            {node.shortName}
          </span>
          <span
            className={`shrink-0 tabular-nums text-[10px] font-extrabold ${
              isOwned
                ? 'text-[#7ef09e]'
                : isResearched
                  ? 'text-[#8cd0ff]'
                  : isCollector
                    ? 'text-[#e8c673]'
                    : 'text-[#8fa3bd]'
            }`}
          >
            {xpText}
          </span>
        </div>
      </button>
    );
  };

  // Второй экран: модули выбранной машины (рабочие или чертёж эпохи)
  const renderModulesScreen = () => {
    const isPlayable = Boolean(playableCar && playableProg);
    const nextPlayableCars = playableCar
      ? JAPAN_CARS.filter((c) => !c.isCollector && c.requiresCarId === playableCar.id)
      : [];
    const modProgress =
      playableCar && playableProg
        ? getCarResearchProgress(playableCar, playableProg.researchedModules)
        : null;
    const allModulesDone =
      playableCar && playableProg
        ? isCarFullyResearched(playableCar, playableProg.researchedModules)
        : false;

    const parentNodes = selectedMapNode.parents
      .map((p) => ALL_JP_NODES_BY_ID[p.carId])
      .filter((n): n is TechMapCarNode => Boolean(n));

    return (
      <div className="flex flex-1 flex-col gap-3 overflow-hidden p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setView('map');
                setHoveredModule(null);
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f5efe2]/15 bg-[#1d2633] px-3 py-1.5 text-xs font-bold text-[#f5f1e8] hover:border-[#f2b84b] hover:bg-[#253142]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> К карте исследований
            </button>
            <div className="text-xs text-[#9faab8]">
              {nation.name} /{' '}
              {selectedMapNode.isCollector
                ? 'Коллекционный ряд'
                : `Эпоха ${JP_EPOCHS.find((e) => e.id === selectedMapNode.epochId)?.roman ?? 'I'}`}{' '}
              / <span className="font-bold text-[#f5f1e8]">{selectedMapNode.name}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {parentNodes.map((pn) => (
              <button
                key={pn.id}
                type="button"
                onClick={() => openCarModules(pn.id)}
                className="cursor-pointer rounded border border-[#3a4556] bg-[#17202b] px-2.5 py-1 text-[10px] font-semibold text-[#c0cbd9] hover:border-[#7ec3f5] hover:text-white"
              >
                ← {pn.shortName}
              </button>
            ))}
            {childMapNodes.map((cn) => (
              <button
                key={cn.id}
                type="button"
                onClick={() => openCarModules(cn.id)}
                className="flex cursor-pointer items-center gap-1 rounded border border-[#3a4556] bg-[#17202b] px-2.5 py-1 text-[10px] font-semibold text-[#c0cbd9] hover:border-[#f2b84b] hover:text-white"
              >
                {cn.shortName} <ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[264px_1fr] gap-4">
          {/* Левая карточка автомобиля */}
          <div className="flex flex-col justify-between overflow-y-auto rounded-xl border border-[#f5efe2]/15 bg-[#18212c] p-3.5">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="rounded bg-[#f2b84b]/20 px-2 py-0.5 tabular-nums font-bold text-[#f2b84b]">
                  {selectedMapNode.year}
                </span>
                {selectedMapNode.isCollector ? (
                  <span className="rounded bg-[#d8a64c]/25 px-2 py-0.5 text-[10px] font-extrabold text-[#f2cf7c]">
                    КОЛЛЕКЦИЯ
                  </span>
                ) : (
                  <span className="font-bold text-[#7ec3f5]">{selectedMapNode.drivetrain}</span>
                )}
              </div>

              <div className="my-3 h-[132px] overflow-hidden rounded-lg border border-[#f5efe2]/10 bg-[#151c26]">
                <CarCardMedia
                  node={selectedMapNode}
                  color={playableProg ? playableProg.visual.primaryColor : selectedMapNode.color}
                />
              </div>

              <h3 className="text-base font-black text-[#f7f2e7]">{selectedMapNode.name}</h3>
              <p className="text-[11px] text-[#9eb0c4]">{selectedMapNode.code}</p>
              <p className="mt-1 text-[11px] text-[#aeb5be]">{selectedMapNode.bodyHint}</p>

              <div className="mt-3 space-y-1 text-[11px]">
                <div className="flex justify-between border-b border-[#f5efe2]/10 pb-1">
                  <span className="text-[#9fa7b2]">Мощность</span>
                  <span className="tabular-nums font-bold">
                    {playableCar ? playableCar.horsepower : selectedMapNode.powerHp} л.с.
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#f5efe2]/10 pb-1">
                  <span className="text-[#9fa7b2]">Момент</span>
                  <span className="tabular-nums font-bold">
                    {playableCar ? playableCar.torqueNm : selectedMapNode.torqueNm} Н·м
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#f5efe2]/10 pb-1">
                  <span className="text-[#9fa7b2]">Масса</span>
                  <span className="tabular-nums font-bold">
                    {playableCar ? playableCar.massKg : selectedMapNode.weightKg} кг
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#f5efe2]/10 pb-1">
                  <span className="text-[#9fa7b2]">Колёсная база</span>
                  <span className="tabular-nums font-bold">
                    {playableCar ? Math.round(playableCar.wheelbaseM * 1000) : selectedMapNode.wheelbaseMm} мм
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#f5efe2]/10 pb-1">
                  <span className="text-[#9fa7b2]">Цена покупки</span>
                  <span className="tabular-nums font-bold text-[#f2b84b]">
                    {formatYen(playableCar ? playableCar.priceMoney : selectedMapNode.moneyCost)}
                  </span>
                </div>
                {modProgress && (
                  <div className="flex justify-between pt-0.5">
                    <span className="text-[#9fa7b2]">Прокачка</span>
                    <span className="tabular-nums font-bold text-[#6cd989]">
                      {modProgress.done} / {modProgress.total}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {isPlayable && playableCar && playableProg ? (
                playableProg.owned ? (
                  <>
                    {save.activeCarId !== playableCar.id && (
                      <button
                        type="button"
                        onClick={() => onSelectCar(playableCar.id)}
                        className="cursor-pointer rounded-lg bg-[#427ab0] py-2 text-xs font-bold uppercase text-white hover:bg-[#518cc4]"
                      >
                        Выехать
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCar(playableCar.id);
                        onOpenTuning();
                      }}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#f2b84b] py-2 text-xs font-bold uppercase text-[#14181e] hover:bg-[#ffc65d]"
                    >
                      <Wrench className="h-3.5 w-3.5" /> Гараж / Тюнинг
                    </button>
                  </>
                ) : playableProg.researched ? (
                  <button
                    type="button"
                    onClick={onOpenDealership}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#d9483b] py-2.5 text-xs font-bold uppercase text-white hover:bg-[#ec5a4d]"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" /> Выкупить ({formatYen(playableCar.priceMoney)})
                  </button>
                ) : (
                  <div className="rounded-lg border border-[#3a4452] bg-[#131820] p-2.5 text-center text-[11px] text-[#aeb5be]">
                    Открывается после полной прокачки предыдущей машины в игре.
                  </div>
                )
              ) : (
                <div className="rounded-lg border border-dashed border-[#4e5d72] bg-[#121821] p-2.5 text-center text-[11px] text-[#b4c0cf]">
                  Чертёж эпохи. Покупка и выезд откроются после добавления 3D-модели и физики.
                </div>
              )}
            </div>
          </div>

          {/* Правое поле модулей */}
          <div className="flex min-h-0 flex-col justify-between rounded-xl border border-[#f5efe2]/15 bg-[#0f141b] p-4">
            {isPlayable && playableCar && playableProg ? (
              <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
                <div className="flex shrink-0 flex-col gap-3">
                  {MODULE_ROWS.map((branch) => {
                    const nodes = playableModules
                      .filter((m) => m.branch === branch)
                      .sort((a, b) => a.col - b.col);
                    return (
                      <div key={branch} className="flex h-[84px] items-center gap-2">
                        <div className="w-[108px] shrink-0 text-[10px] font-bold uppercase tracking-wider text-[#9ea7b3]">
                          {BRANCH_LABELS[branch]}
                        </div>
                        <div className="flex items-center">
                          {nodes.map((node, ni) => {
                            const isDone = playableProg.researchedModules.includes(node.id);
                            const reqOk = node.requires.every((r) =>
                              playableProg.researchedModules.includes(r),
                            );
                            const canBuy =
                              playableProg.owned && !isDone && reqOk && playableProg.xp >= node.xpCost;
                            return (
                              <React.Fragment key={node.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (canBuy) onResearchModule(playableCar.id, node.id);
                                  }}
                                  onMouseEnter={() =>
                                    setHoveredModule({ kind: 'module', node, isDone, reqOk, canBuy })
                                  }
                                  onFocus={() =>
                                    setHoveredModule({ kind: 'module', node, isDone, reqOk, canBuy })
                                  }
                                  className={`flex h-[84px] w-[96px] shrink-0 flex-col items-center justify-between rounded-lg border-2 p-1.5 transition ${
                                    isDone
                                      ? 'border-[#4d9c63] bg-[#1a2b20]'
                                      : canBuy
                                        ? 'cursor-pointer border-[#6ed98b] bg-[#213827] hover:bg-[#2a4a33]'
                                        : reqOk && playableProg.owned
                                          ? 'border-[#5a6677] bg-[#1b222c] hover:border-[#8fa0b5]'
                                          : 'border-[#2e3642] bg-[#141920] opacity-60 hover:opacity-90'
                                  }`}
                                >
                                  <div className="flex w-full items-center justify-between text-[10px] font-black leading-none">
                                    <span className="text-[#dcd4c4]">
                                      {ROMAN[node.tier] ?? node.tier}
                                    </span>
                                    {!reqOk && !isDone && <Lock className="h-2.5 w-2.5 text-[#7f8894]" />}
                                  </div>
                                  <ModuleIcon moduleId={node.id} className="h-9 w-9" />
                                  <div className="flex w-full items-center justify-center text-[10px] font-extrabold leading-none">
                                    {isDone ? (
                                      <span className="flex items-center gap-0.5 text-[#64d684]">
                                        <Check className="h-3 w-3" /> Изучен
                                      </span>
                                    ) : (
                                      <span
                                        className={`tabular-nums ${
                                          canBuy ? 'text-[#89e8a4]' : 'text-[#7ec3f5]'
                                        }`}
                                      >
                                        {node.xpCost} XP
                                      </span>
                                    )}
                                  </div>
                                </button>
                                {ni < nodes.length - 1 && (
                                  <svg width="26" height="24" viewBox="0 0 26 24" className="shrink-0" aria-hidden="true">
                                    <line
                                      x1="0"
                                      y1="12"
                                      x2="19"
                                      y2="12"
                                      stroke={isDone ? '#4d9c63' : '#4a5566'}
                                      strokeWidth="2"
                                    />
                                    <polygon
                                      points="17,8 25,12 17,16"
                                      fill={isDone ? '#4d9c63' : '#4a5566'}
                                    />
                                  </svg>
                                )}
                              </React.Fragment>
                            );
                          })}
                          {nodes.length === 1 && (
                            <span className="ml-3 rounded border border-dashed border-[#344052] px-2.5 py-1 text-[10px] text-[#7f8c9e]">
                              Нет улучшений эпохи
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {nextPlayableCars.length > 0 && playableProg && modProgress && (
                  <div className="flex shrink-0 items-center">
                    <svg width="36" height="468" viewBox="0 0 36 468" className="shrink-0" aria-hidden="true">
                      {[42, 138, 234, 330, 426].map((y) => (
                        <line
                          key={y}
                          x1="2"
                          y1={y}
                          x2="18"
                          y2={y}
                          stroke={allModulesDone ? '#4d9c63' : '#3c4654'}
                          strokeWidth="2"
                        />
                      ))}
                      <line
                        x1="18"
                        y1="42"
                        x2="18"
                        y2="426"
                        stroke={allModulesDone ? '#4d9c63' : '#3c4654'}
                        strokeWidth="2"
                      />
                      <line
                        x1="18"
                        y1="234"
                        x2="31"
                        y2="234"
                        stroke={allModulesDone ? '#6cd989' : '#566376'}
                        strokeWidth="2.5"
                      />
                      <polygon
                        points="28,228 36,234 28,240"
                        fill={allModulesDone ? '#6cd989' : '#566376'}
                      />
                    </svg>

                    <div className="flex flex-col justify-center gap-3">
                      {nextPlayableCars.map((nextCar) => {
                        const nextProg = save.cars[nextCar.id];
                        if (!nextProg) return null;
                        const canBuyNext = Boolean(
                          !nextProg.researched &&
                            playableProg.owned &&
                            allModulesDone &&
                            playableProg.xp >= nextCar.researchXpCost,
                        );
                        const renderUrl = CARD_RENDER_IMAGES[nextCar.bodyStyle];
                        return (
                          <button
                            key={nextCar.id}
                            type="button"
                            onClick={() => {
                              if (canBuyNext) {
                                onResearchCar(nextCar.id);
                              } else {
                                openCarModules(nextCar.id);
                              }
                            }}
                            onMouseEnter={() =>
                              setHoveredModule({
                                kind: 'next_car',
                                car: nextCar,
                                doneCount: modProgress.done,
                                totalCount: modProgress.total,
                                isResearched: nextProg.researched,
                                isOwned: nextProg.owned,
                                allModulesDone,
                                canBuy: canBuyNext,
                              })
                            }
                            className={`flex w-[204px] cursor-pointer flex-col items-center gap-2 rounded-xl border-2 p-2.5 text-center transition ${
                              nextProg.owned
                                ? 'border-[#4d9c63] bg-[#1a2b20]'
                                : nextProg.researched
                                  ? 'border-[#64a8e8] bg-[#1a2838] hover:bg-[#22354a]'
                                  : canBuyNext
                                    ? 'border-[#6ed98b] bg-[#213827] hover:bg-[#2a4a33]'
                                    : 'border-[#445063] bg-[#161d26] hover:border-[#78889c]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between text-[10px] font-bold">
                              <span className="tabular-nums text-[#f2b84b]">{nextCar.year}</span>
                              {!allModulesDone && !nextProg.researched && (
                                <Lock className="h-3.5 w-3.5 text-[#e69a5c]" />
                              )}
                            </div>
                            <div className="h-[88px] w-full overflow-hidden rounded-lg border border-[#f5efe2]/10 bg-[#151c26]">
                              {renderUrl ? (
                                <img
                                  src={renderUrl}
                                  alt={nextCar.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover object-center"
                                />
                              ) : (
                                <CarThumbnail
                                  bodyStyle={nextCar.bodyStyle}
                                  color={nextProg.visual.primaryColor}
                                />
                              )}
                            </div>
                            <div className="w-full">
                              <div className="text-xs font-black text-[#f7f2e7]">{nextCar.name}</div>
                              <div className="mt-0.5 tabular-nums text-[10px] text-[#aeb6c2]">
                                {nextCar.horsepower} л.с. · {nextCar.massKg} кг
                              </div>
                            </div>
                            {!nextProg.researched && (
                              <div className="w-full space-y-1">
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#242c38]">
                                  <div
                                    className={`h-full transition-all ${
                                      allModulesDone ? 'bg-[#64d684]' : 'bg-[#f2b84b]'
                                    }`}
                                    style={{
                                      width: `${Math.round((modProgress.done / modProgress.total) * 100)}%`,
                                    }}
                                  />
                                </div>
                                <div className="tabular-nums text-[10px] font-semibold text-[#c0c8d4]">
                                  Модули: {modProgress.done} / {modProgress.total}
                                </div>
                              </div>
                            )}
                            <div
                              className={`w-full rounded-md py-1.5 text-[11px] font-extrabold tabular-nums ${
                                nextProg.owned
                                  ? 'bg-[#2a4533] text-[#6cd989]'
                                  : nextProg.researched
                                    ? 'bg-[#25405c] text-[#7ec3f5]'
                                    : canBuyNext
                                      ? 'bg-[#52c472] text-[#0e1a12]'
                                      : 'bg-[#222a36] text-[#9aa5b5]'
                              }`}
                            >
                              {nextProg.owned
                                ? 'В гараже'
                                : nextProg.researched
                                  ? 'К выкупу'
                                  : `${formatXp(nextCar.researchXpCost)} XP`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3 overflow-auto pb-2">
                <div className="flex items-center justify-between rounded-lg border border-dashed border-[#4e5f76] bg-[#161f2b] px-3 py-2 text-[11px] text-[#c5d0de]">
                  <span>
                    Предпросмотр ветки модулей чертежа — покупка и установка включатся после добавления 3D-модели.
                  </span>
                  <span className="rounded bg-[#263244] px-2 py-0.5 text-[10px] font-bold text-[#e6c478]">
                    Только просмотр
                  </span>
                </div>

                {MODULE_ROWS.map((branch) => {
                  const items = (selectedMapNode.blueprintModules ?? []).filter(
                    (m) => m.branch === branch,
                  );
                  if (items.length === 0) {
                    return (
                      <div key={branch} className="flex h-[72px] items-center gap-2 opacity-50">
                        <div className="w-[108px] shrink-0 text-[10px] font-bold uppercase tracking-wider text-[#8d99a8]">
                          {BRANCH_LABELS[branch]}
                        </div>
                        <span className="rounded border border-dashed border-[#2f3a4a] px-3 py-1 text-[10px] text-[#7f8c9e]">
                          Без изменений на чертеже
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div key={branch} className="flex min-h-[82px] items-center gap-2">
                      <div className="w-[108px] shrink-0 text-[10px] font-bold uppercase tracking-wider text-[#9ea7b3]">
                        {BRANCH_LABELS[branch]}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {items.map((item, idx) => {
                          const hasBridge = Boolean(item.isBridgeTo?.length);
                          return (
                            <React.Fragment key={item.id}>
                              <button
                                type="button"
                                onMouseEnter={() => setHoveredModule({ kind: 'blueprint_module', item })}
                                onFocus={() => setHoveredModule({ kind: 'blueprint_module', item })}
                                className={`flex min-h-[82px] w-[178px] flex-col justify-between rounded-lg border p-2 text-left transition ${
                                  hasBridge
                                    ? 'border-[#d8a64c]/70 bg-[#241f15] hover:border-[#f2b84b]'
                                    : 'border-[#384455] bg-[#161e28] hover:border-[#6a7d96]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[9px] font-black text-[#d4cbb8]">
                                    УР. {ROMAN[item.tier] ?? item.tier}
                                  </span>
                                  <ModuleIcon moduleId={item.id} className="h-6 w-6" />
                                </div>
                                <div className="mt-1 text-[11px] font-extrabold leading-tight text-[#f3efe5]">
                                  {item.name}
                                </div>
                                <div className="mt-1 flex items-center justify-between text-[9px] tabular-nums">
                                  <span className="text-[#7ec3f5]">{item.xpCost} XP</span>
                                  <span className="text-[#e6c478]">{formatYen(item.moneyCost)}</span>
                                </div>
                                {hasBridge && (
                                  <div className="mt-1 truncate rounded bg-[#d8a64c]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#f2cf7c]">
                                    Мост → {item.isBridgeTo!.join(', ')}
                                  </div>
                                )}
                              </button>
                              {idx < items.length - 1 && (
                                <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0" aria-hidden="true">
                                  <line x1="0" y1="10" x2="14" y2="10" stroke="#536275" strokeWidth="2" />
                                  <polygon points="12,6 19,10 12,14" fill="#536275" />
                                </svg>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Нижняя панель подробностей при наведении (Экран модулей) */}
            <div className="mt-2 min-h-[72px] rounded-lg border border-[#f5efe2]/12 bg-[#161d26] px-4 py-2 text-xs">
              {!hoveredModule ? (
                <div className="flex h-full items-center text-[#8f9aa8]">
                  Наведите курсор на модуль, чтобы увидеть описание, цену и переход к следующей машине.
                </div>
              ) : hoveredModule.kind === 'module' && playableProg ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg border border-[#f5efe2]/12 bg-[#10151c] p-1.5">
                      <ModuleIcon moduleId={hoveredModule.node.id} className="h-9 w-9" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[#f7f2e7]">{hoveredModule.node.name}</span>
                        <span className="rounded bg-[#273242] px-1.5 py-0.5 text-[10px] font-bold text-[#dcd4c4]">
                          Ур. {hoveredModule.node.tier}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#c2cad4]">{hoveredModule.node.shortDesc}</div>
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-bold">
                    {hoveredModule.isDone ? (
                      <span className="text-[#64d684]">Уже изучено</span>
                    ) : !playableProg.owned ? (
                      <span className="text-[#9aa4b2]">Сначала купите машину</span>
                    ) : !hoveredModule.reqOk ? (
                      <span className="text-[#e68a4d]">Изучите предыдущий модуль</span>
                    ) : hoveredModule.canBuy ? (
                      <span className="text-[#6cd989]">
                        Нажмите для изучения ({hoveredModule.node.xpCost} XP)
                      </span>
                    ) : (
                      <span className="text-[#e6a64c]">
                        Нужно ещё {hoveredModule.node.xpCost - playableProg.xp} XP
                      </span>
                    )}
                  </div>
                </div>
              ) : hoveredModule.kind === 'blueprint_module' ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg border border-[#f5efe2]/12 bg-[#10151c] p-1.5">
                      <ModuleIcon moduleId={hoveredModule.item.id} className="h-8 w-8" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[#f7f2e7]">{hoveredModule.item.name}</span>
                        <span className="rounded bg-[#273242] px-1.5 py-0.5 text-[10px] font-bold text-[#dcd4c4]">
                          Ур. {hoveredModule.item.tier}
                        </span>
                        {hoveredModule.item.isBridgeTo?.length ? (
                          <span className="rounded bg-[#d8a64c]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#f2cf7c]">
                            Открывает: {hoveredModule.item.isBridgeTo.join(', ')}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#c2cad4]">{hoveredModule.item.shortDesc}</div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums text-[11px]">
                    <div className="font-bold text-[#7ec3f5]">{hoveredModule.item.xpCost} XP</div>
                    <div className="text-[#e6c478]">Ориентир: {formatYen(hoveredModule.item.moneyCost)}</div>
                  </div>
                </div>
              ) : hoveredModule.kind === 'next_car' && playableProg ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-[82px] rounded-lg border border-[#f5efe2]/12 bg-[#10151c] p-1">
                      <CarThumbnail bodyStyle={hoveredModule.car.bodyStyle} />
                    </div>
                    <div>
                      <div className="font-extrabold text-[#f7f2e7]">
                        {hoveredModule.car.year} {hoveredModule.car.name}
                      </div>
                      <div className="text-[11px] text-[#c2cad4]">
                        {hoveredModule.car.horsepower} л.с. · {hoveredModule.car.torqueNm} Н·м ·{' '}
                        {hoveredModule.car.massKg} кг · {hoveredModule.car.drivetrain}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#7ec3f5]">
                        Требуются все модули ({hoveredModule.doneCount}/{hoveredModule.totalCount}) · В автосалоне:{' '}
                        {formatYen(hoveredModule.car.priceMoney)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-bold">
                    {hoveredModule.isOwned ? (
                      <span className="text-[#64d684]">В вашем гараже</span>
                    ) : hoveredModule.isResearched ? (
                      <span className="text-[#7ec3f5]">Исследована — доступно в автосалоне</span>
                    ) : !hoveredModule.allModulesDone ? (
                      <span className="text-[#e68a4d]">
                        Изучите все модули ({hoveredModule.doneCount}/{hoveredModule.totalCount})
                      </span>
                    ) : hoveredModule.canBuy ? (
                      <span className="text-[#6cd989]">
                        Нажмите для исследования ({hoveredModule.car.researchXpCost} XP)
                      </span>
                    ) : (
                      <span className="text-[#e6a64c]">
                        Нужно ещё {hoveredModule.car.researchXpCost - playableProg.xp} XP
                      </span>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Первый экран: общая 2D-карта исследований с флагами наций слева
  const renderMapScreen = () => {
    if (!nation.available) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
          <div className="overflow-hidden rounded-lg border-2 shadow-lg" style={{ borderColor: nation.accent }}>
            <NationFlag nationId={nation.id} className="h-20 w-32" />
          </div>
          <div>
            <h3 className="text-2xl font-black tracking-wide text-[#f7f2e7]">{nation.name}</h3>
            <p className="mt-1 text-sm text-[#bcc6d4]">{nation.subtitle}</p>
          </div>
          <div className="max-w-[520px] rounded-xl border border-dashed border-[#4c5a6e] bg-[#141a24]/80 px-5 py-4 text-xs leading-relaxed text-[#b2bece]">
            Ветка этой нации пока в проектировании. Сейчас полностью прорабатывается дерево{' '}
            <strong className="text-[#f7f2e7]">Японии (1955–2026)</strong> с четырьмя направлениями и десятью эпохами.
          </div>
          <button
            type="button"
            onClick={() => setSelectedNation('jp')}
            className="cursor-pointer rounded-lg border border-[#d64545]/70 bg-[#d64545]/20 px-4 py-2 text-xs font-bold text-[#f7f2e7] hover:bg-[#d64545]/35"
          >
            Вернуться к ветке Японии
          </button>
        </div>
      );
    }

    const roadmapEpochs = JP_EPOCHS.filter((e) => !e.detailed);
    const totalMapWidth = DETAILED_WIDTH + roadmapEpochs.length * (ROADMAP_COL_W + ROADMAP_GAP) + 36;
    const totalMapHeight = HEADER_H + TOTAL_CANVAS_H;

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Подпанель: легенда веток, масштаб и быстрые переходы */}
        <div className="flex items-center justify-between gap-3 border-b border-[#f5efe2]/10 bg-[#10161e]/85 px-4 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            {JP_BRANCHES.map((b) => (
              <div key={b.id} className="flex items-center gap-1.5 text-[#c5cfdc]" title={b.desc}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.color }} />
                <span className="font-semibold">{b.label}</span>
              </div>
            ))}
            <span className="h-3 w-px bg-[#2f3b4d]" />
            <div className="flex items-center gap-2.5 text-[10px] text-[#aeb9c8]">
              <span className="flex items-center gap-1">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#153620] text-[#7ef09e]">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                В гараже
              </span>
              <span className="flex items-center gap-1">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#132b45] text-[#8cd0ff]">
                  <ShoppingBag className="h-2 w-2" />
                </span>
                Исследована
              </span>
              <span className="flex items-center gap-1">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#111822] text-[#90a0b5]">
                  <Lock className="h-2 w-2" />
                </span>
                Не исследована
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Кнопки масштаба */}
            <div className="flex items-center gap-1 rounded-md border border-[#2c3747] bg-[#141b25] p-0.5">
              {ZOOM_LEVELS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold tabular-nums transition ${
                    zoom === z
                      ? 'bg-[#d64545] text-white'
                      : 'text-[#aeb9c8] hover:bg-[#1f2938] hover:text-white'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>

            {/* Быстрый переход по эпохам и магазин коллекционных */}
            <div className="flex items-center gap-1">
              {[
                { label: 'I–II', x: 0, y: 0 },
                { label: 'III', x: E1_WIDTH + E2_WIDTH - 40, y: 0 },
                { label: 'IV', x: E1_WIDTH + E2_WIDTH + E3_WIDTH - 40, y: 0 },
                { label: 'V', x: E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH - 40, y: 0 },
                { label: 'VI', x: E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH + E5_WIDTH - 40, y: 0 },
                { label: 'VII', x: E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH + E5_WIDTH + E6_WIDTH - 40, y: 0 },
                { label: 'VIII', x: DETAILED_WIDTH - 40, y: 0 },
                { label: 'IX–X', x: DETAILED_WIDTH + (ROADMAP_COL_W + ROADMAP_GAP) - 40, y: 0 },
              ].map((jmp) => (
                <button
                  key={jmp.label}
                  type="button"
                  onClick={() => scrollToOffset(jmp.x, jmp.y)}
                  className="cursor-pointer whitespace-nowrap rounded border border-[#344052] bg-[#18212c] px-2 py-0.5 text-[10px] font-semibold text-[#cbd4e0] hover:border-[#f2b84b] hover:text-white"
                >
                  {jmp.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onOpenCollectorShop}
                className="ml-2 flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded border border-[#b98e41]/70 bg-[#2b2211] px-2.5 py-0.5 text-[10px] font-bold text-[#f2cf7c] hover:border-[#ffd97d] hover:bg-[#382c16]"
              >
                <ShoppingBag className="h-3 w-3" /> Магазин коллекционных ({JP_COLLECTOR_NODES.length})
              </button>
            </div>
          </div>
        </div>

        {/* Основное 2D-прокручиваемое поле (X и Y) */}
        <div
          ref={scrollRef}
          onPointerDown={handleMapPointerDown}
          onPointerMove={handleMapPointerMove}
          onPointerUp={handleMapPointerUp}
          onPointerLeave={handleMapPointerUp}
          onWheel={handleMapWheel}
          className="relative min-h-0 flex-1 cursor-grab select-none overflow-auto active:cursor-grabbing"
        >
          {/* Внешний бокс соответствует масштабируемому размеру, чтобы полосы прокрутки совпадали с картой */}
          <div
            style={{
              width: totalMapWidth * zoom,
              height: totalMapHeight * zoom,
              position: 'relative',
            }}
          >
            <div
              style={{
                width: totalMapWidth,
                height: totalMapHeight,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              className="relative"
            >
              {/* Заголовки эпох I–X */}
              <div
                style={{ height: HEADER_H }}
                className="flex items-stretch border-b border-[#f5efe2]/12 bg-[#121821]/95"
              >
                <div
                  style={{ width: E1_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/12 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      I
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[0].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[0].years}
                  </span>
                </div>

                <div
                  style={{ width: E2_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/15 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      II
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[1].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[1].years}
                  </span>
                </div>

                <div
                  style={{ width: E3_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/15 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      III
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[2].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[2].years}
                  </span>
                </div>

                <div
                  style={{ width: E4_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/15 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      IV
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[3].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[3].years}
                  </span>
                </div>

                <div
                  style={{ width: E5_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/15 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      V
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[4].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[4].years}
                  </span>
                </div>

                <div
                  style={{ width: E6_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/15 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      VI
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[5].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[5].years}
                  </span>
                </div>

                <div
                  style={{ width: E7_WIDTH }}
                  className="flex shrink-0 items-center justify-between border-r border-[#f5efe2]/15 px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#d64545]/25 px-2 py-0.5 text-xs font-black text-[#f5b4b4]">
                      VII
                    </span>
                    <span className="text-xs font-extrabold tracking-wide text-[#f5f1e8]">
                      {JP_EPOCHS[6].title}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-semibold text-[#9aa8b8]">
                    {JP_EPOCHS[6].years}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-[16px] px-3">
                  {roadmapEpochs.map((ep) => (
                    <div
                      key={ep.id}
                      style={{ width: ROADMAP_COL_W }}
                      className="flex shrink-0 items-center justify-between rounded border border-[#2d3746] bg-[#161e28] px-2.5 py-1"
                    >
                      <span className="text-[11px] font-black text-[#c7d1de]">{ep.roman}</span>
                      <span className="tabular-nums text-[10px] text-[#8d99a8]">{ep.years}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Полотно сетки + коллекционный ряд внутри скролла */}
              <div className="relative flex" style={{ height: TOTAL_CANVAS_H }}>
                {/* Левая детальная область I–VII эпох */}
                <div
                  className="relative shrink-0 border-r border-[#f5efe2]/15"
                  style={{ width: DETAILED_WIDTH }}
                >
                  {/* Вертикальные разделители между Эпохами I / II / III / IV / V / VI / VII */}
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 border-r border-dashed border-[#f5efe2]/12"
                    style={{ left: E1_WIDTH }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 border-r border-dashed border-[#f5efe2]/12"
                    style={{ left: E1_WIDTH + E2_WIDTH }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 border-r border-dashed border-[#f5efe2]/12"
                    style={{ left: E1_WIDTH + E2_WIDTH + E3_WIDTH }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 border-r border-dashed border-[#f5efe2]/12"
                    style={{ left: E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 border-r border-dashed border-[#f5efe2]/12"
                    style={{ left: E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH + E5_WIDTH }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 border-r border-dashed border-[#f5efe2]/12"
                    style={{ left: E1_WIDTH + E2_WIDTH + E3_WIDTH + E4_WIDTH + E5_WIDTH + E6_WIDTH }}
                  />

                  {/* Направляющие полосы 3 веток */}
                  {[
                    { row: 0.0, color: JP_BRANCHES[0].color },
                    { row: 1.0, color: JP_BRANCHES[1].color },
                    { row: 2.0, color: JP_BRANCHES[2].color },
                  ].map((band, idx) => (
                    <div
                      key={idx}
                      className="pointer-events-none absolute left-0 right-0 opacity-[0.045]"
                      style={{
                        top: PAD_TOP + band.row * ROW_STEP - 6,
                        height: CARD_H + 12,
                        background: `linear-gradient(90deg, ${band.color}, transparent 85%)`,
                      }}
                    />
                  ))}

                  {/* SVG-стрелки связей */}
                  <svg
                    className="pointer-events-none absolute inset-0"
                    width={DETAILED_WIDTH}
                    height={MAIN_GRID_H}
                    viewBox={`0 0 ${DETAILED_WIDTH} ${MAIN_GRID_H}`}
                    aria-hidden="true"
                  >
                    <defs>
                      <marker id="ttArrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                        <path d="M0,1 L7,4 L0,7 z" fill="#6b7a8f" />
                      </marker>
                      <marker id="ttArrowHi" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                        <path d="M0,1 L7,4 L0,7 z" fill="#f2b84b" />
                      </marker>
                      <marker id="ttArrowDone" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                        <path d="M0,1 L7,4 L0,7 z" fill="#5ec97c" />
                      </marker>
                    </defs>
                    {JP_MAP_NODES.flatMap((node) =>
                      node.parents.map((p) => {
                        const parent = ALL_JP_NODES_BY_ID[p.carId];
                        if (!parent) return null;
                        const d = buildEdgePath(parent, node);
                        const isHi =
                          hoveredMapNode !== null &&
                          (hoveredMapNode.id === node.id || hoveredMapNode.id === parent.id);
                        const isBothPlayableOwned =
                          Boolean(parent.playableCarId && node.playableCarId) &&
                          Boolean(
                            save.cars[parent.playableCarId!]?.owned &&
                              save.cars[node.playableCarId!]?.researched,
                          );
                        const stroke = isHi ? '#f2b84b' : isBothPlayableOwned ? '#5ec97c' : '#58677a';
                        const markerEnd = isHi
                          ? 'url(#ttArrowHi)'
                          : isBothPlayableOwned
                            ? 'url(#ttArrowDone)'
                            : 'url(#ttArrow)';
                        return (
                          <path
                            key={`${parent.id}->${node.id}`}
                            d={d}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isHi ? 2.8 : 2}
                            strokeLinejoin="round"
                            markerEnd={markerEnd}
                            opacity={hoveredMapNode && !isHi ? 0.22 : 0.95}
                          />
                        );
                      }),
                    )}
                  </svg>

                  {/* Минималистичные карточки I–II эпох */}
                  {JP_MAP_NODES.map((node) => {
                    const rect = getNodeRect(node);
                    return renderMinimalCard(node, {
                      left: rect.x,
                      top: rect.y,
                      width: rect.w,
                      height: rect.h,
                    });
                  })}

                </div>

                {/* Правые колонки дорожной карты VIII–X (2002–2026) */}
                <div className="flex shrink-0 gap-[16px] px-3 pt-6">
                  {roadmapEpochs.map((ep) => (
                    <div
                      key={ep.id}
                      style={{ width: ROADMAP_COL_W, height: MAIN_GRID_H - 42 }}
                      className="flex shrink-0 flex-col gap-3 rounded-xl border border-dashed border-[#303a49] bg-[#131923]/65 p-3"
                    >
                      <div className="border-b border-[#f5efe2]/10 pb-1.5">
                        <div className="text-[11px] font-bold text-[#d5dce6]">{ep.title}</div>
                        <div className="text-[9px] text-[#7f8c9e]">План ветки • без 3D</div>
                      </div>
                      <div className="flex flex-1 flex-col justify-between py-1">
                        {JP_BRANCHES.map((br) => (
                          <div
                            key={br.id}
                            className="rounded-lg border border-[#2a3342] bg-[#171f2a]/90 p-2.5"
                          >
                            <div className="flex items-center gap-1.5 text-[9px] font-bold text-[#8e9cae]">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: br.color }} />
                              <span className="truncate">{br.label}</span>
                            </div>
                            <div className="mt-1.5 text-[11px] font-bold leading-snug text-[#dfe5ee]">
                              {ep.trackHints?.[br.id] ?? '—'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Нижняя панель полной информации при наведении (всё, что убрано с карточек) */}
        <div className="flex min-h-[74px] items-center justify-between gap-4 border-t border-[#f5efe2]/12 bg-[#111720] px-5 py-2 text-xs">
          {!hoveredMapNode ? (
            <div className="flex w-full items-center justify-between text-[#8f9aa8]">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#7ec3f5]" />
                Наведите на карточку, чтобы увидеть год, ТТХ, цену и статус. Клик открывает экран модулей.
              </div>
              <div className="text-[10px] text-[#7f8c9e]">
                ЛКМ: двигать по X/Y · Колесо: вертикаль · Shift+колесо: горизонталь
              </div>
            </div>
          ) : (() => {
            const cp = hoveredMapNode.playableCarId ? save.cars[hoveredMapNode.playableCarId] : null;
            const modP =
              hoveredMapNode.playableCarId && cp
                ? getCarResearchProgress(CAR_MAP[hoveredMapNode.playableCarId], cp.researchedModules)
                : null;
            const statusText = hoveredMapNode.isCollector
              ? 'Коллекционная'
              : hoveredMapNode.playableCarId
                ? cp?.owned
                  ? hoveredMapNode.playableCarId === save.activeCarId
                    ? 'Активна'
                    : 'В гараже'
                  : cp?.researched
                    ? 'К выкупу'
                    : 'В игре'
                : 'Чертёж';

            return (
              <>
                <div className="flex items-center gap-3">
                  <div className="h-[54px] w-[96px] shrink-0 overflow-hidden rounded border border-[#f5efe2]/12 bg-[#151c26]">
                    <CarCardMedia
                      node={hoveredMapNode}
                      color={cp ? cp.visual.primaryColor : hoveredMapNode.color}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-bold text-[#f2b84b]">
                        {hoveredMapNode.year}
                      </span>
                      <span className="font-black text-[#f7f2e7]">{hoveredMapNode.name}</span>
                      <span className="rounded bg-[#253040] px-1.5 py-0.5 text-[10px] font-semibold text-[#c0cbd8]">
                        {hoveredMapNode.code}
                      </span>
                      <span className="rounded bg-[#1e2a38] px-1.5 py-0.5 text-[10px] font-bold text-[#7ec3f5]">
                        {statusText}
                      </span>
                      {hoveredMapNode.isStarter && (
                        <span className="rounded bg-[#52c472]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#7fe69c]">
                          Старт
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 tabular-nums text-[11px] text-[#b8c4d2]">
                      {hoveredMapNode.powerHp} л.с. · {hoveredMapNode.torqueNm} Н·м · {hoveredMapNode.weightKg} кг · база{' '}
                      {hoveredMapNode.wheelbaseMm} мм · {hoveredMapNode.drivetrain} · {hoveredMapNode.bodyHint}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right text-[11px]">
                  <div className="tabular-nums font-bold text-[#f2cf7c]">
                    Цена: {formatYen(hoveredMapNode.moneyCost)}
                    {modP ? ` · Модули: ${modP.done}/${modP.total}` : ''}
                  </div>
                  {hoveredMapNode.parents.length > 0 ? (
                    <div className="mt-0.5 text-[#a9b9cc]">
                      От{' '}
                      <span className="font-bold text-[#e5ebf2]">
                        {ALL_JP_NODES_BY_ID[hoveredMapNode.parents[0].carId]?.shortName ?? '—'}
                      </span>
                      {hoveredMapNode.parents[0].bridgeModuleLabel
                        ? ` (${hoveredMapNode.parents[0].bridgeModuleLabel})`
                        : ''}
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[#7fe69c]">
                      {hoveredMapNode.isCollector ? 'Коллекционный ряд (без доната)' : 'Стартовый вход ветки'}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090d13]/92 p-3">
      <div
        style={{ background: nation.bgTint, borderColor: nation.borderTint }}
        className="flex h-[91vh] max-h-[920px] w-[96vw] max-w-[1540px] overflow-hidden rounded-xl border shadow-2xl"
      >
        {/* Левая вертикальная панель наций */}
        <aside className="flex w-[74px] shrink-0 flex-col items-center gap-2 border-r border-[#f5efe2]/12 bg-[#0d1219]/90 py-3">
          <div className="mb-1 text-[9px] font-bold uppercase tracking-widest text-[#7f8c9e]">
            Нации
          </div>
          {NATIONS.map((n) => {
            const active = n.id === selectedNation;
            return (
              <button
                key={n.id}
                type="button"
                title={`${n.name}${n.available ? '' : ' (в планах)'}`}
                onClick={() => {
                  setSelectedNation(n.id);
                  setHoveredMapNode(null);
                  setHoveredModule(null);
                  if (!n.available) setView('map');
                }}
                className={`relative flex w-[58px] cursor-pointer flex-col items-center gap-1 rounded-lg border py-1.5 transition ${
                  active
                    ? 'bg-[#1d2633] shadow-md'
                    : 'border-transparent bg-transparent opacity-65 hover:bg-[#161e28] hover:opacity-100'
                }`}
                style={{ borderColor: active ? n.accent : 'transparent' }}
              >
                {active && (
                  <span
                    className="absolute -left-[8px] bottom-2 top-2 w-[3px] rounded-r"
                    style={{ backgroundColor: n.accent }}
                  />
                )}
                <div className="overflow-hidden rounded-[2px] shadow-sm">
                  <NationFlag nationId={n.id} className="h-[22px] w-[36px]" />
                </div>
                <span
                  className={`text-[9px] font-extrabold tracking-wider ${
                    active ? 'text-[#f7f2e7]' : 'text-[#9aa6b5]'
                  }`}
                >
                  {n.shortCode}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Основная правая зона */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-4 border-b border-[#f5efe2]/12 bg-[#131922]/85 px-5 py-2.5">
            <div className="flex items-center gap-3">
              <div className="overflow-hidden rounded-[2px] border border-[#f5efe2]/15">
                <NationFlag nationId={nation.id} className="h-6 w-9" />
              </div>
              <div>
                <h2 className="text-base font-black tracking-wide text-[#f7f2e7]">
                  {view === 'map' ? `Исследования • ${nation.name}` : `${selectedMapNode.name} • Модули`}
                </h2>
                <p className="text-[11px] text-[#a6b2c2]">
                  {view === 'map'
                    ? nation.subtitle
                    : selectedMapNode.playableCarId
                      ? 'Рабочее дерево улучшений — все модули открывают следующую машину в игре.'
                      : 'Чертёж эпохи с планом модулей и мостом к следующим автомобилям.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5">
              <div className="text-right text-xs">
                <div className="text-[10px] text-[#98a5b5]">Деньги</div>
                <div className="tabular-nums font-extrabold text-[#f2b84b]">
                  {formatYen(save.money)}
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="text-[10px] text-[#98a5b5]">
                  Опыт {playableCar ? playableCar.name : activeCar.name}
                </div>
                <div className="tabular-nums font-extrabold text-[#7ec3f5]">
                  {(playableProg ? playableProg.xp : activeCarProg.xp).toLocaleString('ru-RU')} XP
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg bg-[#232d3b] p-2 text-[#f3efe5] hover:bg-[#314054]"
                aria-label="Закрыть исследования"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {view === 'map' ? renderMapScreen() : renderModulesScreen()}
        </div>
      </div>
    </div>
  );
};
