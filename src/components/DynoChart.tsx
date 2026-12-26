import React from 'react';
import { EffectiveCarStats } from '../types/game';

interface DynoChartProps {
  stats: EffectiveCarStats;
}

export const DynoChart: React.FC<DynoChartProps> = ({ stats }) => {
  const pts = stats.dynoPoints;
  const W = 320;
  const H = 165;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxRpm = Math.max(...pts.map((p) => p.rpm), 1000);
  const minRpm = Math.min(...pts.map((p) => p.rpm), 500);
  const maxVal = Math.max(...pts.map((p) => Math.max(p.hp, p.torque)), 100) * 1.12;

  const xOf = (rpm: number) => padL + ((rpm - minRpm) / Math.max(1, maxRpm - minRpm)) * innerW;
  const yOf = (val: number) => padT + innerH - (val / maxVal) * innerH;

  const hpPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.rpm).toFixed(1)},${yOf(p.hp).toFixed(1)}`).join(' ');
  const tqPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.rpm).toFixed(1)},${yOf(p.torque).toFixed(1)}`).join(' ');

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded bg-[#1b222c] p-2">
          <div className="text-[10px] text-[#aeb6c2]">Пик мощности</div>
          <div className="tabular-nums text-base font-black text-[#f2b84b]">{stats.hp} л.с.</div>
        </div>
        <div className="rounded bg-[#1b222c] p-2">
          <div className="text-[10px] text-[#aeb6c2]">Пик момента</div>
          <div className="tabular-nums text-base font-black text-[#7ec3f5]">{stats.torqueNm} Н·м</div>
        </div>
        <div className="rounded bg-[#1b222c] p-2">
          <div className="text-[10px] text-[#aeb6c2]">0–100 км/ч (оценка)</div>
          <div className="tabular-nums text-sm font-bold text-[#f3efe5]">{stats.zeroToHundredSec} с</div>
        </div>
        <div className="rounded bg-[#1b222c] p-2">
          <div className="text-[10px] text-[#aeb6c2]">Макс. скорость / Масса</div>
          <div className="tabular-nums text-sm font-bold text-[#f3efe5]">
            {stats.estTopSpeedKmh} км/ч · {stats.massKg} кг
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-[#f5efe2]/12 bg-[#0f141a] p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
          {[0.25, 0.5, 0.75, 1].map((g) => (
            <line
              key={g}
              x1={padL}
              x2={W - padR}
              y1={padT + innerH * (1 - g)}
              y2={padT + innerH * (1 - g)}
              stroke="#2a3340"
              strokeDasharray="3,3"
            />
          ))}
          <line x1={padL} x2={padL} y1={padT} y2={H - padB} stroke="#4e5968" />
          <line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} stroke="#4e5968" />

          <path d={tqPath} fill="none" stroke="#7ec3f5" strokeWidth="2.4" />
          <path d={hpPath} fill="none" stroke="#f2b84b" strokeWidth="2.4" />

          <text x={padL} y={H - 6} fill="#95a0ad" fontSize="9">
            {minRpm}
          </text>
          <text x={W - padR} y={H - 6} textAnchor="end" fill="#95a0ad" fontSize="9">
            {maxRpm} об/мин
          </text>
          <text x={padL - 4} y={padT + 8} textAnchor="end" fill="#95a0ad" fontSize="9">
            {Math.round(maxVal)}
          </text>
          <text x={padL - 4} y={H - padB} textAnchor="end" fill="#95a0ad" fontSize="9">
            0
          </text>
        </svg>
        <div className="mt-1 flex justify-center gap-4 text-[10px] font-bold">
          <span className="text-[#f2b84b]">— Мощность (л.с.)</span>
          <span className="text-[#7ec3f5]">— Момент (Н·м)</span>
        </div>
      </div>
    </div>
  );
};
