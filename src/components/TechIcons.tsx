import React from 'react';
import { BlueprintSilhouetteId, NationId } from '../data/techMapCatalog';
import { CarBaseSpecs } from '../types/game';

interface CarThumbnailProps {
  bodyStyle: CarBaseSpecs['bodyStyle'];
  color?: string;
  className?: string;
}

/**
 * Векторный силуэт автомобиля в профиль для дерева исследований (с сохранением узнаваемых пропорций).
 */
export const CarThumbnail: React.FC<CarThumbnailProps> = ({
  bodyStyle,
  color = '#c94032',
  className = 'w-full h-auto',
}) => {
  if (
    bodyStyle !== 'datsun_120' &&
    bodyStyle !== 'publica_p10' &&
    bodyStyle !== 'sports800' &&
    bodyStyle !== 'ke10' &&
    bodyStyle !== 'datsun510'
  ) {
    return <BlueprintThumbnail silhouette={bodyStyle} color={color} className={className} />;
  }

  if (bodyStyle === 'datsun_120') {
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="65" rx="76" ry="4.5" fill="#000" opacity="0.34" />
        <path
          d="M16 52 L18 37 Q22 31 32 30 L58 29 L70 16 L98 16 L102 33 L162 34 L164 52 Z"
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        <path d="M64 29 L73 19 L94 19 L96 29 Z" fill="#1f3142" opacity="0.92" />
        <line x1="18" y1="39" x2="162" y2="39" stroke="#d8cfb8" strokeWidth="1.2" opacity="0.7" />
        <rect x="9" y="45" width="11" height="5" rx="1" fill="#d8dee6" />
        <rect x="160" y="45" width="11" height="5" rx="1" fill="#d8dee6" />
        <circle cx="18" cy="36" r="2.8" fill="#fff4cf" />
        <rect x="163" y="36" width="4" height="6" rx="1" fill="#e03a2f" />
        <circle cx="46" cy="53" r="14.6" fill="#11161d" />
        <circle cx="134" cy="53" r="14.6" fill="#11161d" />
        <circle cx="46" cy="53" r="11.8" fill="#1d2229" stroke="#0d1015" strokeWidth="1.4" />
        <circle cx="46" cy="53" r="6.6" fill="#c8cfd7" />
        <circle cx="46" cy="53" r="2.6" fill="#5e6773" />
        <circle cx="134" cy="53" r="11.8" fill="#1d2229" stroke="#0d1015" strokeWidth="1.4" />
        <circle cx="134" cy="53" r="6.6" fill="#c8cfd7" />
        <circle cx="134" cy="53" r="2.6" fill="#5e6773" />
      </svg>
    );
  }

  if (bodyStyle === 'publica_p10') {
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="65" rx="70" ry="4.5" fill="#000" opacity="0.34" />
        <path
          d="M22 52 L22 39 Q26 32 38 31 L62 30 L74 17 Q96 15 118 17 L132 31 L154 33 Q160 39 158 52 Z"
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        <path d="M68 30 L78 20 L114 20 L125 30 Z" fill="#203244" opacity="0.92" />
        <line x1="24" y1="40" x2="156" y2="40" stroke="#9c3a32" strokeWidth="1.3" opacity="0.7" />
        <circle cx="26" cy="37" r="2.8" fill="#fff4cf" />
        <circle cx="52" cy="53" r="13.6" fill="#11161d" />
        <circle cx="128" cy="53" r="13.6" fill="#11161d" />
        <circle cx="52" cy="53" r="10.8" fill="#1d2229" stroke="#0d1015" strokeWidth="1.4" />
        <circle cx="52" cy="53" r="6.1" fill="#c8cfd7" />
        <circle cx="52" cy="53" r="2.4" fill="#5e6773" />
        <circle cx="128" cy="53" r="10.8" fill="#1d2229" stroke="#0d1015" strokeWidth="1.4" />
        <circle cx="128" cy="53" r="6.1" fill="#c8cfd7" />
        <circle cx="128" cy="53" r="2.4" fill="#5e6773" />
      </svg>
    );
  }

  if (bodyStyle === 'sports800') {
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        {/* Тень */}
        <ellipse cx="90" cy="64" rx="74" ry="5" fill="#000000" opacity="0.35" />
        {/* Кузов (приземистое купе-тарга) */}
        <path
          d="M18 52 L16 44 Q18 35 34 32 L66 30 L84 18 Q102 16 122 20 L144 33 L162 38 Q166 43 163 52 Z"
          fill={color}
          stroke="#10151c"
          strokeWidth="2"
        />
        {/* Серебристая съёмная крыша тарга */}
        <path d="M84 18 Q100 15 117 19 L115 24 L86 24 Z" fill="#d9dfe6" stroke="#1f2733" strokeWidth="1.2" />
        {/* Стёкла */}
        <path d="M72 30 L86 21 L108 21 L108 31 Z" fill="#23384d" opacity="0.9" />
        <path d="M111 21 L122 22 L136 32 L111 31 Z" fill="#23384d" opacity="0.9" />
        {/* Хром-молдинг и бамперы */}
        <line x1="22" y1="41" x2="158" y2="41" stroke="#e4ebf2" strokeWidth="1.4" opacity="0.8" />
        <rect x="12" y="45" width="12" height="5" rx="1.5" fill="#d9e0e8" />
        <rect x="155" y="45" width="13" height="5" rx="1.5" fill="#d9e0e8" />
        {/* Фара и стоп-сигнал */}
        <circle cx="22" cy="38" r="3.2" fill="#fff4cf" stroke="#cfd6de" strokeWidth="1" />
        <circle cx="159" cy="40" r="2.6" fill="#e03a2f" />
        {/* Колёсные арки */}
        <circle cx="48" cy="52" r="14.5" fill="#141921" />
        <circle cx="132" cy="52" r="14.5" fill="#141921" />
        {/* Колёса */}
        <g>
          <circle cx="48" cy="52" r="11.5" fill="#1d2228" stroke="#0d1015" strokeWidth="1.5" />
          <circle cx="48" cy="52" r="6.8" fill="#cbd1d8" />
          <circle cx="48" cy="52" r="2.5" fill="#6b7480" />
        </g>
        <g>
          <circle cx="132" cy="52" r="11.5" fill="#1d2228" stroke="#0d1015" strokeWidth="1.5" />
          <circle cx="132" cy="52" r="6.8" fill="#cbd1d8" />
          <circle cx="132" cy="52" r="2.5" fill="#6b7480" />
        </g>
      </svg>
    );
  }

  if (bodyStyle === 'ke10') {
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="64" rx="76" ry="5" fill="#000000" opacity="0.35" />
        {/* Классический седан KE10 */}
        <path
          d="M16 52 L16 37 Q19 32 30 31 L56 30 L70 15 L122 15 L138 30 L160 32 Q165 35 164 52 Z"
          fill={color}
          stroke="#10151c"
          strokeWidth="2"
        />
        {/* Стёкла */}
        <path d="M62 29 L73 18 L94 18 L94 29 Z" fill="#23384d" opacity="0.9" />
        <path d="M98 18 L120 18 L132 29 L98 29 Z" fill="#23384d" opacity="0.9" />
        {/* Молдинг и стойка */}
        <line x1="18" y1="39" x2="162" y2="39" stroke="#e4ebf2" strokeWidth="1.5" opacity="0.85" />
        <rect x="11" y="45" width="12" height="5" rx="1.2" fill="#d9e0e8" />
        <rect x="157" y="45" width="12" height="5" rx="1.2" fill="#d9e0e8" />
        <circle cx="20" cy="36" r="3" fill="#fff4cf" stroke="#cfd6de" strokeWidth="1" />
        <rect x="159" y="34" width="4" height="6" rx="1" fill="#e03a2f" />
        {/* Арки и колёса */}
        <circle cx="46" cy="52" r="14.5" fill="#141921" />
        <circle cx="134" cy="52" r="14.5" fill="#141921" />
        <circle cx="46" cy="52" r="11.5" fill="#1d2228" stroke="#0d1015" strokeWidth="1.5" />
        <circle cx="46" cy="52" r="6.8" fill="#c7cbd1" />
        <circle cx="46" cy="52" r="2.4" fill="#636b75" />
        <circle cx="134" cy="52" r="11.5" fill="#1d2228" stroke="#0d1015" strokeWidth="1.5" />
        <circle cx="134" cy="52" r="6.8" fill="#c7cbd1" />
        <circle cx="134" cy="52" r="2.4" fill="#636b75" />
      </svg>
    );
  }

  // Datsun 510: гранёный клиновидный седан
  return (
    <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
      <ellipse cx="90" cy="64" rx="78" ry="5" fill="#000000" opacity="0.35" />
      <path
        d="M12 52 L14 34 L22 31 L58 29 L72 15 L126 15 L142 29 L166 31 L168 52 Z"
        fill={color}
        stroke="#10151c"
        strokeWidth="2"
      />
      {/* Остекление с фирменным изгибом стойки */}
      <path d="M63 28 L75 18 L96 18 L96 28 Z" fill="#1f3448" opacity="0.92" />
      <path d="M100 18 L123 18 L136 28 L100 28 Z" fill="#1f3448" opacity="0.92" />
      {/* Характерная ребро-линия крыла */}
      <line x1="14" y1="35" x2="166" y2="35" stroke="#ffffff" strokeWidth="1.3" opacity="0.55" />
      <line x1="16" y1="42" x2="164" y2="42" stroke="#dce4ed" strokeWidth="1.5" opacity="0.85" />
      <rect x="8" y="45" width="12" height="5" rx="1" fill="#e1e7ee" />
      <rect x="160" y="45" width="12" height="5" rx="1" fill="#e1e7ee" />
      {/* Двойные круглые фары и прямоугольные фонари */}
      <circle cx="15" cy="36" r="2.6" fill="#fff4cf" stroke="#d0d7df" strokeWidth="0.9" />
      <rect x="163" y="34" width="5" height="6" rx="0.8" fill="#e03a2f" />
      {/* Арки и диски */}
      <circle cx="44" cy="52" r="15" fill="#141921" />
      <circle cx="136" cy="52" r="15" fill="#141921" />
      <circle cx="44" cy="52" r="12" fill="#1d2228" stroke="#0d1015" strokeWidth="1.5" />
      <circle cx="44" cy="52" r="7.2" fill="#d9d5c8" />
      <circle cx="44" cy="52" r="2.6" fill="#5e6773" />
      <circle cx="136" cy="52" r="12" fill="#1d2228" stroke="#0d1015" strokeWidth="1.5" />
      <circle cx="136" cy="52" r="7.2" fill="#d9d5c8" />
      <circle cx="136" cy="52" r="2.6" fill="#5e6773" />
    </svg>
  );
};

interface ModuleIconProps {
  moduleId: string;
  className?: string;
}

/** Компактные технические иконки для узлов дерева исследований */
export const ModuleIcon: React.FC<ModuleIconProps> = ({ moduleId, className = 'h-9 w-9' }) => {
  if (moduleId.startsWith('eng_')) {
    const tier = Number(moduleId.split('_')[1] || 1);
    return (
      <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
        {/* Блок двигателя */}
        <rect x="8" y="14" width="22" height="16" rx="3" fill="#525d6c" stroke="#c8d1dc" strokeWidth="1.6" />
        <rect x="12" y="10" width="14" height="5" rx="1.5" fill="#6b7787" stroke="#c8d1dc" strokeWidth="1.2" />
        <line x1="12" y1="20" x2="26" y2="20" stroke="#9aa7b8" strokeWidth="1.4" />
        <line x1="12" y1="25" x2="26" y2="25" stroke="#9aa7b8" strokeWidth="1.4" />
        <path d="M5 19 H8 M5 24 H8" stroke="#c8d1dc" strokeWidth="1.8" strokeLinecap="round" />
        {/* Турбина/выхлоп для высоких уровней */}
        {tier >= 2 && <path d="M30 18 L35 16 L35 28 L30 26" stroke="#f2b84b" strokeWidth="1.8" fill="none" />}
        {tier >= 3 && (
          <circle cx="31" cy="12" r="5" fill="#2c3745" stroke="#f2b84b" strokeWidth="1.8" />
        )}
        {tier >= 4 && (
          <path d="M31 7 V17 M26 12 H36" stroke="#66c8ff" strokeWidth="1.6" strokeLinecap="round" />
        )}
      </svg>
    );
  }

  if (moduleId.startsWith('tr_')) {
    const tier = Number(moduleId.split('_')[1] || 1);
    return (
      <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
        <circle cx="16" cy="22" r="9" fill="#46515e" stroke="#cfd6de" strokeWidth="1.6" />
        <circle cx="16" cy="22" r="3.5" fill="#1e252e" stroke="#cfd6de" strokeWidth="1.2" />
        <circle cx="28" cy="14" r="6" fill="#596675" stroke={tier >= 2 ? '#f2b84b' : '#cfd6de'} strokeWidth="1.6" />
        <circle cx="28" cy="14" r="2" fill="#1e252e" />
        {tier >= 3 && (
          <path d="M16 13 V31 M7 22 H25" stroke="#6cd989" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </svg>
    );
  }

  if (moduleId.startsWith('sus_')) {
    const tier = Number(moduleId.split('_')[1] || 1);
    return (
      <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
        {/* Чашки стойки */}
        <rect x="13" y="6" width="14" height="4" rx="1" fill="#c8d1dc" />
        <rect x="13" y="30" width="14" height="4" rx="1" fill="#c8d1dc" />
        {/* Шток */}
        <line x1="20" y1="10" x2="20" y2="30" stroke="#9aa7b8" strokeWidth="3.5" />
        {/* Витки пружины */}
        <path
          d="M14 13 L26 16 L14 19 L26 22 L14 25 L26 28"
          stroke={tier >= 2 ? '#f2b84b' : '#cfd6de'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {tier >= 3 && (
          <path d="M6 20 L10 16 M6 20 L10 24 M34 20 L30 16 M34 20 L30 24" stroke="#66c8ff" strokeWidth="1.6" />
        )}
      </svg>
    );
  }

  if (moduleId.startsWith('tir_')) {
    const tier = Number(moduleId.split('_')[1] || 1);
    return (
      <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
        <circle cx="20" cy="20" r="13" fill="#232931" stroke="#b9c2cd" strokeWidth="2" />
        <circle cx="20" cy="20" r="7.5" fill="#6d7887" stroke="#d9e0e8" strokeWidth="1.5" />
        <path d="M20 12.5 V27.5 M12.5 20 H27.5" stroke="#232931" strokeWidth="2" />
        <circle cx="20" cy="20" r="2.2" fill="#e6ecf2" />
        {tier >= 2 && (
          <path d="M29 10 A13 13 0 0 1 33 21" stroke="#e04638" strokeWidth="3" strokeLinecap="round" />
        )}
        {tier >= 3 && (
          <circle cx="20" cy="20" r="11" stroke="#f2b84b" strokeWidth="1.4" strokeDasharray="3 2" />
        )}
      </svg>
    );
  }

  // Кузов / Аэро
  const tier = Number(moduleId.split('_')[1] || 1);
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <path
        d="M6 25 L8 18 L15 17 L21 12 H28 L33 18 L36 20 V25 Z"
        fill="#4f5b6a"
        stroke="#d5dde6"
        strokeWidth="1.5"
      />
      <circle cx="13" cy="26" r="3.5" fill="#181d24" stroke="#b9c2cd" strokeWidth="1.2" />
      <circle cx="29" cy="26" r="3.5" fill="#181d24" stroke="#b9c2cd" strokeWidth="1.2" />
      {tier >= 2 && <line x1="5" y1="25" x2="11" y2="25" stroke="#f2b84b" strokeWidth="2.4" />}
      {tier >= 3 && (
        <path d="M31 11 H38 M34 11 V18" stroke="#f2b84b" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
};

/** Компактные флаги наций для вертикальной панели слева (в стиле WoT) */
export const NationFlag: React.FC<{ nationId: NationId; className?: string }> = ({
  nationId,
  className = 'h-7 w-11',
}) => {
  if (nationId === 'jp') {
    return (
      <svg viewBox="0 0 44 28" className={className} aria-hidden="true">
        <rect width="44" height="28" rx="2" fill="#f2efe9" />
        <circle cx="22" cy="14" r="7.5" fill="#c72c35" />
      </svg>
    );
  }
  if (nationId === 'de') {
    return (
      <svg viewBox="0 0 44 28" className={className} aria-hidden="true">
        <rect width="44" height="9.4" fill="#17191c" />
        <rect y="9.4" width="44" height="9.4" fill="#b92a2a" />
        <rect y="18.8" width="44" height="9.2" fill="#e0b23c" />
      </svg>
    );
  }
  if (nationId === 'us') {
    return (
      <svg viewBox="0 0 44 28" className={className} aria-hidden="true">
        <rect width="44" height="28" fill="#f0ece3" />
        {[0, 4, 8, 12, 16, 20, 24].map((y) => (
          <rect key={y} y={y} width="44" height="2.2" fill="#b52d36" />
        ))}
        <rect width="19" height="15" fill="#233b6e" />
        {[3, 8, 13].map((x) =>
          [3, 7.5, 12].map((y) => <circle key={`${x}-${y}`} cx={x + 1.5} cy={y} r="0.9" fill="#f0ece3" />),
        )}
      </svg>
    );
  }
  if (nationId === 'gb') {
    return (
      <svg viewBox="0 0 44 28" className={className} aria-hidden="true">
        <rect width="44" height="28" fill="#1e3668" />
        <path d="M0 0 L44 28 M44 0 L0 28" stroke="#f2efe9" strokeWidth="5.2" />
        <path d="M0 0 L44 28 M44 0 L0 28" stroke="#b92b36" strokeWidth="2.4" />
        <path d="M22 0 V28 M0 14 H44" stroke="#f2efe9" strokeWidth="6.8" />
        <path d="M22 0 V28 M0 14 H44" stroke="#b92b36" strokeWidth="3.8" />
      </svg>
    );
  }
  if (nationId === 'it') {
    return (
      <svg viewBox="0 0 44 28" className={className} aria-hidden="true">
        <rect width="14.7" height="28" fill="#26734d" />
        <rect x="14.7" width="14.7" height="28" fill="#f2efe9" />
        <rect x="29.4" width="14.6" height="28" fill="#c13333" />
      </svg>
    );
  }
  // fr
  return (
    <svg viewBox="0 0 44 28" className={className} aria-hidden="true">
      <rect width="14.7" height="28" fill="#234385" />
      <rect x="14.7" width="14.7" height="28" fill="#f2efe9" />
      <rect x="29.4" width="14.6" height="28" fill="#c13333" />
    </svg>
  );
};

/** Профильные SVG-силуэты машин карты исследований (без генерации 3D-моделей) */
export const BlueprintThumbnail: React.FC<{
  silhouette: BlueprintSilhouetteId;
  color: string;
  accentColor?: string;
  className?: string;
}> = ({ silhouette, color, accentColor = '#d8dee6', className = 'w-full h-auto' }) => {
  if (silhouette === 'sports800') return <CarThumbnail bodyStyle="sports800" color={color} className={className} />;
  if (silhouette === 'ke10') return <CarThumbnail bodyStyle="ke10" color={color} className={className} />;
  if (silhouette === 'datsun510') return <CarThumbnail bodyStyle="datsun510" color={color} className={className} />;

  const renderWheels = (fx: number, rx: number, r = 11.2, cy = 53) => (
    <>
      <circle cx={fx} cy={cy} r={r + 2.8} fill="#11161d" />
      <circle cx={rx} cy={cy} r={r + 2.8} fill="#11161d" />
      {[fx, rx].map((wx) => (
        <g key={wx}>
          <circle cx={wx} cy={cy} r={r} fill="#1d2229" stroke="#0d1015" strokeWidth="1.4" />
          <circle cx={wx} cy={cy} r={r * 0.56} fill="#c8cfd7" />
          <circle cx={wx} cy={cy} r={r * 0.22} fill="#5e6773" />
        </g>
      ))}
    </>
  );

  // Пикапы (Datsun 120 / Hilux RN10 / Hilux RN20)
  if (silhouette === 'datsun_120' || silhouette === 'hilux_68' || silhouette === 'hilux_rn20') {
    const isModern = silhouette === 'hilux_68' || silhouette === 'hilux_rn20';
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="65" rx="76" ry="4.5" fill="#000" opacity="0.34" />
        <path
          d={
            isModern
              ? 'M12 52 L14 35 Q16 32 24 31 L58 30 L70 15 L100 15 L104 33 L166 33 L168 52 Z'
              : 'M16 52 L18 37 Q22 31 32 30 L58 29 L70 16 L98 16 L102 33 L162 34 L164 52 Z'
          }
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        <path d={isModern ? 'M64 30 L73 19 L96 19 L98 30 Z' : 'M64 29 L73 19 L94 19 L96 29 Z'} fill="#1f3142" opacity="0.92" />
        <line x1="18" y1="39" x2="162" y2="39" stroke={accentColor} strokeWidth="1.2" opacity="0.7" />
        <rect x="9" y="45" width="11" height="5" rx="1" fill="#d8dee6" />
        <rect x="160" y="45" width="11" height="5" rx="1" fill="#d8dee6" />
        <circle cx="18" cy="36" r="2.8" fill="#fff4cf" />
        <rect x="163" y="36" width="4" height="6" rx="1" fill="#e03a2f" />
        {renderWheels(46, 134, 11.8, 53)}
      </svg>
    );
  }

  // Хэтчбек (Honda Civic 1200 RS SB1 / City Turbo II / Civic SiR-II EG6 / Civic Type R EK9)
  if (
    silhouette === 'civic_sb1' ||
    silhouette === 'city_turbo2' ||
    silhouette === 'civic_eg6' ||
    silhouette === 'civic_ek9'
  ) {
    const isBulldog = silhouette === 'city_turbo2';
    const isEg6 = silhouette === 'civic_eg6' || silhouette === 'civic_ek9';
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="64" rx={isBulldog ? 64 : isEg6 ? 72 : 68} ry="4.5" fill="#000" opacity="0.34" />
        <path
          d={
            isBulldog
              ? 'M28 52 L30 34 Q34 29 44 28 L66 26 L78 11 L134 11 L148 29 L150 52 Z'
              : isEg6
                ? 'M18 52 L20 39 Q26 33 44 30 L74 28 L92 16 L138 16 Q152 22 158 35 L160 52 Z'
                : 'M24 52 L26 36 Q30 32 42 31 L66 30 L78 16 L128 16 Q142 22 152 36 L154 52 Z'
          }
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        {isBulldog && (
          <path d="M40 28 L46 22 L62 22 L66 26 Z" fill={color} stroke="#0f141b" strokeWidth="1.4" />
        )}
        {isEg6 && <rect x="136" y="13" width="12" height="3.5" rx="0.8" fill="#1b1f25" />}
        <path
          d={
            isBulldog
              ? 'M73 27 L82 14 L104 14 L104 27 Z'
              : isEg6
                ? 'M80 28 L94 19 L114 19 L114 28 Z'
                : 'M72 29 L82 19 L102 19 L102 29 Z'
          }
          fill="#1f3142"
          opacity="0.92"
        />
        <path
          d={
            isBulldog
              ? 'M108 14 L131 14 L142 27 L108 27 Z'
              : isEg6
                ? 'M118 19 L136 19 L148 30 L118 28 Z'
                : 'M106 19 L126 19 L140 31 L106 29 Z'
          }
          fill="#1f3142"
          opacity="0.92"
        />
        <line
          x1={isBulldog ? 30 : isEg6 ? 20 : 26}
          y1={isBulldog ? 41 : isEg6 ? 42 : 40}
          x2={isBulldog ? 148 : isEg6 ? 158 : 152}
          y2={isBulldog ? 41 : isEg6 ? 42 : 40}
          stroke={isEg6 ? '#1b1f25' : accentColor}
          strokeWidth={isBulldog ? 1.8 : isEg6 ? 1.8 : 2.4}
          opacity="0.88"
        />
        <rect x={isBulldog ? 24 : isEg6 ? 16 : 19} y="45" width="11" height="4.5" rx="1" fill={isBulldog || isEg6 ? '#20242a' : '#d8dee6'} />
        <rect x={isBulldog ? 143 : isEg6 ? 151 : 148} y="45" width="11" height="4.5" rx="1" fill={isBulldog || isEg6 ? '#20242a' : '#d8dee6'} />
        <circle cx={isBulldog ? 33 : isEg6 ? 23 : 29} cy={isEg6 ? 38 : 36} r="2.6" fill="#fff4cf" />
        <rect x={isBulldog ? 144 : isEg6 ? 155 : 149} y="34" width="4" height={isBulldog ? 8 : 6} rx="0.8" fill="#e03a2f" />
        {renderWheels(isEg6 ? 46 : 50, isEg6 ? 132 : 128, isEg6 ? 10.9 : 10.6, 53)}
      </svg>
    );
  }

  // Лифтбек и спортивные купе 70-х–90-х (RX-3, Celica LB, Kenmeri, RX-7 FB, Supra A60, AE86, RX-7 FC, S13, RX-7 FD, NSX)
  if (
    silhouette === 'mazda_rx3' ||
    silhouette === 'celica_lb' ||
    silhouette === 'kenmeri_gtr' ||
    silhouette === 'rx7_fb' ||
    silhouette === 'supra_a60' ||
    silhouette === 'ae86_trueno' ||
    silhouette === 'rx7_fc' ||
    silhouette === 'silvia_s13' ||
    silhouette === 'rx7_fd' ||
    silhouette === 'honda_nsx' ||
    silhouette === 'silvia_s15'
  ) {
    const isCelica = silhouette === 'celica_lb';
    const isKenmeri = silhouette === 'kenmeri_gtr';
    const isAe86 = silhouette === 'ae86_trueno';
    const isFc = silhouette === 'rx7_fc';
    const isFd = silhouette === 'rx7_fd';
    const isNsx = silhouette === 'honda_nsx';
    const isS13 = silhouette === 'silvia_s13' || silhouette === 'silvia_s15';
    const isWedge = silhouette === 'rx7_fb' || silhouette === 'supra_a60' || isFc || isFd || isNsx;
    const isSupra = silhouette === 'supra_a60';
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="64" rx="78" ry="4.5" fill="#000" opacity="0.34" />
        <path
          d={
            isNsx
              ? 'M10 52 L12 42 Q26 35 56 32 L78 20 Q100 18 122 23 L156 34 L169 38 L168 52 Z'
              : isFd
                ? 'M10 52 L12 41 Q26 33 56 30 L84 29 Q104 17 128 19 L158 32 L168 36 L167 52 Z'
                : isAe86
                  ? 'M14 52 L16 38 L52 31 L84 29 L98 16 L138 16 L159 31 L166 36 L165 52 Z'
                  : isS13
                    ? 'M12 52 L15 36 L58 30 L84 29 L99 16 L130 16 L146 30 L166 33 L167 52 Z'
                    : isWedge
                      ? isSupra || isFc
                        ? 'M10 52 L12 40 L48 31 L84 29 L102 16 L132 16 L158 32 L169 36 L168 52 Z'
                        : 'M12 52 L14 41 Q30 33 60 30 L88 28 L106 16 Q124 16 142 22 L160 33 L168 38 L166 52 Z'
                      : isCelica
                        ? 'M12 52 L14 37 Q22 32 42 30 L80 29 L98 16 Q116 16 134 22 L156 34 L168 38 L166 52 Z'
                        : isKenmeri
                          ? 'M12 52 L14 34 L26 31 L66 29 L82 15 Q106 14 126 18 L152 31 L166 35 L168 52 Z'
                          : 'M14 52 L16 36 L28 31 L64 29 L80 16 Q104 15 124 20 L148 32 L164 36 L166 52 Z'
          }
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        {isNsx && <path d="M58 32 L78 20 Q100 18 122 23 L134 32 Z" fill="#171b22" opacity="0.96" />}
        {(isAe86 || isS13) && (
          <rect x="14" y="40" width="152" height="12" fill={isAe86 ? '#1b1f25' : '#cdd4dc'} opacity="0.92" />
        )}
        {isFc && <rect x="46" y="27" width="18" height="3.6" rx="0.8" fill="#1e232a" />}
        {isSupra && <rect x="122" y="13" width="16" height="4" rx="1" fill="#1e2228" />}
        {(isFd || isNsx) && <path d="M150 32 L163 26 L166 33 Z" fill={color} stroke="#0f141b" strokeWidth="1.2" />}
        <path
          d={
            isNsx
              ? 'M68 31 L82 22 Q100 20 116 24 L124 31 Z'
              : isFd
                ? 'M90 28 Q106 20 126 22 L148 31 Z'
                : isAe86
                  ? 'M88 28 L102 19 L136 19 L152 30 Z'
                  : isWedge
                    ? 'M90 28 L106 19 L131 19 L152 30 Z'
                    : isCelica
                      ? 'M86 29 L101 19 L126 20 L146 31 Z'
                      : isKenmeri
                        ? 'M72 28 L85 18 L120 19 L142 30 Z'
                        : 'M70 28 L83 19 L118 20 L138 30 Z'
          }
          fill="#1f3142"
          opacity="0.92"
        />
        <line x1="16" y1="39" x2="164" y2="39" stroke={isWedge || isAe86 ? '#1e2228' : accentColor} strokeWidth={isWedge ? 1.5 : 1.4} opacity="0.82" />
        <rect x="8" y="45" width="12" height="4.8" rx="1" fill={isWedge || isAe86 ? '#20242a' : '#dce3ea'} />
        <rect x="160" y="45" width="12" height="4.8" rx="1" fill={isWedge || isAe86 ? '#20242a' : '#dce3ea'} />
        {!isWedge && !isAe86 && <circle cx="17" cy={isS13 ? 35 : 36} r={isS13 ? 2.2 : 2.7} fill="#fff4cf" />}
        <rect x="162" y="36" width="5" height="6" rx="0.8" fill="#e03a2f" />
        {renderWheels(46, 134, 11.4, 53)}
      </svg>
    );
  }

  // Классический компакт / Publica P10 / Subaru 360
  if (silhouette === 'publica_p10' || silhouette === 'subaru_360') {
    const isTiny = silhouette === 'subaru_360';
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="65" rx={isTiny ? 56 : 70} ry="4.5" fill="#000" opacity="0.34" />
        <path
          d={
            isTiny
              ? 'M38 53 Q36 38 48 31 Q68 15 92 15 Q122 15 138 33 Q144 42 141 53 Z'
              : 'M22 52 L22 39 Q26 32 38 31 L62 30 L74 17 Q96 15 118 17 L132 31 L154 33 Q160 39 158 52 Z'
          }
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        <path
          d={isTiny ? 'M58 31 Q72 20 92 20 Q114 20 124 31 Z' : 'M68 30 L78 20 L114 20 L125 30 Z'}
          fill="#203244"
          opacity="0.92"
        />
        <line x1={isTiny ? 42 : 24} y1="40" x2={isTiny ? 138 : 156} y2="40" stroke={accentColor} strokeWidth="1.3" opacity="0.7" />
        <circle cx={isTiny ? 45 : 26} cy="37" r="2.8" fill="#fff4cf" />
        {renderWheels(isTiny ? 60 : 52, isTiny ? 120 : 128, isTiny ? 9.8 : 10.8, 53)}
      </svg>
    );
  }

  // Родстер / низкие спорткупе (S600, S2000, Cosmo Sport, 240Z, Toyota 2000GT)
  if (
    silhouette === 'honda_s600' ||
    silhouette === 'honda_s2000' ||
    silhouette === 'cosmo_sport' ||
    silhouette === 'datsun_240z' ||
    silhouette === 'toyota_2000gt'
  ) {
    const isRoadster = silhouette === 'honda_s600' || silhouette === 'honda_s2000';
    const isLongNose = silhouette === 'datsun_240z' || silhouette === 'toyota_2000gt';
    return (
      <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
        <ellipse cx="90" cy="64" rx="76" ry="4.5" fill="#000" opacity="0.34" />
        <path
          d={
            isRoadster
              ? 'M22 52 L22 39 Q28 33 44 31 L76 31 L84 20 L92 21 L88 32 L134 32 L152 35 Q158 41 156 52 Z'
              : isLongNose
                ? 'M12 52 L14 40 Q24 33 48 31 L88 30 L108 18 Q124 17 138 22 L158 34 L168 38 L166 52 Z'
                : 'M14 52 L16 40 Q28 33 56 32 L78 21 Q98 18 122 21 L148 34 L164 38 L162 52 Z'
          }
          fill={color}
          stroke="#0f141b"
          strokeWidth="2"
        />
        {!isRoadster && (
          <path
            d={isLongNose ? 'M94 30 L110 21 L132 22 L149 32 Z' : 'M83 31 L96 22 L120 22 L138 32 Z'}
            fill="#1f3142"
            opacity="0.92"
          />
        )}
        <line x1="18" y1="42" x2="162" y2="42" stroke={accentColor} strokeWidth="1.3" opacity="0.7" />
        <rect x="10" y="45" width="12" height="4.5" rx="1.2" fill="#dce3ea" />
        <rect x="158" y="45" width="12" height="4.5" rx="1.2" fill="#dce3ea" />
        <circle cx={isRoadster ? 25 : 18} cy="39" r="2.7" fill="#fff4cf" />
        <circle cx={isRoadster ? 153 : 162} cy="40" r="2.4" fill="#e03a2f" />
        {renderWheels(isLongNose ? 46 : 48, isLongNose ? 136 : 132, 11.2, 53)}
      </svg>
    );
  }

  // Седаны и GT-седаны (Bluebird 310, Crown RS, Bellett GT, Skyline S54B, Hakosuka, Chaser GX61, DR30, Galant VR-4, R32, GC8, R33, Evo VI, R34)
  const isBoxy =
    silhouette === 'hakosuka' ||
    silhouette === 'chaser_gx61' ||
    silhouette === 'skyline_dr30' ||
    silhouette === 'galant_vr4' ||
    silhouette === 'skyline_r32_gtr' ||
    silhouette === 'skyline_r34_gtr';
  const isTwoTone = silhouette === 'chaser_gx61' || silhouette === 'skyline_dr30';
  const isDr30 = silhouette === 'skyline_dr30';
  const isGtrWing =
    silhouette === 'skyline_r32_gtr' ||
    silhouette === 'skyline_r33_gtr' ||
    silhouette === 'skyline_r34_gtr' ||
    silhouette === 'lancer_evo6';
  const isGc8 = silhouette === 'impreza_gc8';
  const isVr4 = silhouette === 'galant_vr4';
  const isFast = silhouette === 'bellett_gt' || silhouette === 'skyline_s54';
  return (
    <svg viewBox="0 0 180 76" className={className} aria-hidden="true">
      <ellipse cx="90" cy="64" rx="78" ry="4.5" fill="#000" opacity="0.34" />
      <path
        d={
          isBoxy
            ? 'M12 52 L14 34 L22 31 L62 29 L74 15 L126 15 L140 30 L166 32 L168 52 Z'
            : isFast
              ? 'M14 52 L16 37 Q22 32 34 31 L64 30 L78 16 Q102 14 126 17 L144 31 L162 34 Q166 40 165 52 Z'
              : 'M14 52 L15 36 Q20 31 32 30 L58 29 L72 15 Q96 14 124 15 L140 30 L161 32 Q166 38 164 52 Z'
        }
        fill={color}
        stroke="#0f141b"
        strokeWidth="2"
      />
      {isTwoTone && (
        <rect x="13" y="40" width="154" height="12" fill={isDr30 ? '#232830' : '#b8bfc7'} opacity="0.92" />
      )}
      {isGc8 && <rect x="44" y="27" width="14" height="3.2" rx="0.8" fill={color} stroke="#0f141b" strokeWidth="1.1" />}
      {(isGtrWing || isGc8) && <path d="M150 28 L164 20 L166 31 Z" fill={color} stroke="#0f141b" strokeWidth="1.2" />}
      <path d="M68 29 L78 18 L99 18 L99 29 Z" fill="#1e3245" opacity="0.92" />
      <path d="M103 18 L124 18 L136 29 L103 29 Z" fill="#1e3245" opacity="0.92" />
      <line x1="16" y1="39" x2="164" y2="39" stroke={accentColor} strokeWidth="1.4" opacity="0.8" />
      <rect x="9" y="45" width="12" height="4.8" rx="1" fill={isTwoTone || isGtrWing || isVr4 || isGc8 ? '#20252d' : '#dce3ea'} />
      <rect x="159" y="45" width="12" height="4.8" rx="1" fill={isTwoTone || isGtrWing || isVr4 || isGc8 ? '#20252d' : '#dce3ea'} />
      <circle cx="17" cy="36" r="2.7" fill="#fff4cf" />
      {isVr4 && <circle cx="14" cy="44" r="2.1" fill="#f2cf46" />}
      {isGc8 && <circle cx="14" cy="44" r="2.6" fill="#eef1f5" stroke="#1f2733" strokeWidth="0.9" />}
      <rect x="161" y="35" width="4.5" height="6" rx="0.8" fill="#e03a2f" />
      {renderWheels(45, 135, 11.4, 53)}
    </svg>
  );
};
