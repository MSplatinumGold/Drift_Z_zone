import React from 'react';
import { WORLD_ACTIVITIES, WORLD_HALF_SIZE, WORLD_ZONES } from '../data/worldLocations';
import { CarBaseSpecs, SaveState } from '../types/game';

interface MinimapProps {
  pos: [number, number, number];
  yawDeg: number;
  save: SaveState;
  activeCar: CarBaseSpecs;
  onTeleport: (zoneId: string) => void;
}

export const Minimap: React.FC<MinimapProps> = ({ pos, yawDeg, save, onTeleport }) => {
  const size = 148;
  const toMap = (coord: number) => ((coord + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * size;
  const px = toMap(pos[0]);
  const py = toMap(pos[2]);

  return (
    <div className="pointer-events-auto flex flex-col gap-1.5 rounded-lg border border-[#f5efe2]/20 bg-[#141921]/88 p-2 shadow-lg">
      <div className="flex items-center justify-between px-0.5 text-[10px] font-bold uppercase tracking-wider text-[#d9d2c3]">
        <span>Карта района</span>
        <span className="tabular-nums text-[#f2b84b]">1.4 км</span>
      </div>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="rounded border border-[#f5efe2]/15 bg-[#2a3b2c]"
      >
        {/* Основные дороги и полигон */}
        <rect x={toMap(-125)} y={toMap(10)} width={toMap(130) - toMap(-125)} height={toMap(145) - toMap(10)} fill="#3d434d" />
        <rect x={toMap(-65)} y={toMap(-220)} width={toMap(65) - toMap(-65)} height={toMap(140) - toMap(-220)} fill="#4c535e" />
        <rect x={toMap(-252)} y={toMap(-320)} width={10} height={toMap(260) - toMap(-320)} fill="#3d434d" />
        <circle cx={toMap(0)} cy={toMap(-330)} r={10} fill="#3d434d" stroke="#627894" strokeWidth={2} />
        <rect x={toMap(195)} y={toMap(-260)} width={22} height={22} fill="#464d57" />
        <rect x={toMap(185)} y={toMap(120)} width={26} height={24} fill="#50565f" />
        <circle cx={toMap(-360)} cy={toMap(-310)} r={14} fill="none" stroke="#6b727d" strokeWidth={2.5} />
        <rect x={toMap(-288)} y={toMap(-332)} width={toMap(288) - toMap(-288)} height={toMap(332) - toMap(-332)} fill="none" stroke="#454c57" strokeWidth={3} />

        {/* Активности */}
        {WORLD_ACTIVITIES.map((a) => {
          const done = Boolean(save.activities[a.id]?.discovered || save.activities[a.id]?.completedCount);
          const col = a.kind === 'speed_trap' ? '#3fa9f5' : a.kind === 'drift_zone' ? '#f59e3f' : a.kind === 'jump' ? '#52c472' : '#e856a3';
          return (
            <circle
              key={a.id}
              cx={toMap(a.x)}
              cy={toMap(a.z)}
              r={2.8}
              fill={done ? '#ffffff' : col}
              opacity={done ? 0.55 : 0.95}
            />
          );
        })}

        {/* Гаражи и автосалон */}
        {WORLD_ZONES.filter((z) => z.kind === 'garage' || z.kind === 'dealership').map((z) => (
          <rect
            key={z.id}
            x={toMap(z.x) - 3.5}
            y={toMap(z.z) - 3.5}
            width={7}
            height={7}
            rx={1}
            fill={z.kind === 'garage' ? '#f2b84b' : '#d9483b'}
            stroke="#101418"
            strokeWidth={0.8}
            className="cursor-pointer"
            onClick={() => onTeleport(z.id)}
          >
            <title>{z.name} (нажми для телепорта)</title>
          </rect>
        ))}

        {/* Позиция игрока */}
        <g transform={`translate(${px}, ${py}) rotate(${-yawDeg})`}>
          <polygon points="0,-6 4.2,4.5 0,2 -4.2,4.5" fill="#fff9eb" stroke="#d9483b" strokeWidth={1.2} />
        </g>
      </svg>

      {/* Быстрые кнопки телепорта */}
      <div className="grid grid-cols-2 gap-1 text-[10px]">
        <button
          type="button"
          onClick={() => onTeleport('test_pad')}
          className="cursor-pointer rounded bg-[#232b36] px-1.5 py-0.5 font-semibold text-[#e6dfd2] hover:bg-[#334050]"
        >
          Полигон
        </button>
        <button
          type="button"
          onClick={() => onTeleport('garage_main')}
          className="cursor-pointer rounded bg-[#232b36] px-1.5 py-0.5 font-semibold text-[#f2b84b] hover:bg-[#334050]"
        >
          Гараж
        </button>
        <button
          type="button"
          onClick={() => onTeleport('dealership')}
          className="cursor-pointer rounded bg-[#232b36] px-1.5 py-0.5 font-semibold text-[#eb7063] hover:bg-[#334050]"
        >
          Салон
        </button>
        <button
          type="button"
          onClick={() => onTeleport('touge_hill')}
          className="cursor-pointer rounded bg-[#232b36] px-1.5 py-0.5 font-semibold text-[#e6dfd2] hover:bg-[#334050]"
        >
          Холм
        </button>
      </div>
    </div>
  );
};
