/**
 * Luxury editorial Midnight-Navy & Apricot-Champagne Cat mascot for Caveat Emptor.
 * Single locked SVG coordinate space (300x430) — limbs, paws, scarf, ears, and tail
 * never detach or drift during scroll choreography, idle bobbing, or responsive scaling.
 */
export function Skydiver({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 300 430"
      role="img"
      aria-label="Caveat Emptor tailored cat mascot wearing a midnight-navy overcoat with AM monogram"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="sk-aura" cx="50%" cy="46%" r="50%">
          <stop offset="0" stopColor="#2dd4ff" stopOpacity=".24" />
          <stop offset=".48" stopColor="#e3c567" stopOpacity=".12" />
          <stop offset=".8" stopColor="#7c5cff" stopOpacity=".05" />
          <stop offset="1" stopColor="#06090f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sk-head" cx="40%" cy="24%" r="78%">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset=".48" stopColor="#f5d4a0" />
          <stop offset=".82" stopColor="#d8a263" />
          <stop offset="1" stopColor="#ad7439" />
        </radialGradient>
        <radialGradient id="sk-head-sheen" cx="35%" cy="18%" r="48%">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".46" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sk-ear-inner" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6ea" />
          <stop offset="1" stopColor="#e7b6a4" />
        </linearGradient>
        <linearGradient id="sk-coat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f4d86" />
          <stop offset=".42" stopColor="#132347" />
          <stop offset=".82" stopColor="#091328" />
          <stop offset="1" stopColor="#050b18" />
        </linearGradient>
        <linearGradient id="sk-lapel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#203866" />
          <stop offset="1" stopColor="#0b162e" />
        </linearGradient>
        <linearGradient id="sk-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff9df" />
          <stop offset=".4" stopColor="#f0d57d" />
          <stop offset=".75" stopColor="#cf9f42" />
          <stop offset="1" stopColor="#94681c" />
        </linearGradient>
        <linearGradient id="sk-gold-soft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="1" stopColor="#d4ab4e" />
        </linearGradient>
        <linearGradient id="sk-tail" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6d59e" />
          <stop offset=".68" stopColor="#d19857" />
          <stop offset="1" stopColor="#9c642b" />
        </linearGradient>
        <radialGradient id="sk-eye" cx="38%" cy="32%" r="72%">
          <stop offset="0" stopColor="#253659" />
          <stop offset=".5" stopColor="#0d1527" />
          <stop offset="1" stopColor="#050912" />
        </radialGradient>
        <linearGradient id="sk-orbit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e3c567" stopOpacity=".5" />
          <stop offset=".5" stopColor="#2dd4ff" stopOpacity=".3" />
          <stop offset="1" stopColor="#e3c567" stopOpacity="0" />
        </linearGradient>
      </defs>

      <style>{`
        @keyframes sk-blink {
          0%, 92%, 100% { transform: scaleY(1); }
          95% { transform: scaleY(0.08); }
        }
        @keyframes sk-tail-sway {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(4.5deg); }
        }
        @keyframes sk-scarf-l {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(3.2deg); }
        }
        @keyframes sk-scarf-r {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(-3.2deg); }
        }
        @keyframes sk-orbit-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .sk-eyes { transform-origin: 150px 113px; animation: sk-blink 4.8s ease-in-out infinite; }
        .sk-tail { transform-origin: 158px 258px; animation: sk-tail-sway 4.2s ease-in-out infinite; }
        .sk-scarf-l { transform-origin: 118px 162px; animation: sk-scarf-l 3.6s ease-in-out infinite; }
        .sk-scarf-r { transform-origin: 182px 162px; animation: sk-scarf-r 3.6s ease-in-out infinite; }
        .sk-orbit { transform-origin: 150px 186px; animation: sk-orbit-spin 36s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .sk-eyes, .sk-tail, .sk-scarf-l, .sk-scarf-r, .sk-orbit { animation: none; }
        }
      `}</style>

      {/* Ambient luminous halo */}
      <circle cx="150" cy="198" r="142" fill="url(#sk-aura)" />

      {/* Precision chronometer orbital rings */}
      <g className="sk-orbit" opacity=".68">
        <circle cx="150" cy="186" r="118" fill="none" stroke="url(#sk-orbit)" strokeWidth="1" strokeDasharray="10 8" />
        <path d="M56 130 A110 110 0 0 1 244 130" fill="none" stroke="#e3c567" strokeOpacity=".24" strokeWidth="1" />
        <path d="M72 260 A106 106 0 0 0 228 260" fill="none" stroke="#2dd4ff" strokeOpacity=".2" strokeWidth="1" />
        <circle cx="56" cy="130" r="2.2" fill="#e3c567" fillOpacity=".7" />
        <circle cx="244" cy="130" r="2.2" fill="#2dd4ff" fillOpacity=".7" />
      </g>

      {/* Plush curved tail with cream tip anchored cleanly behind the coat */}
      <g className="sk-tail">
        <path
          d="M156 266 C206 270, 236 234, 224 196 C219 177, 199 182, 200 202 C200 228, 186 254, 156 258 Z"
          fill="url(#sk-tail)"
          stroke="rgba(255, 245, 210, 0.42)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M223 196 C221 182, 207 179, 200 188 C205 198, 214 201, 223 196 Z" fill="#fffdf6" />
        <path d="M180 256 C202 246, 215 224, 214 204" fill="none" stroke="#fff7df" strokeOpacity=".28" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Dual-layer flowing champagne-gold silk scarf ribbons */}
      <g>
        <g className="sk-scarf-l">
          <path
            d="M124 156 C82 164, 54 198, 44 236 C66 230, 90 212, 118 178 Z"
            fill="url(#sk-gold)"
            stroke="rgba(255, 255, 255, 0.5)"
            strokeWidth="1.1"
          />
          <path d="M114 166 C88 180, 66 204, 55 224" fill="none" stroke="#fffdf0" strokeOpacity=".72" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M44 236 L40 242 M49 233 L46 240 M55 230 L53 237" stroke="url(#sk-gold-soft)" strokeWidth="1.3" strokeLinecap="round" />
        </g>

        <g className="sk-scarf-r">
          <path
            d="M176 156 C218 164, 246 198, 256 236 C234 230, 210 212, 182 178 Z"
            fill="url(#sk-gold)"
            stroke="rgba(255, 255, 255, 0.5)"
            strokeWidth="1.1"
          />
          <path d="M186 166 C212 180, 234 204, 245 224" fill="none" stroke="#fffdf0" strokeOpacity=".72" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M256 236 L260 242 M251 233 L254 240 M245 230 L247 237" stroke="url(#sk-gold-soft)" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      </g>

      {/* Tailored hind legs & soft rounded paws permanently locked into coat hem */}
      <path
        d="M126 254 C122 278, 122 299, 128 309 C133 314, 142 313, 144 304 C146 292, 145 274, 143 254 Z"
        fill="url(#sk-head)"
        stroke="#162547"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M132 309 V303 M138 309 V303" stroke="rgba(22,37,71,0.34)" strokeWidth="1.2" strokeLinecap="round" />
      <path
        d="M157 254 C155 274, 154 292, 156 304 C158 313, 167 314, 172 309 C178 299, 178 278, 174 254 Z"
        fill="url(#sk-head)"
        stroke="#162547"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M162 309 V303 M168 309 V303" stroke="rgba(22,37,71,0.34)" strokeWidth="1.2" strokeLinecap="round" />

      {/* Bespoke midnight-navy double-breasted coat body */}
      <path
        d="M150 144 C180 144, 194 174, 188 228 C184 266, 170 284, 150 284 C130 284, 116 266, 112 228 C106 174, 120 144, 150 144 Z"
        fill="url(#sk-coat)"
        stroke="rgba(165, 228, 255, 0.45)"
        strokeWidth="1.4"
      />
      {/* Specular shoulder rim lights */}
      <path d="M122 156 Q116 178 115 206" fill="none" stroke="#9be8ff" strokeOpacity=".34" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M178 156 Q184 178 185 206" fill="none" stroke="#f7e7a6" strokeOpacity=".32" strokeWidth="1.6" strokeLinecap="round" />

      {/* Tailored satin notch lapels */}
      <path d="M132 156 L149 180 L138 190 L125 166 Z" fill="url(#sk-lapel)" stroke="rgba(227, 197, 103, 0.36)" strokeWidth="1" strokeLinejoin="round" />
      <path d="M168 156 L151 180 L162 190 L175 166 Z" fill="url(#sk-lapel)" stroke="rgba(227, 197, 103, 0.36)" strokeWidth="1" strokeLinejoin="round" />

      {/* Crisp champagne pocket square hint */}
      <path d="M165 202 L173 197 L176 203 Z" fill="url(#sk-gold-soft)" opacity=".9" />
      <line x1="164" y1="203" x2="177" y2="203" stroke="rgba(227, 197, 103, 0.55)" strokeWidth="1.1" strokeLinecap="round" />

      {/* Double-breasted gold crest buttons */}
      <circle cx="139" cy="236" r="2.7" fill="url(#sk-gold)" />
      <circle cx="161" cy="236" r="2.7" fill="url(#sk-gold)" />
      <circle cx="140" cy="252" r="2.7" fill="url(#sk-gold)" />
      <circle cx="160" cy="252" r="2.7" fill="url(#sk-gold)" />

      {/* Tailored seam & champagne-gold hem piping */}
      <path d="M120 264 Q150 272 180 264" fill="none" stroke="url(#sk-gold)" strokeOpacity=".42" strokeWidth="1.6" strokeLinecap="round" />

      {/* Attached coat sleeves & soft front paws */}
      <path d="M115 166 C103 188, 105 210, 118 220 C124 224, 130 216, 126 205 C122 194, 120 182, 122 172 Z" fill="url(#sk-coat)" stroke="rgba(165, 228, 255, 0.36)" strokeWidth="1.2" />
      <circle cx="121" cy="215" r="7.8" fill="url(#sk-head)" stroke="#162547" strokeWidth="1.1" />
      <path d="M185 166 C197 188, 195 210, 182 220 C176 224, 170 216, 174 205 C178 194, 180 182, 178 172 Z" fill="url(#sk-coat)" stroke="rgba(165, 228, 255, 0.36)" strokeWidth="1.2" />
      <circle cx="179" cy="215" r="7.8" fill="url(#sk-head)" stroke="#162547" strokeWidth="1.1" />

      {/* Champagne-gold silk collar + diamond-sapphire clasp */}
      <path d="M116 154 Q150 175 184 154" fill="none" stroke="url(#sk-gold)" strokeWidth="6.8" strokeLinecap="round" />
      <path d="M120 152.5 Q150 172 180 152.5" fill="none" stroke="#fffdf0" strokeOpacity=".65" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="150" cy="166.5" r="5" fill="#0b1833" stroke="url(#sk-gold)" strokeWidth="1.9" />
      <circle cx="150" cy="166.5" r="2.1" fill="#7be3ff" />
      <circle cx="149.1" cy="165.5" r=".8" fill="#ffffff" />

      {/* Signature AM embroidered monogram on the tailored navy chest */}
      <g>
        <path
          d="M132 221 L141 187 L149.5 217"
          fill="none"
          stroke="#fffdf7"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="135.5" y1="208" x2="146" y2="208" stroke="#7be3ff" strokeWidth="2.6" strokeLinecap="round" />
        <path
          d="M150.5 217 L155.5 187 L161.5 204 L167.5 187 L171.5 221"
          fill="none"
          stroke="url(#sk-gold)"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Sculpted cat ears with velvety inner-ear gradient */}
      <path d="M106 108 C98 75, 101 55, 110 53 C119 51, 132 66, 142 82 Z" fill="url(#sk-head)" stroke="rgba(255, 245, 210, 0.52)" strokeWidth="1.25" />
      <path d="M194 108 C202 75, 199 55, 190 53 C181 51, 168 66, 158 82 Z" fill="url(#sk-head)" stroke="rgba(255, 245, 210, 0.52)" strokeWidth="1.25" />
      <path d="M111 97 C107 75, 109 64, 114 63 C119 62, 127 72, 134 82 Z" fill="url(#sk-ear-inner)" opacity=".92" />
      <path d="M189 97 C193 75, 191 64, 186 63 C181 62, 173 72, 166 82 Z" fill="url(#sk-ear-inner)" opacity=".92" />

      {/* Warm cream sculpted cat head + soft studio top-light sheen */}
      <path
        d="M150 75 C183 75, 202 93, 198 120 C193 143, 173 155, 150 155 C127 155, 107 143, 102 120 C98 93, 117 75, 150 75 Z"
        fill="url(#sk-head)"
        stroke="rgba(255, 245, 210, 0.58)"
        strokeWidth="1.4"
      />
      <ellipse cx="144" cy="96" rx="34" ry="18" fill="url(#sk-head-sheen)" />

      {/* Subtle forehead editorial stripe hints */}
      <path d="M150 82 V90 M142 84 L144 90 M158 84 L156 90" stroke="rgba(173, 116, 57, 0.28)" strokeWidth="2" strokeLinecap="round" />

      {/* Soft ivory muzzle cushion */}
      <ellipse cx="150" cy="131" rx="23" ry="13.5" fill="#fffcf3" fillOpacity=".86" />

      {/* Delicate warm cheek glow */}
      <ellipse cx="116" cy="126" rx="7.5" ry="4.2" fill="#e89485" fillOpacity=".24" />
      <ellipse cx="184" cy="126" rx="7.5" ry="4.2" fill="#e89485" fillOpacity=".24" />

      {/* Confident, refined brow lines */}
      <path d="M123 103 Q131 99 138 103" fill="none" stroke="rgba(22, 37, 71, 0.28)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M162 103 Q169 99 177 103" fill="none" stroke="rgba(22, 37, 71, 0.28)" strokeWidth="1.5" strokeLinecap="round" />

      {/* Serene jewel-like eyes with natural blink, amber crescent & pearl/cyan catchlights */}
      <g className="sk-eyes">
        <circle cx="131" cy="113" r="7.2" fill="url(#sk-eye)" />
        <circle cx="169" cy="113" r="7.2" fill="url(#sk-eye)" />
        <path d="M126 116.5 A6 6 0 0 0 136 116.5" fill="none" stroke="#e3c567" strokeOpacity=".42" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M164 116.5 A6 6 0 0 0 174 116.5" fill="none" stroke="#e3c567" strokeOpacity=".42" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="128.6" cy="109.8" r="2.5" fill="#ffffff" />
        <circle cx="166.6" cy="109.8" r="2.5" fill="#ffffff" />
        <circle cx="133.4" cy="115.6" r="1.35" fill="#7be3ff" />
        <circle cx="171.4" cy="115.6" r="1.35" fill="#7be3ff" />
      </g>

      {/* Delicate obsidian-navy nose & calm smile */}
      <path d="M146 123 Q150 120 154 123 L150 128 Z" fill="#17274a" />
      <path d="M142 131.5 Q146 135.5 150 130 Q154 135.5 158 131.5" fill="none" stroke="#17274a" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />

      {/* Crisp minimalist whiskers */}
      <path d="M111 122 L92 118.5 M111 129 L92 131.5" stroke="rgba(22, 37, 71, 0.34)" strokeWidth="1.45" strokeLinecap="round" />
      <path d="M189 122 L208 118.5 M189 129 L208 131.5" stroke="rgba(22, 37, 71, 0.34)" strokeWidth="1.45" strokeLinecap="round" />
    </svg>
  );
}
