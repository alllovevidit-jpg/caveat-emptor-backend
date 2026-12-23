/**
 * Unified, studio-polished Midnight-Navy & Apricot-Champagne Cat avatar for Caveat Emptor.
 * Single locked SVG coordinate space — limbs, paws, scarf, and tail never detach or separate
 * during scroll, idle bobbing, or responsive scaling.
 */
export function Skydiver({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 300 430"
      role="img"
      aria-label="Caveat Emptor tailored Cat avatar with AM monogram"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="sk-aura" cx="50%" cy="46%" r="48%">
          <stop offset="0" stopColor="#2dd4ff" stopOpacity=".2" />
          <stop offset=".58" stopColor="#e3c567" stopOpacity=".09" />
          <stop offset="1" stopColor="#06090f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sk-head" cx="42%" cy="28%" r="76%">
          <stop offset="0" stopColor="#fff6e3" />
          <stop offset=".6" stopColor="#f0c88e" />
          <stop offset="1" stopColor="#c48d4e" />
        </radialGradient>
        <linearGradient id="sk-coat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2e4b85" />
          <stop offset=".52" stopColor="#14254a" />
          <stop offset="1" stopColor="#081126" />
        </linearGradient>
        <linearGradient id="sk-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff5d1" />
          <stop offset=".52" stopColor="#e3c567" />
          <stop offset="1" stopColor="#ad812c" />
        </linearGradient>
        <linearGradient id="sk-tail" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3cd95" />
          <stop offset="1" stopColor="#b57b3e" />
        </linearGradient>
      </defs>

      {/* Soft ambient sky halo */}
      <circle cx="150" cy="202" r="136" fill="url(#sk-aura)" />

      {/* Plush curved tail seamlessly anchored behind the coat */}
      <path
        d="M156 266 C204 268, 232 234, 222 198 C218 180, 200 184, 200 202 C200 226, 186 254, 156 258 Z"
        fill="url(#sk-tail)"
        stroke="rgba(255, 243, 201, 0.35)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M221 198 C219 185, 207 182, 201 190 C205 198, 213 201, 221 198 Z" fill="#fffdf8" />

      {/* Flowing champagne-gold silk scarf ribbons */}
      <path
        d="M124 156 C86 164, 58 196, 48 232 C68 227, 90 210, 118 178 Z"
        fill="url(#sk-gold)"
        stroke="rgba(255, 255, 255, 0.44)"
        strokeWidth="1.1"
      />
      <path d="M114 166 C90 178, 68 202, 59 220" fill="none" stroke="#fff9e2" strokeOpacity=".65" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M176 156 C214 164, 242 196, 252 232 C232 227, 210 210, 182 178 Z"
        fill="url(#sk-gold)"
        stroke="rgba(255, 255, 255, 0.44)"
        strokeWidth="1.1"
      />
      <path d="M186 166 C210 178, 232 202, 241 220" fill="none" stroke="#fff9e2" strokeOpacity=".65" strokeWidth="1.4" strokeLinecap="round" />

      {/* Hind legs & soft rounded paws permanently locked into coat hem */}
      <path
        d="M126 254 C122 278, 122 298, 128 308 C133 313, 142 312, 144 303 C146 292, 145 274, 143 254 Z"
        fill="url(#sk-head)"
        stroke="#162547"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M132 308 V302 M138 308 V302" stroke="rgba(22,37,71,0.34)" strokeWidth="1.2" strokeLinecap="round" />
      <path
        d="M157 254 C155 274, 154 292, 156 303 C158 312, 167 313, 172 308 C178 298, 178 278, 174 254 Z"
        fill="url(#sk-head)"
        stroke="#162547"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M162 308 V302 M168 308 V302" stroke="rgba(22,37,71,0.34)" strokeWidth="1.2" strokeLinecap="round" />

      {/* Tailored midnight-navy coat body */}
      <path
        d="M150 144 C178 144, 192 174, 186 226 C182 264, 168 282, 150 282 C132 282, 118 264, 114 226 C108 174, 122 144, 150 144 Z"
        fill="url(#sk-coat)"
        stroke="rgba(165, 228, 255, 0.38)"
        strokeWidth="1.5"
      />
      {/* Tailored coat seams & champagne hem piping */}
      <path d="M124 166 Q128 216 132 268 M176 166 Q172 216 168 268" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M120 262 Q150 270 180 262" fill="none" stroke="rgba(227, 197, 103, 0.34)" strokeWidth="1.4" strokeLinecap="round" />

      {/* Attached coat sleeves & front paws */}
      <path d="M116 166 C104 186, 106 208, 118 218 C124 222, 130 214, 126 204 C122 194, 120 182, 122 172 Z" fill="url(#sk-coat)" stroke="rgba(165, 228, 255, 0.3)" strokeWidth="1.2" />
      <circle cx="121" cy="214" r="7.5" fill="url(#sk-head)" stroke="#162547" strokeWidth="1.1" />
      <path d="M184 166 C196 186, 194 208, 182 218 C176 222, 170 214, 174 204 C178 194, 180 182, 178 172 Z" fill="url(#sk-coat)" stroke="rgba(165, 228, 255, 0.3)" strokeWidth="1.2" />
      <circle cx="179" cy="214" r="7.5" fill="url(#sk-head)" stroke="#162547" strokeWidth="1.1" />

      {/* Champagne-gold collar + jewel clasp */}
      <path d="M118 154 Q150 174 182 154" fill="none" stroke="url(#sk-gold)" strokeWidth="6.2" strokeLinecap="round" />
      <path d="M122 153 Q150 171 178 153" fill="none" stroke="#fff9e2" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="150" cy="166" r="4" fill="#0d1a36" stroke="url(#sk-gold)" strokeWidth="1.7" />
      <circle cx="150" cy="166" r="1.6" fill="#7be3ff" />

      {/* Balanced, crisp AM embroidery on the navy chest */}
      <g>
        <path
          d="M132 220 L141 186 L149.5 216"
          fill="none"
          stroke="#fffdf7"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="135.5" y1="207" x2="146" y2="207" stroke="#7be3ff" strokeWidth="2.6" strokeLinecap="round" />
        <path
          d="M150.5 216 L155.5 186 L161.5 203 L167.5 186 L171.5 220"
          fill="none"
          stroke="url(#sk-gold)"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Soft, gently rounded cat ears */}
      <path d="M108 106 C100 76, 102 58, 110 56 C118 54, 130 68, 140 82 Z" fill="url(#sk-head)" stroke="rgba(255, 243, 201, 0.45)" strokeWidth="1.2" />
      <path d="M192 106 C200 76, 198 58, 190 56 C182 54, 170 68, 160 82 Z" fill="url(#sk-head)" stroke="rgba(255, 243, 201, 0.45)" strokeWidth="1.2" />
      <path d="M112 96 C108 76, 109 66, 114 65 C119 64, 126 73, 132 82 Z" fill="#fff6e3" opacity=".9" />
      <path d="M188 96 C192 76, 191 66, 186 65 C181 64, 174 73, 168 82 Z" fill="#fff6e3" opacity=".9" />

      {/* Warm cream rounded cat head */}
      <path
        d="M150 76 C182 76, 200 94, 196 120 C192 142, 172 154, 150 154 C128 154, 108 142, 104 120 C100 94, 118 76, 150 76 Z"
        fill="url(#sk-head)"
        stroke="rgba(255, 243, 201, 0.48)"
        strokeWidth="1.4"
      />

      {/* Soft ivory muzzle cushion */}
      <ellipse cx="150" cy="130" rx="22" ry="13" fill="#fffaf0" fillOpacity=".82" />

      {/* Subtle warm cheek glow */}
      <ellipse cx="117" cy="126" rx="7" ry="4" fill="#e89b8e" fillOpacity=".24" />
      <ellipse cx="183" cy="126" rx="7" ry="4" fill="#e89b8e" fillOpacity=".24" />

      {/* Serene, warm dark-espresso eyes with crisp pearl + cyan glints */}
      <circle cx="131" cy="113" r="6.6" fill="#10182b" />
      <circle cx="169" cy="113" r="6.6" fill="#10182b" />
      <circle cx="128.8" cy="110" r="2.3" fill="#ffffff" />
      <circle cx="166.8" cy="110" r="2.3" fill="#ffffff" />
      <circle cx="133.2" cy="116" r="1.3" fill="#7be3ff" />
      <circle cx="171.2" cy="116" r="1.3" fill="#7be3ff" />

      {/* Delicate obsidian-navy nose & calm wholesome smile */}
      <path d="M146 123 Q150 120 154 123 L150 128 Z" fill="#17274a" />
      <path d="M142 131 Q146 135 150 130 Q154 135 158 131" fill="none" stroke="#17274a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      {/* Minimalist soft whiskers */}
      <path d="M112 122 L94 119 M112 129 L94 131" stroke="rgba(22, 37, 71, 0.3)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M188 122 L206 119 M188 129 L206 131" stroke="rgba(22, 37, 71, 0.3)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
