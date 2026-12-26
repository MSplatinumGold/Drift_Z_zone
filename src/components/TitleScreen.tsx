import React, { useEffect } from 'react';
import { Play } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  activeCarName: string;
  activeCarYear: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  activeCarName,
  activeCarYear,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-8 md:p-12">
      {/* Верхний левый бренд-локup над чистым небом */}
      <div className="max-w-lg">
        <svg
          viewBox="0 0 420 110"
          className="h-auto w-[300px] md:w-[400px] drop-shadow-[0_6px_18px_rgba(0,0,0,0.55)]"
          aria-label="Drift & Tech: Япония"
        >
          <rect x="0" y="14" width="6" height="82" fill="#d9483b" />
          <text
            x="20"
            y="58"
            fill="#f7f2e7"
            fontSize="44"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="2"
          >
            DRIFT &amp; TECH
          </text>
          <text
            x="22"
            y="88"
            fill="#f2b84b"
            fontSize="19"
            fontWeight="700"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="6"
          >
            ЯПОНИЯ • 1965–1968
          </text>
        </svg>
        <p className="mt-2 ml-5 text-sm font-medium text-[#f7f2e7]/85 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
          Текущий автомобиль: {activeCarYear} {activeCarName}
        </p>
      </div>

      {/* Нижняя зона запуска */}
      <div className="pointer-events-auto flex flex-col items-start gap-4">
        <button
          type="button"
          onClick={onStart}
          className="flex cursor-pointer items-center gap-3 rounded-lg bg-[#d9483b] px-8 py-3.5 text-base font-bold uppercase tracking-wider text-[#fff9ef] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition hover:bg-[#eb594b] active:scale-[0.98]"
        >
          <Play className="h-5 w-5 fill-current" />
          Начать заезд
        </button>

        <div className="rounded bg-[#131820]/75 px-3.5 py-1.5 text-xs font-medium tracking-wide text-[#e8e3d6]">
          WASD Езда · Space Ручник · C Камера · F Фары · R Сброс · G Ветка · T Тюнинг · F3 Дебаг · Esc Пауза
        </div>
      </div>
    </div>
  );
};
