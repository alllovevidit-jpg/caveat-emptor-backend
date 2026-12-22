/**
 * Original Winged Market Sentinel illustration for Caveat Emptor.
 * Replaces the generic astronaut with an obsidian & champagne-gold stealth-wing pilot
 * carrying a bespoke interlocking AM crest on the chest.
 * Limbs live in groups (.sk-armL/.sk-armR/.sk-legL/.sk-legR) so GSAP can morph
 * the pose from "floating" to "diving", with nested .sk-sway-* groups for idle motion.
 */
export function Skydiver({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 300 430"
      role="img"
      aria-label="Caveat Emptor Winged Sentinel with AM crest"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="sk-obsidian" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#263854" />
          <stop offset=".48" stopColor="#121c2d" />
          <stop offset="1" stopColor="#070c16" />
        </linearGradient>
        <linearGradient id="sk-wing" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2c4469" />
          <stop offset=".55" stopColor="#142238" />
          <stop offset="1" stopColor="#08101c" />
        </linearGradient>
        <linearGradient id="sk-helm" x1=".2" y1="0" x2=".9" y2="1">
          <stop offset="0" stopColor="#eef4fa" />
          <stop offset=".45" stopColor="#94a8c4" />
          <stop offset="1" stopColor="#324663" />
        </linearGradient>
        <linearGradient id="sk-visor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#040812" />
          <stop offset=".55" stopColor="#0d2642" />
          <stop offset="1" stopColor="#164b6e" />
        </linearGradient>
        <linearGradient id="sk-glare" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7be3ff" stopOpacity=".9" />
          <stop offset="1" stopColor="#e3c567" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sk-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7e7a6" />
          <stop offset=".5" stopColor="#e3c567" />
          <stop offset="1" stopColor="#a98332" />
        </linearGradient>
        <linearGradient id="sk-cyan" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2dd4ff" />
          <stop offset="1" stopColor="#f4f5f7" />
        </linearGradient>
      </defs>

      {/* Tapered aerodynamic flight greaves / thruster fins (pivot at hips) */}
      <g className="sk-legL">
        <g className="sk-sway-legL">
          <path d="M130 242 L116 312 L106 380 L122 384 L136 314 L142 246 Z" fill="url(#sk-obsidian)" stroke="#2dd4ff" strokeOpacity=".28" strokeWidth="1.2" />
          <path d="M122 254 L112 332" stroke="url(#sk-gold)" strokeWidth="2.4" strokeLinecap="round" strokeOpacity=".78" />
          <path d="M104 378 L124 382 L116 402 Z" fill="#08111e" stroke="#2dd4ff" strokeWidth="1.4" />
          <circle cx="115" cy="391" r="3" fill="#2dd4ff" />
        </g>
      </g>
      <g className="sk-legR">
        <g className="sk-sway-legR">
          <path d="M170 242 L184 312 L194 380 L178 384 L164 314 L158 246 Z" fill="url(#sk-obsidian)" stroke="#2dd4ff" strokeOpacity=".28" strokeWidth="1.2" />
          <path d="M178 254 L188 332" stroke="url(#sk-gold)" strokeWidth="2.4" strokeLinecap="round" strokeOpacity=".78" />
          <path d="M196 378 L176 382 L184 402 Z" fill="#08111e" stroke="#2dd4ff" strokeWidth="1.4" />
          <circle cx="185" cy="391" r="3" fill="#2dd4ff" />
        </g>
      </g>

      {/* Articulated swept-back stealth wings (pivot at shoulders) */}
      <g className="sk-armL">
        <g className="sk-sway-armL">
          <path d="M114 134 L22 178 L12 212 L52 204 L98 184 L116 158 Z" fill="url(#sk-wing)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M108 136 L24 178 L16 206" fill="none" stroke="url(#sk-gold)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M96 164 L40 194" fill="none" stroke="#2dd4ff" strokeOpacity=".65" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="20" cy="198" r="3.4" fill="#2dd4ff" />
        </g>
      </g>
      <g className="sk-armR">
        <g className="sk-sway-armR">
          <path d="M186 134 L278 178 L288 212 L248 204 L202 184 L184 158 Z" fill="url(#sk-wing)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M192 136 L276 178 L284 206" fill="none" stroke="url(#sk-gold)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M204 164 L260 194" fill="none" stroke="#2dd4ff" strokeOpacity=".65" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="280" cy="198" r="3.4" fill="#2dd4ff" />
        </g>
      </g>

      {/* Sculpted armored torso */}
      <path
        d="M114 116 L186 116 L204 134 L190 238 L172 252 L128 252 L110 238 L96 134 Z"
        fill="url(#sk-obsidian)"
        stroke="rgba(255,255,255,0.2)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Shoulder pauldrons & chest harness */}
      <path d="M102 134 L126 122 L128 242 M198 134 L174 122 L172 242" fill="none" stroke="url(#sk-gold)" strokeOpacity=".48" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M118 228 H182 L176 240 H124 Z" fill="#060b14" stroke="rgba(227,197,103,0.4)" strokeWidth="1" />
      <rect x="142" y="231" width="16" height="6" rx="3" fill="#2dd4ff" />

      {/* Museum-grade octagonal AM monogram crest */}
      <g>
        <polygon
          points="135,152 165,152 178,165 178,195 165,208 135,208 122,195 122,165"
          fill="#060b14"
          stroke="url(#sk-gold)"
          strokeWidth="1.8"
        />
        <polygon
          points="137,156 163,156 174,167 174,193 163,204 137,204 126,193 126,167"
          fill="none"
          stroke="#2dd4ff"
          strokeOpacity=".25"
          strokeWidth="1"
        />
        {/* Interlocking geometric A + M */}
        <path d="M132 194 L142.5 167 L150 186" fill="none" stroke="url(#sk-cyan)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M136.5 186.5 H147" fill="none" stroke="#2dd4ff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M148 194 L152.5 169 L158.5 182.5 L164.5 169 L167.5 194" fill="none" stroke="url(#sk-gold)" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="142.5" cy="167" r="2.5" fill="#3ddc97" />
      </g>

      {/* Angular stealth-falcon sentinel helm */}
      <path d="M137 104 L163 104 L167 118 L133 118 Z" fill="#0d1728" />
      <path
        d="M150 32 L182 52 L192 78 L178 106 L150 112 L122 106 L108 78 L118 52 Z"
        fill="url(#sk-helm)"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Gold brow crest & ear stabilizers */}
      <path d="M150 34 L150 56 M121 56 L150 48 L179 56" fill="none" stroke="url(#sk-gold)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M108 70 L100 84 L111 90 Z M192 70 L200 84 L189 90 Z" fill="#18273e" stroke="url(#sk-gold)" strokeWidth="1.1" />
      {/* Optical visor */}
      <path d="M117 71 L150 61 L183 71 L176 92 L150 99 L124 92 Z" fill="url(#sk-visor)" stroke="#2dd4ff" strokeOpacity=".55" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M123 73 L148 65 L132 90 Z" fill="url(#sk-glare)" />
      {/* Subtle cyan optical slit */}
      <path d="M132 80 L150 76 L168 80" fill="none" stroke="#2dd4ff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
