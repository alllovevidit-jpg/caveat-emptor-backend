/**
 * Minimal architectural Kinetic Market Prism & Astrolabe for Caveat Emptor.
 * Replaces the humanoid figure with a calm, precision-machined obsidian & champagne-gold
 * instrument whose structural beams form an interlocking "AM" monogram.
 * Keeps .sk-armL/.sk-armR/.sk-legL/.sk-legR and .sk-sway-* groups so GSAP's
 * idle breathing and dive-flare choreography remain intact.
 */
export function Skydiver({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 300 430"
      role="img"
      aria-label="Minimal architectural AM market prism"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="sk-aura" cx="50%" cy="46%" r="48%">
          <stop offset="0" stopColor="#2dd4ff" stopOpacity=".2" />
          <stop offset=".55" stopColor="#e3c567" stopOpacity=".08" />
          <stop offset="1" stopColor="#06090f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sk-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#192942" stopOpacity=".92" />
          <stop offset=".5" stopColor="#0c1524" stopOpacity=".96" />
          <stop offset="1" stopColor="#060a12" stopOpacity=".98" />
        </linearGradient>
        <linearGradient id="sk-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7e7a6" />
          <stop offset=".55" stopColor="#e3c567" />
          <stop offset="1" stopColor="#b08936" />
        </linearGradient>
        <linearGradient id="sk-plat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".6" stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id="sk-cyan" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2dd4ff" />
          <stop offset="1" stopColor="#a5f3fc" />
        </linearGradient>
      </defs>

      {/* Soft ambient halo settling into the dark sky */}
      <circle cx="150" cy="200" r="138" fill="url(#sk-aura)" />

      {/* Lower precision plumb-line needles (pivot at lower core) */}
      <g className="sk-legL">
        <g className="sk-sway-legL">
          <line x1="134" y1="274" x2="120" y2="368" stroke="url(#sk-plat)" strokeOpacity=".45" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="120" cy="368" r="2.6" fill="#2dd4ff" fillOpacity=".85" />
        </g>
      </g>
      <g className="sk-legR">
        <g className="sk-sway-legR">
          <line x1="166" y1="274" x2="180" y2="368" stroke="url(#sk-plat)" strokeOpacity=".45" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="180" cy="368" r="2.6" fill="#e3c567" fillOpacity=".85" />
        </g>
      </g>

      {/* Sweeping left & right caliper arcs (pivot at upper shoulders) */}
      <g className="sk-armL">
        <g className="sk-sway-armL">
          <path d="M110 132 A98 98 0 0 0 56 238" fill="none" stroke="url(#sk-gold)" strokeWidth="2.2" strokeLinecap="round" strokeOpacity=".75" />
          <path d="M102 150 A78 78 0 0 0 74 228" fill="none" stroke="#2dd4ff" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".45" />
          <circle cx="56" cy="238" r="3" fill="#e3c567" />
        </g>
      </g>
      <g className="sk-armR">
        <g className="sk-sway-armR">
          <path d="M190 132 A98 98 0 0 1 244 238" fill="none" stroke="url(#sk-gold)" strokeWidth="2.2" strokeLinecap="round" strokeOpacity=".75" />
          <path d="M198 150 A78 78 0 0 1 226 228" fill="none" stroke="#2dd4ff" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".45" />
          <circle cx="244" cy="238" r="3" fill="#2dd4ff" />
        </g>
      </g>

      {/* Fine compass meridian ring */}
      <circle cx="150" cy="200" r="88" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1" strokeDasharray="3 7" />
      <line x1="150" y1="86" x2="150" y2="112" stroke="url(#sk-gold)" strokeWidth="1.5" strokeLinecap="round" strokeOpacity=".7" />

      {/* Central Obsidian Glass Prism */}
      <polygon
        points="150,114 224,200 150,286 76,200"
        fill="url(#sk-glass)"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <polygon
        points="150,124 214,200 150,276 86,200"
        fill="none"
        stroke="url(#sk-gold)"
        strokeOpacity=".35"
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* Architectural interlocking "AM" formed as the prism's structural geometry */}
      {/* A: Ascending champagne-gold chevron whose crossbar is a cyan equilibrium horizon */}
      <path
        d="M108 232 L136 164 L154 208"
        fill="none"
        stroke="url(#sk-gold)"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="118" y1="210" x2="149" y2="210" stroke="url(#sk-cyan)" strokeWidth="2.8" strokeLinecap="round" />

      {/* M: Brushed-platinum twin market peaks sharing the central valley */}
      <path
        d="M148 232 L160 172 L173 206 L186 172 L196 232"
        fill="none"
        stroke="url(#sk-plat)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Minimal live apex beacon */}
      <circle cx="136" cy="164" r="3.2" fill="#3ddc97" />
    </svg>
  );
}
