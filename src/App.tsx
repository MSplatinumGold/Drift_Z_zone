import { useCallback, useEffect, useRef, useState } from 'react';
import { DealershipModal } from './components/DealershipModal';
import { DebugPanel } from './components/DebugPanel';
import { GarageOverlay } from './components/GarageOverlay';
import { HudOverlay } from './components/HudOverlay';
import { SettingsModal } from './components/SettingsModal';
import { TechTreeModal } from './components/TechTreeModal';
import { TitleScreen } from './components/TitleScreen';
import { CAR_MAP, JAPAN_CARS } from './data/cars/japan';
import { getTechTreeForCar, isCarFullyResearched, sanitizeTuningForCar } from './data/techTree';
import { GameEngine } from './engine/gameEngine';
import type { CarRenderStyle } from './engine/carBuilder';
import {
  clearSave,
  computePlayerLevel,
  importSaveJson,
  loadSave,
  persistSave,
} from './state/saveManager';
import {
  PerfTelemetry,
  SaveState,
  TuningSettings,
  VehicleTelemetry,
  VisualCustomization,
} from './types/game';

type ActiveModal = 'none' | 'tech_tree' | 'dealership' | 'garage' | 'settings' | 'pause';

const INITIAL_VEHICLE: VehicleTelemetry = {
  speedKmh: 0,
  rpm: 900,
  redlineRpm: 6200,
  gear: 1,
  gearLabel: '1',
  throttle: 0,
  brake: 0,
  steer: 0,
  clutch: 0,
  handbrake: false,
  nosAmount: 1,
  nosActive: false,
  manualActive: false,
  isDrifting: false,
  driftAngleDeg: 0,
  driftBankMoney: 0,
  driftBankXp: 0,
  driftCombo: 1,
  driftTimerRatio: 0,
  driftRisk: 0,
  speedIncomeActive: false,
  absActive: false,
  tcsActive: false,
  espActive: false,
  nearBorderRatio: 0,
  wheels: [],
  pos: [-56, 0, 80],
  yawDeg: 180,
  pitchDeg: 0,
  rollDeg: 0,
  hpCurrent: 45,
  visualDamage: 0,
  headlightsOn: false,
  aeroEnabled: false,
  downforceN: 0,
  nearbyZone: null,
  lastCollisionForce: 0,
  lastRewardText: null,
  lastRewardKind: null,
  lastRewardTs: 0,
};

const INITIAL_PERF: PerfTelemetry = {
  fps: 0,
  frameTimeMs: 0,
  physicsStepMs: 0,
  longTaskCount: 0,
  lastLongTaskMs: 0,
  jsHeapMb: null,
  jsHeapLimitMb: null,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  physicsBodies: 0,
  localStorageKb: 0,
  isSoftwareGl: false,
  gamepadConnected: false,
  gamepadName: 'Не подключён',
  audioState: 'idle',
  multiplayerStatus: 'отложено (Шаг 19)',
  errors: [],
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<SaveState>(() => loadSave());
  const saveRef = useRef(save);
  saveRef.current = save;

  const [started, setStarted] = useState(false);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [dealershipTab, setDealershipTab] = useState<'main' | 'collector'>('main');
  const [garagePreview, setGaragePreview] = useState<'studio' | 'street'>('studio');
  const [debugOpen, setDebugOpen] = useState(false);
  const [vehicle, setVehicle] = useState<VehicleTelemetry>(INITIAL_VEHICLE);
  const [perf, setPerf] = useState<PerfTelemetry>(INITIAL_PERF);

  const commitSave = useCallback((updater: (prev: SaveState) => SaveState) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSave(next);
      engineRef.current?.syncSave(next);
      return next;
    });
  }, []);

  const patchSave = useCallback(
    (patch: Partial<SaveState>) => {
      commitSave((prev) => ({ ...prev, ...patch }));
    },
    [commitSave],
  );

  // Инициализация Three.js + cannon-es один раз в изолированном контейнере
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new GameEngine(el, saveRef.current, {
      onTelemetry: (v, p) => {
        setVehicle(v);
        setPerf(p);
      },
      onReward: (moneyDelta, xpDelta, _reason, activityId, score) => {
        commitSave((prev) => {
          const cid = prev.activeCarId;
          const cp = prev.cars[cid];
          const totalXp = prev.playerTotalXp + xpDelta;
          const nextActs = { ...prev.activities };
          if (activityId) {
            const cur = nextActs[activityId] ?? { id: activityId, bestScore: 0, completedCount: 0 };
            nextActs[activityId] = {
              id: activityId,
              bestScore: Math.max(cur.bestScore, score ?? 0),
              completedCount: cur.completedCount + 1,
              discovered: true,
            };
          }
          return {
            ...prev,
            money: prev.money + moneyDelta,
            playerTotalXp: totalXp,
            playerLevel: computePlayerLevel(totalXp),
            activities: nextActs,
            cars: {
              ...prev.cars,
              [cid]: {
                ...cp,
                xp: cp.xp + xpDelta,
                totalXpEarned: cp.totalXpEarned + xpDelta,
              },
            },
          };
        });
      },
      onOpenTuning: () => setModal((m) => (m === 'garage' ? 'none' : 'garage')),
      onOpenTechTree: () => setModal((m) => (m === 'tech_tree' ? 'none' : 'tech_tree')),
      onTogglePause: () => setModal((m) => (m === 'none' ? 'pause' : 'none')),
      onToggleDebug: () => setDebugOpen((d) => !d),
      onSavePatch: (patch) => patchSave(patch),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Синхронизация режима движка
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!started) {
      engine.setMode('title');
    } else if (modal === 'garage') {
      engine.setMode(garagePreview === 'studio' ? 'garage_studio' : 'garage_street');
    } else if (modal !== 'none') {
      engine.setMode('paused');
    } else {
      engine.setMode('playing');
    }
  }, [started, modal, garagePreview]);

  useEffect(() => {
    engineRef.current?.setDebugOpen(debugOpen);
  }, [debugOpen]);

  const currentCarStyle: CarRenderStyle =
    save.graphics.carStyle === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel';

  const handleChangeCarStyle = (style: CarRenderStyle) => {
    const next: CarRenderStyle = style === 'voxel_hybrid' ? 'voxel_hybrid' : 'voxel';
    patchSave({ graphics: { ...save.graphics, carStyle: next } });
  };

  const handleSelectTestCarById = (id: string) => {
    commitSave((prev) => {
      const cp = prev.cars[id];
      if (!cp) return prev;
      return {
        ...prev,
        activeCarId: id,
        cars: {
          ...prev.cars,
          [id]: { ...cp, researched: true, owned: true },
        },
      };
    });
  };

  const handleSelectHakosukaTest = () => handleSelectTestCarById('jp_nissan_skyline_gtr_1969');

  const handleResearchModule = (carId: string, moduleId: string) => {
    commitSave((prev) => {
      const car = CAR_MAP[carId];
      const cp = prev.cars[carId];
      const node = getTechTreeForCar(car).find((n) => n.id === moduleId);
      if (!node || !cp.owned || cp.researchedModules.includes(moduleId) || cp.xp < node.xpCost) {
        return prev;
      }
      return {
        ...prev,
        cars: {
          ...prev.cars,
          [carId]: {
            ...cp,
            xp: cp.xp - node.xpCost,
            researchedModules: [...cp.researchedModules, moduleId],
          },
        },
      };
    });
  };

  const handleResearchCar = (carId: string) => {
    commitSave((prev) => {
      const car = CAR_MAP[carId];
      if (!car.requiresCarId) return prev;
      const prevCar = prev.cars[car.requiresCarId];
      const target = prev.cars[carId];
      const prevCarSpec = CAR_MAP[car.requiresCarId];
      // Нельзя открыть следующую машину, пока не изучены ВСЕ модули предыдущей
      if (
        target.researched ||
        !isCarFullyResearched(prevCarSpec, prevCar.researchedModules) ||
        prevCar.xp < car.researchXpCost
      ) {
        return prev;
      }
      return {
        ...prev,
        cars: {
          ...prev.cars,
          [car.requiresCarId]: {
            ...prevCar,
            xp: prevCar.xp - car.researchXpCost,
          },
          [carId]: {
            ...target,
            researched: true,
          },
        },
      };
    });
  };

  const handleBuyCar = (carId: string) => {
    commitSave((prev) => {
      const car = CAR_MAP[carId];
      const target = prev.cars[carId];
      if (!car || !target || target.owned || prev.money < car.priceMoney) {
        return prev;
      }
      if (!car.isCollector) {
        const prevFullOk =
          !car.requiresCarId ||
          isCarFullyResearched(CAR_MAP[car.requiresCarId], prev.cars[car.requiresCarId].researchedModules);
        if (!target.researched || !prevFullOk) {
          return prev;
        }
      }
      return {
        ...prev,
        money: prev.money - car.priceMoney,
        activeCarId: carId,
        cars: {
          ...prev.cars,
          [carId]: { ...target, researched: true, owned: true },
        },
      };
    });
  };

  const handleUpdateTuning = (patch: Partial<TuningSettings>) => {
    commitSave((prev) => {
      const cid = prev.activeCarId;
      const car = CAR_MAP[cid];
      const cp = prev.cars[cid];
      const nextTuning = sanitizeTuningForCar(car, cp.researchedModules, {
        ...cp.tuning,
        ...patch,
      });
      return {
        ...prev,
        cars: {
          ...prev.cars,
          [cid]: { ...cp, tuning: nextTuning },
        },
      };
    });
  };

  const handleUpdateVisual = (patch: Partial<VisualCustomization>) => {
    commitSave((prev) => {
      const cid = prev.activeCarId;
      const cp = prev.cars[cid];
      return {
        ...prev,
        cars: {
          ...prev.cars,
          [cid]: { ...cp, visual: { ...cp.visual, ...patch } },
        },
      };
    });
  };

  const handleSavePreset = (name: string) => {
    commitSave((prev) => {
      const cid = prev.activeCarId;
      const cp = prev.cars[cid];
      return {
        ...prev,
        cars: {
          ...prev.cars,
          [cid]: {
            ...cp,
            customPresets: [
              ...cp.customPresets,
              { id: `pr_${Date.now()}`, name, tuning: { ...cp.tuning } },
            ],
          },
        },
      };
    });
  };

  const handleUnlockAll = () => {
    commitSave((prev) => {
      const nextCars = { ...prev.cars };
      for (const car of JAPAN_CARS) {
        const allIds = getTechTreeForCar(car).map((n) => n.id);
        nextCars[car.id] = {
          ...nextCars[car.id],
          researched: true,
          owned: true,
          xp: Math.max(nextCars[car.id].xp, 5000),
          researchedModules: allIds,
        };
      }
      return { ...prev, money: Math.max(prev.money, 100000), cars: nextCars };
    });
  };

  const handleResetSave = () => {
    const fresh = clearSave();
    persistSave(fresh);
    setSave(fresh);
    engineRef.current?.syncSave(fresh);
    engineRef.current?.teleportToZone('test_pad');
  };

  const activeCar = CAR_MAP[save.activeCarId];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1b222c]">
      {/* Изолированный WebGL-контейнер */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {!started && (
        <TitleScreen
          onStart={() => setStarted(true)}
          activeCarName={activeCar.name}
          activeCarYear={activeCar.year}
        />
      )}

      {started && modal === 'none' && (
        <HudOverlay
          car={activeCar}
          save={save}
          telemetry={vehicle}
          onOpenTechTree={() => setModal('tech_tree')}
          onOpenTuning={() => setModal('garage')}
          onOpenDealership={() => {
            setDealershipTab('main');
            setModal('dealership');
          }}
          onOpenCollectorShop={() => {
            setDealershipTab('collector');
            setModal('dealership');
          }}
          onOpenSettings={() => setModal('settings')}
          onPause={() => setModal('pause')}
          onToggleMute={() => patchSave({ audio: { ...save.audio, muted: !save.audio.muted } })}
          onTeleport={(id) => engineRef.current?.teleportToZone(id)}
        />
      )}

      {modal === 'garage' && (
        <GarageOverlay
          save={save}
          previewMode={garagePreview}
          onChangePreviewMode={setGaragePreview}
          onUpdateTuning={handleUpdateTuning}
          onUpdateVisual={handleUpdateVisual}
          onSavePreset={handleSavePreset}
          onApplyPreset={(t) => handleUpdateTuning(t)}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'tech_tree' && (
        <TechTreeModal
          save={save}
          onClose={() => setModal('none')}
          onResearchModule={handleResearchModule}
          onResearchCar={handleResearchCar}
          onSelectCar={(id) => patchSave({ activeCarId: id })}
          onOpenDealership={() => {
            setDealershipTab('main');
            setModal('dealership');
          }}
          onOpenCollectorShop={() => {
            setDealershipTab('collector');
            setModal('dealership');
          }}
          onOpenTuning={() => setModal('garage')}
        />
      )}

      {modal === 'dealership' && (
        <DealershipModal
          save={save}
          initialTab={dealershipTab}
          onClose={() => setModal('none')}
          onBuyCar={handleBuyCar}
          onSelectCar={(id) => patchSave({ activeCarId: id })}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          save={save}
          onUpdate={patchSave}
          onImportJson={(raw) => {
            const loaded = importSaveJson(raw);
            setSave(loaded);
            engineRef.current?.syncSave(loaded);
          }}
          onResetSave={handleResetSave}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'pause' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0c1016]/78 p-4">
          <div className="w-full max-w-xs space-y-2.5 rounded-xl border border-[#f5efe2]/20 bg-[#141a22] p-5 text-center shadow-2xl">
            <h2 className="text-xl font-black text-[#f7f2e7]">Пауза</h2>
            <p className="pb-2 text-xs text-[#b7b0a2]">
              {activeCar.year} {activeCar.name}
            </p>
            <button
              type="button"
              onClick={() => setModal('none')}
              className="w-full cursor-pointer rounded-lg bg-[#d9483b] py-2.5 text-sm font-bold text-white hover:bg-[#eb594b]"
            >
              Продолжить
            </button>
            <button
              type="button"
              onClick={() => setModal('garage')}
              className="w-full cursor-pointer rounded-lg bg-[#252e3a] py-2 text-xs font-bold text-[#f2b84b] hover:bg-[#324052]"
            >
              Гараж / Тюнинг
            </button>
            <button
              type="button"
              onClick={() => setModal('tech_tree')}
              className="w-full cursor-pointer rounded-lg bg-[#252e3a] py-2 text-xs font-bold text-[#7ec3f5] hover:bg-[#324052]"
            >
              Дерево прокачки
            </button>
            <button
              type="button"
              onClick={() => setModal('settings')}
              className="w-full cursor-pointer rounded-lg bg-[#252e3a] py-2 text-xs font-bold text-[#e6dfd2] hover:bg-[#324052]"
            >
              Настройки
            </button>
            <button
              type="button"
              onClick={() => {
                setDebugOpen((d) => !d);
                setModal('none');
              }}
              className="w-full cursor-pointer rounded-lg bg-[#1d242e] py-2 text-xs font-bold text-[#b7b0a2] hover:bg-[#2a3442]"
            >
              Дебаг-панель [F3]
            </button>
          </div>
        </div>
      )}

      {debugOpen && (
        <DebugPanel
          save={save}
          vehicle={vehicle}
          perf={perf}
          demoCarStyle={currentCarStyle}
          onChangeDemoCarStyle={handleChangeCarStyle}
          onSelectTestCar={handleSelectHakosukaTest}
          onSelectCompareCar={handleSelectTestCarById}
          onClose={() => setDebugOpen(false)}
          onAddMoney={(m) => commitSave((prev) => ({ ...prev, money: prev.money + m }))}
          onAddXp={(x) =>
            commitSave((prev) => {
              const cid = prev.activeCarId;
              const cp = prev.cars[cid];
              return {
                ...prev,
                cars: { ...prev.cars, [cid]: { ...cp, xp: cp.xp + x, totalXpEarned: cp.totalXpEarned + x } },
              };
            })
          }
          onUnlockAll={handleUnlockAll}
          onTeleport={(id) => engineRef.current?.teleportToZone(id)}
          onResetCar={() => engineRef.current?.resetVehicle()}
          onResetSave={handleResetSave}
          onUpdateSave={patchSave}
        />
      )}
    </div>
  );
}
