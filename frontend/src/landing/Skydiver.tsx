import { useId } from "react";

/**
 * Refined Luxury Wholesome Cat Mascot for Caveat Emptor.
 * - Zero wing-like scarf flaps — clean, tailored executive silhouette.
 * - Seamless continuous limb/sleeve/paw anatomy (no disconnected circles or stubs).
 * - Soft atmospheric rim lighting & subtle lower nebula fade so the mascot feels
 *   physically part of the background on both mobile and desktop.
 * - Keeps the signature embroidered "AM" monogram 100% intact.
 * - Uses React useId() so every instance has isolated SVG <defs> IDs.
 */
export function Skydiver({ className = "" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg
      className={className}
      viewBox="0 0 300 430"
      role="img"
      aria-label="Caveat Emptor tailored cat mascot wearing a midnight-navy overcoat with AM monogram"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* Atmospheric back-light blending directly into the obsidian/cyan/gold nebula */}
        <radialGradient id={`${uid}-sk-aura`} cx="50%" cy="44%" r="50%">
          <stop offset="0%" stopColor="#2dd4ff" stopOpacity="0.2" />
          <stop offset="44%" stopColor="#e5c158" stopOpacity="0.1" />
          <stop offset="76%" stopColor="#7c5cff" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#04070f" stopOpacity="0" />
        </radialGradient>

        {/* Warm plush apricot-cream fur gradient */}
        <radialGradient id={`${uid}-sk-head`} cx="44%" cy="28%" r="76%">
          <stop offset="0%" stopColor="#fffdf6" />
          <stop offset="42%" stopColor="#fae2ba" />
          <stop offset="78%" stopColor="#e3b176" />
          <stop offset="100%" stopColor="#b87e45" />
        </radialGradient>

        {/* Soft forehead top-light sheen */}
        <radialGradient id={`${uid}-sk-head-sheen`} cx="42%" cy="18%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>

        {/* Velvety rose-cream inner ear */}
        <linearGradient id={`${uid}-sk-ear-inner`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff5f0" />
          <stop offset="100%" stopColor="#efb3aa" />
        </linearGradient>

        {/* Tailored midnight-obsidian navy wool coat blending toward deep space */}
        <linearGradient id={`${uid}-sk-coat`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#29457a" />
          <stop offset="42%" stopColor="#122142" />
          <stop offset="82%" stopColor="#081122" />
          <stop offset="100%" stopColor="#050a16" />
        </linearGradient>

        {/* Smooth sleeve shading */}
        <linearGradient id={`${uid}-sk-sleeve`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1f3868" />
          <stop offset="70%" stopColor="#0f1d38" />
          <stop offset="100%" stopColor="#081124" />
        </linearGradient>

        {/* Satin lapel */}
        <linearGradient id={`${uid}-sk-lapel`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1d3560" />
          <stop offset="100%" stopColor="#0a152a" />
        </linearGradient>

        {/* Brushed champagne gold */}
        <linearGradient id={`${uid}-sk-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff9e2" />
          <stop offset="38%" stopColor="#f3d882" />
          <stop offset="74%" stopColor="#cfa042" />
          <stop offset="100%" stopColor="#94681c" />
        </linearGradient>

        <linearGradient id={`${uid}-sk-gold-soft`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff7d8" />
          <stop offset="100%" stopColor="#d4ab4e" />
        </linearGradient>

        {/* Subtle low tail gradient (tucked cleanly low — zero wing silhouette) */}
        <linearGradient id={`${uid}-sk-tail`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e8ba82" />
          <stop offset="70%" stopColor="#c48a4f" />
          <stop offset="100%" stopColor="#8d5a29" />
        </linearGradient>

        {/* Deep expressive warm-sapphire jewel eye */}
        <radialGradient id={`${uid}-sk-eye`} cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#2c4370" />
          <stop offset="48%" stopColor="#0f1a30" />
          <stop offset="100%" stopColor="#050912" />
        </radialGradient>

        {/* Paw fur gradient matching legs smoothly */}
        <radialGradient id={`${uid}-sk-paw`} cx="45%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#fff7e8" />
          <stop offset="55%" stopColor="#f2cfa0" />
          <stop offset="100%" stopColor="#c9935a" />
        </radialGradient>

        {/* Subtle atmospheric lower fade so paws dissolve softly into the sky */}
        <linearGradient id={`${uid}-sk-lower-fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#050c1a" stopOpacity="0" />
          <stop offset="100%" stopColor="#050c1a" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      <style>{`
        @keyframes sk-blink {
          0%, 91%, 100% { transform: scaleY(1); }
          94.5% { transform: scaleY(0.06); }
        }
        @keyframes sk-tail-sway {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(3.5deg); }
        }
        @keyframes sk-breathe {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2.5px); }
        }
        .sk-eyes { transform-origin: 150px 115px; animation: sk-blink 4.8s ease-in-out infinite; }
        .sk-tail { transform-origin: 162px 274px; animation: sk-tail-sway 4.8s ease-in-out infinite; }
        .sk-body-calm { animation: sk-breathe 4.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .sk-eyes, .sk-tail, .sk-body-calm { animation: none; }
        }
      `}</style>

      {/* Soft atmospheric halo melting mascot into the dark sky */}
      <circle cx="150" cy="196" r="142" fill={`url(#${uid}-sk-aura)`} />

      {/* Low, graceful tucked cat tail curling gently below the hem (zero wing look!) */}
      <g className="sk-tail">
        <path
          d="M164 268 C192 276, 212 288, 206 302 C202 311, 186 308, 182 296 C178 286, 170 282, 160 282 Z"
          fill={`url(#${uid}-sk-tail)`}
          stroke="rgba(140, 90, 44, 0.25)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path
          d="M206 294 C208 302, 198 310, 189 306 C192 298, 199 294, 206 294 Z"
          fill="#fffdf6"
          fillOpacity="0.92"
        />
      </g>

      {/* Continuous, anatomically grounded lower legs & soft rounded paws */}
      <g>
        {/* Left leg + paw as one seamless flowing shape */}
        <path
          d="M127 262 C125 280, 125 294, 126 303 C126 312, 133 316, 140 315 C146 314, 148 307, 147 298 C146 286, 145 274, 145 262 Z"
          fill={`url(#${uid}-sk-paw)`}
          stroke="rgba(120, 74, 34, 0.22)"
          strokeWidth="0.9"
        />
        <path d="M132 314 V308 M138 314 V308" stroke="rgba(120, 74, 34, 0.3)" strokeWidth="1.2" strokeLinecap="round" />

        {/* Right leg + paw as one seamless flowing shape */}
        <path
          d="M155 262 C155 274, 154 286, 153 298 C152 307, 154 314, 160 315 C167 316, 174 312, 174 303 C175 294, 175 280, 173 262 Z"
          fill={`url(#${uid}-sk-paw)`}
          stroke="rgba(120, 74, 34, 0.22)"
          strokeWidth="0.9"
        />
        <path d="M162 314 V308 M168 314 V308" stroke="rgba(120, 74, 34, 0.3)" strokeWidth="1.2" strokeLinecap="round" />
      </g>

      {/* Bespoke midnight-navy tailored double-breasted coat body (one smooth silhouette) */}
      <path
        d="M150 146 C180 146, 194 174, 189 232 C185 268, 171 284, 150 284 C129 284, 115 268, 111 232 C106 174, 120 146, 150 146 Z"
        fill={`url(#${uid}-sk-coat)`}
        stroke="rgba(120, 224, 255, 0.26)"
        strokeWidth="1.15"
      />
      {/* Cool cyan left rim light + warm gold right rim light (ambient sky match) */}
      <path d="M122 158 Q115 182 114 214" fill="none" stroke="#8eeeff" strokeOpacity="0.3" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M178 158 Q185 182 186 214" fill="none" stroke="#ffecb2" strokeOpacity="0.3" strokeWidth="1.5" strokeLinecap="round" />

      {/* Satin notch lapels */}
      <path d="M132 157 L149 181 L138 190 L125 167 Z" fill={`url(#${uid}-sk-lapel)`} stroke="rgba(229, 193, 88, 0.34)" strokeWidth="0.95" strokeLinejoin="round" />
      <path d="M168 157 L151 181 L162 190 L175 167 Z" fill={`url(#${uid}-sk-lapel)`} stroke="rgba(229, 193, 88, 0.34)" strokeWidth="0.95" strokeLinejoin="round" />

      {/* Champagne pocket square */}
      <path d="M165 202 L173 197 L176 203 Z" fill={`url(#${uid}-sk-gold-soft)`} opacity="0.92" />
      <line x1="164" y1="203" x2="177" y2="203" stroke="rgba(229, 193, 88, 0.55)" strokeWidth="1.1" strokeLinecap="round" />

      {/* Double-breasted gold crest buttons */}
      <circle cx="139" cy="236" r="2.7" fill={`url(#${uid}-sk-gold)`} />
      <circle cx="161" cy="236" r="2.7" fill={`url(#${uid}-sk-gold)`} />
      <circle cx="140" cy="252" r="2.7" fill={`url(#${uid}-sk-gold)`} />
      <circle cx="160" cy="252" r="2.7" fill={`url(#${uid}-sk-gold)`} />

      {/* Champagne-gold hem piping */}
      <path d="M119 266 Q150 274 181 266" fill="none" stroke={`url(#${uid}-sk-gold)`} strokeOpacity="0.42" strokeWidth="1.5" strokeLinecap="round" />

      {/* Seamlessly blended coat sleeves with cuffs & naturally emerging curved paws */}
      <g>
        {/* Left arm: continuous shoulder -> curved sleeve -> gold cuff -> emerging paw */}
        <path
          d="M123 158 C108 168, 102 192, 106 218 C108 228, 117 230, 123 224 C128 218, 126 198, 126 178 Z"
          fill={`url(#${uid}-sk-sleeve)`}
          stroke="rgba(120, 224, 255, 0.22)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path d="M107 216 Q116 221 124 215" fill="none" stroke={`url(#${uid}-sk-gold)`} strokeOpacity="0.58" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M108 221 C108 231, 114 236, 121 234 C126 232, 127 225, 124 219 Z"
          fill={`url(#${uid}-sk-paw)`}
          stroke="rgba(120, 74, 34, 0.24)"
          strokeWidth="0.9"
        />
        <path d="M113 233 V229 M118 233 V229" stroke="rgba(120, 74, 34, 0.28)" strokeWidth="1" strokeLinecap="round" />

        {/* Right arm — calm, natural, locked to the coat shoulder */}
        <path
          d="M177 158 C192 168, 198 192, 194 218 C192 228, 183 230, 177 224 C172 218, 174 198, 174 178 Z"
          fill={`url(#${uid}-sk-sleeve)`}
          stroke="rgba(255, 236, 178, 0.22)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path d="M193 216 Q184 221 176 215" fill="none" stroke={`url(#${uid}-sk-gold)`} strokeOpacity="0.58" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M192 221 C192 231, 186 236, 179 234 C174 232, 173 225, 176 219 Z"
          fill={`url(#${uid}-sk-paw)`}
          stroke="rgba(120, 74, 34, 0.24)"
          strokeWidth="0.9"
        />
        <path d="M187 233 V229 M182 233 V229" stroke="rgba(120, 74, 34, 0.28)" strokeWidth="1" strokeLinecap="round" />
      </g>

      {/* Clean tailored champagne-gold collar + glowing sapphire clasp (zero flaps!) */}
      <path d="M117 155 Q150 176 183 155" fill="none" stroke={`url(#${uid}-sk-gold)`} strokeWidth="6.4" strokeLinecap="round" />
      <path d="M121 153.5 Q150 173 179 153.5" fill="none" stroke="#fffdf2" strokeOpacity="0.68" strokeWidth="1.25" strokeLinecap="round" />
      <circle cx="150" cy="167.2" r="5" fill="#0b1833" stroke={`url(#${uid}-sk-gold)`} strokeWidth="1.8" />
      <circle cx="150" cy="167.2" r="2.1" fill="#7be3ff" />
      <circle cx="149.1" cy="166.2" r="0.8" fill="#ffffff" />

      {/* Signature embroidered AM monogram — 100% preserved and crisp */}
      <g>
        <path
          d="M132 221 L141 187 L149.5 217"
          fill="none"
          stroke="#fffdf7"
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="135.5" y1="208" x2="146" y2="208" stroke="#7be3ff" strokeWidth="2.7" strokeLinecap="round" />
        <path
          d="M150.5 217 L155.5 187 L161.5 204 L167.5 187 L171.5 221"
          fill="none"
          stroke={`url(#${uid}-sk-gold)`}
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Soft rounded cat ears — serene, natural, symmetrical */}
      <path d="M104 112 C95 77, 98 55, 109 53 C119 51, 134 65, 143 82 Z" fill={`url(#${uid}-sk-head)`} stroke="rgba(255, 245, 214, 0.42)" strokeWidth="1.1" />
      <path d="M110 99 C105 76, 108 65, 114 64 C120 63, 128 73, 135 83 Z" fill={`url(#${uid}-sk-ear-inner)`} opacity="0.94" />
      <path d="M196 112 C205 77, 202 55, 191 53 C181 51, 166 65, 157 82 Z" fill={`url(#${uid}-sk-head)`} stroke="rgba(255, 245, 214, 0.42)" strokeWidth="1.1" />
      <path d="M190 99 C195 76, 192 65, 186 64 C180 63, 172 73, 165 83 Z" fill={`url(#${uid}-sk-ear-inner)`} opacity="0.94" />

      {/* Round, warm, wholesome cat head + soft studio top sheen */}
      <path
        d="M150 74 C188 74, 207 95, 202 123 C197 146, 175 157, 150 157 C125 157, 103 146, 98 123 C93 95, 112 74, 150 74 Z"
        fill={`url(#${uid}-sk-head)`}
        stroke="rgba(255, 245, 214, 0.48)"
        strokeWidth="1.2"
      />
      <ellipse cx="146" cy="95" rx="38" ry="19" fill={`url(#${uid}-sk-head-sheen)`} />

      {/* Subtle forehead tabby tufts */}
      <path d="M150 81 V89 M141.5 83.5 L144 89.5 M158.5 83.5 L156 89.5" stroke="rgba(168, 108, 52, 0.28)" strokeWidth="2.1" strokeLinecap="round" />

      {/* Soft ivory plush muzzle */}
      <ellipse cx="150" cy="133" rx="25" ry="14" fill="#fffdf6" fillOpacity="0.9" />

      {/* Wholesome rosy peach blush cheeks */}
      <ellipse cx="114" cy="127" rx="9.5" ry="5.2" fill="#f29b94" fillOpacity="0.32" />
      <ellipse cx="186" cy="127" rx="9.5" ry="5.2" fill="#f29b94" fillOpacity="0.32" />

      {/* Gentle kind eyebrow curves */}
      <path d="M120 101 Q130 96 139 101" fill="none" stroke="rgba(100, 62, 32, 0.26)" strokeWidth="1.45" strokeLinecap="round" />
      <path d="M161 101 Q170 96 180 101" fill="none" stroke="rgba(100, 62, 32, 0.26)" strokeWidth="1.45" strokeLinecap="round" />

      {/* Bigger, warmer sapphire jewel eyes with double pearl/cyan catchlights */}
      <g className="sk-eyes">
        <circle cx="129.5" cy="115" r="9.2" fill={`url(#${uid}-sk-eye)`} />
        <circle cx="170.5" cy="115" r="9.2" fill={`url(#${uid}-sk-eye)`} />
        <path d="M123.5 119 A7 7 0 0 0 135.5 119" fill="none" stroke="#f0d57d" strokeOpacity="0.52" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M164.5 119 A7 7 0 0 0 176.5 119" fill="none" stroke="#f0d57d" strokeOpacity="0.52" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="126.4" cy="111.2" r="3.2" fill="#ffffff" />
        <circle cx="167.4" cy="111.2" r="3.2" fill="#ffffff" />
        <circle cx="132.8" cy="118.4" r="1.6" fill="#8ceeff" />
        <circle cx="173.8" cy="118.4" r="1.6" fill="#8ceeff" />
      </g>

      {/* Cute rounded soft-coral nose & wholesome gentle smile */}
      <path d="M145.5 124.5 Q150 121.5 154.5 124.5 Q153 128.5 150 129.5 Q147 128.5 145.5 124.5 Z" fill="#d97b76" />
      <path d="M141.5 133 Q146 137.5 150 131.5 Q154 137.5 158.5 133" fill="none" stroke="#472e20" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      {/* Delicate soft whiskers */}
      <path d="M108 123 L89 119.5 M108 130 L89 132.5" stroke="rgba(120, 78, 42, 0.32)" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M192 123 L211 119.5 M192 130 L211 132.5" stroke="rgba(120, 78, 42, 0.32)" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}
