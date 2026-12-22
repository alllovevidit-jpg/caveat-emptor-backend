/**
 * Original, faceless skydiver illustration for the welcome page.
 * It depicts nobody in particular: full-face helmet, jumpsuit, gloves, boots.
 * Limbs live in groups (.sk-armL/.sk-armR/.sk-legL/.sk-legR) so GSAP can morph
 * the pose from "floating" to "diving", with a nested .sk-sway-* group for idle motion.
 */
export function Skydiver({ className = "" }: { className?: string }) {
  const suit = "#2b47b0";
  const suitHi = "#6f93ff";
  const dark = "#0c1424";
  return (
    <svg className={className} viewBox="0 0 300 430" role="img" aria-label="Illustration of a skydiver" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="sk-helm" cx=".35" cy=".28" r=".95">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".55" stopColor="#cfdbee" />
          <stop offset="1" stopColor="#7f93b6" />
        </radialGradient>
        <linearGradient id="sk-visor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0a1426" />
          <stop offset="1" stopColor="#173a63" />
        </linearGradient>
        <linearGradient id="sk-glare" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8eeaff" stopOpacity=".95" />
          <stop offset="1" stopColor="#8eeaff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sk-torso" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4d70f5" />
          <stop offset="1" stopColor="#243a92" />
        </linearGradient>
        <linearGradient id="sk-am-cyan" x1="134" y1="199" x2="150" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2dd4ff" />
          <stop offset="1" stopColor="#f4f5f7" />
        </linearGradient>
        <linearGradient id="sk-am-gold" x1="148" y1="199" x2="167" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#e3c567" />
          <stop offset="1" stopColor="#f7e7a6" />
        </linearGradient>
      </defs>

      {/* legs (behind torso). Pivot at the hips. */}
      <g className="sk-legL">
        <g className="sk-sway-legL">
          <path d="M128 240 L119 312 L110 372" fill="none" stroke={suit} strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M120 252 L113 312" fill="none" stroke={suitHi} strokeOpacity=".4" strokeWidth="4" strokeLinecap="round" />
          <rect x="90" y="364" width="40" height="36" rx="14" fill={dark} />
          <rect x="96" y="368" width="28" height="5" rx="2.5" fill="#2dd4ff" fillOpacity=".7" />
        </g>
      </g>
      <g className="sk-legR">
        <g className="sk-sway-legR">
          <path d="M172 240 L181 312 L190 372" fill="none" stroke={suit} strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M180 252 L187 312" fill="none" stroke={suitHi} strokeOpacity=".4" strokeWidth="4" strokeLinecap="round" />
          <rect x="170" y="364" width="40" height="36" rx="14" fill={dark} />
          <rect x="176" y="368" width="28" height="5" rx="2.5" fill="#2dd4ff" fillOpacity=".7" />
        </g>
      </g>

      {/* torso */}
      <path d="M100 130 Q100 112 120 112 L180 112 Q200 112 200 130 L192 232 Q190 248 174 248 L126 248 Q110 248 108 232 Z" fill="url(#sk-torso)" />
      <path d="M122 118 L129 236 M178 118 L171 236" stroke={dark} strokeOpacity=".5" strokeWidth="7" strokeLinecap="round" />
      <rect x="112" y="226" width="76" height="13" rx="6" fill={dark} />
      <rect x="142" y="228" width="16" height="9" rx="3" fill="#2dd4ff" fillOpacity=".85" />
      {/* bespoke interlocking AM mission-patch crest on the chest */}
      <g>
        <rect x="128" y="167" width="44" height="42" rx="11" fill="#091222" fillOpacity=".92" stroke="#e3c567" strokeOpacity=".55" strokeWidth="1.4" />
        <path d="M134 198 L143.5 176.5 L150 192" fill="none" stroke="url(#sk-am-cyan)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M138.5 191.5 H147.5" fill="none" stroke="#2dd4ff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M148 198 L152.5 177.5 L158.5 189.5 L164.5 177.5 L166.5 198" fill="none" stroke="url(#sk-am-gold)" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="143.5" cy="176.5" r="2.3" fill="#3ddc97" />
      </g>

      {/* arms. Pivot at the shoulders. */}
      <g className="sk-armL">
        <g className="sk-sway-armL">
          <path d="M110 134 L66 172 L36 214" fill="none" stroke="#3552c4" strokeWidth="28" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M104 126 L62 162" fill="none" stroke={suitHi} strokeOpacity=".45" strokeWidth="4" strokeLinecap="round" />
          <circle cx="34" cy="216" r="17" fill={dark} />
          <text x="70" y="167" fontFamily="Sora, system-ui, sans-serif" fontWeight="700" fontSize="13" fill="#dff3ff" transform="rotate(-42 70 167)">V</text>
        </g>
      </g>
      <g className="sk-armR">
        <g className="sk-sway-armR">
          <path d="M190 134 L234 172 L264 214" fill="none" stroke="#3552c4" strokeWidth="28" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M196 126 L238 162" fill="none" stroke={suitHi} strokeOpacity=".45" strokeWidth="4" strokeLinecap="round" />
          <circle cx="266" cy="216" r="17" fill={dark} />
          <text x="226" y="167" fontFamily="Sora, system-ui, sans-serif" fontWeight="700" fontSize="13" fill="#dff3ff" transform="rotate(42 226 167)">V</text>
        </g>
      </g>

      {/* head */}
      <rect x="136" y="100" width="28" height="24" rx="8" fill="#1d2f78" />
      <circle cx="150" cy="72" r="41" fill="url(#sk-helm)" />
      <path d="M150 33 L150 55" stroke="#2dd4ff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="109" cy="76" r="8" fill="#9fb2d0" />
      <circle cx="191" cy="76" r="8" fill="#9fb2d0" />
      <path d="M119 70 Q119 54 150 54 Q181 54 181 70 L181 82 Q181 98 150 98 Q119 98 119 82 Z" fill="url(#sk-visor)" />
      <path d="M127 64 Q141 57 158 59 L130 88 Z" fill="url(#sk-glare)" />
      <path d="M133 102 Q150 112 167 102" fill="none" stroke="#7f93b6" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
