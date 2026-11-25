// Hand-drawn crayon doodles for each toy, viewBox 0 0 100 100. Original art for this table.
const S = 'stroke="#2b2b3a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"';
export const ART = {
  duck: `<ellipse cx="52" cy="66" rx="30" ry="20" fill="#ffd23f" ${S}/><circle cx="40" cy="38" r="16" fill="#ffd23f" ${S}/>
    <path d="M22 40 L10 44 L22 48Z" fill="#ff8a2a" ${S}/><circle cx="36" cy="34" r="3" fill="#2b2b3a"/>
    <path d="M60 60 Q72 54 78 64" fill="none" ${S}/><path d="M28 24 L34 14 L40 22 L46 12 L50 24" fill="#c0c7d6" ${S}/>`,
  skeleton: `<circle cx="50" cy="38" r="24" fill="#fbfaf4" ${S}/><circle cx="41" cy="36" r="6" fill="#2b2b3a"/><circle cx="59" cy="36" r="6" fill="#2b2b3a"/>
    <path d="M47 48 L50 44 L53 48" fill="none" ${S}/><path d="M38 58 L62 58 M42 58 V66 M50 58 V66 M58 58 V66" ${S}/>
    <path d="M34 76 L66 76 M38 84 L62 84 M50 66 V92" ${S}/>`,
  soldier: `<path d="M24 46 Q50 10 76 46Z" fill="#5c8a3a" ${S}/><path d="M18 46 H82" ${S}/><circle cx="50" cy="62" r="16" fill="#7fb24f" ${S}/>
    <circle cx="44" cy="60" r="2.6" fill="#2b2b3a"/><circle cx="56" cy="60" r="2.6" fill="#2b2b3a"/><path d="M43 69 Q50 73 57 69" fill="none" ${S}/>
    <path d="M30 92 Q50 74 70 92" fill="#5c8a3a" ${S}/>`,
  robot: `<rect x="26" y="26" width="48" height="40" rx="6" fill="#b9c3d4" ${S}/><path d="M50 26 V14" ${S}/><circle cx="50" cy="12" r="5" fill="#ff5a4e" ${S}/>
    <circle cx="40" cy="44" r="7" fill="#fff" ${S}/><circle cx="60" cy="44" r="7" fill="#fff" ${S}/><circle cx="40" cy="44" r="2.4" fill="#2b2b3a"/><circle cx="60" cy="44" r="2.4" fill="#2b2b3a"/>
    <path d="M38 57 H62" ${S}/><rect x="32" y="68" width="36" height="22" rx="4" fill="#8f9bb0" ${S}/><path d="M14 70 L26 56 M86 70 L74 56" ${S}/>`,
  monkey: `<circle cx="26" cy="46" r="10" fill="#c98a52" ${S}/><circle cx="74" cy="46" r="10" fill="#c98a52" ${S}/><circle cx="50" cy="50" r="26" fill="#a96a35" ${S}/>
    <ellipse cx="50" cy="60" rx="17" ry="13" fill="#f2cf9d" ${S}/><circle cx="42" cy="44" r="3" fill="#2b2b3a"/><circle cx="58" cy="44" r="3" fill="#2b2b3a"/>
    <path d="M44 63 Q50 68 56 63" fill="none" ${S}/><path d="M28 30 Q50 6 72 30 Z" fill="#2b2b3a" ${S}/><circle cx="50" cy="22" r="3" fill="#fff"/>
    <path d="M78 76 Q92 80 88 92" fill="none" ${S}/>`,
  alien: `<ellipse cx="50" cy="44" rx="28" ry="24" fill="#9b6bff" ${S}/><circle cx="50" cy="42" r="11" fill="#fff" ${S}/><circle cx="50" cy="42" r="4.5" fill="#2b2b3a"/>
    <path d="M36 22 L28 8 M64 22 L72 8" ${S}/><circle cx="28" cy="8" r="4" fill="#5ef0c0" ${S}/><circle cx="72" cy="8" r="4" fill="#5ef0c0" ${S}/>
    <path d="M30 64 L22 88 M50 68 V92 M70 64 L78 88" ${S}/><path d="M40 56 Q50 60 60 56" fill="none" ${S}/>`,
  unicorn: `<path d="M30 80 Q24 50 40 34 Q58 22 72 36 Q78 46 70 52 Q60 56 56 50 L52 80Z" fill="#fff" ${S}/>
    <path d="M58 28 L70 6 L66 30" fill="#ffd23f" ${S}/><circle cx="62" cy="40" r="2.8" fill="#2b2b3a"/>
    <path d="M38 34 Q22 40 26 58 Q20 64 24 74" fill="none" stroke="#ff6fb1" stroke-width="6" stroke-linecap="round"/>
    <path d="M42 32 Q30 42 32 56" fill="none" stroke="#5ab8ff" stroke-width="5" stroke-linecap="round"/>`,
  dino: `<path d="M18 86 Q20 60 36 50 L40 28 Q44 12 62 12 Q84 14 84 30 Q84 42 66 42 L58 42 Q60 66 52 86Z" fill="#ff7b3a" ${S}/>
    <circle cx="68" cy="24" r="3.4" fill="#2b2b3a"/><path d="M62 36 L66 32 L70 36 L74 32 L78 36" fill="none" ${S}/>
    <path d="M50 54 L60 58" ${S}/><path d="M30 46 L24 40 M34 38 L28 30 M38 30 L34 22" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/>`,
};
export const artSVG = (key, cls = "") => `<svg class="art ${cls}" viewBox="0 0 100 100" aria-hidden="true">${ART[key]}</svg>`;
