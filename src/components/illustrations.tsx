import { t } from "@/i18n";
/**
 * Line drawings from the canvas. Generic per equipment type, never a brand's product.
 * Stroke and fills use tokens through currentColor / CSS variables.
 */

const ink = "var(--ink)";
const raised = "var(--paper-raised)";
const accent = "var(--accent)";

export function MachineDrawing({ label = t.equipment.machineDrawing }: { label?: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      width="130"
      height="150"
      viewBox="0 0 130 150"
      fill="none"
      stroke={ink}
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <rect x="10" y="8" width="104" height="96" rx="8" fill={raised} />
      <path d="M10 24h104" />
      <circle cx="56" cy="56" r="11" />
      <rect x="34" y="70" width="44" height="10" rx="3" fill={ink} />
      <path d="M78 75h40" />
      <path d="M104 36v54l-6 8" />
      <rect x="44" y="104" width="26" height="22" rx="3" fill={accent} />
      <path d="M70 110a6 6 0 0 1 0 10" />
      <path d="M4 126h122v8H4z" fill={ink} />
      <path d="M10 134v14M120 134v14" />
    </svg>
  );
}

export function GrinderDrawing({ label = t.equipment.grinderDrawing }: { label?: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      width="80"
      height="190"
      viewBox="0 0 80 190"
      fill="none"
      stroke={ink}
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M28 6h24v8l-3 4 3 4-3 4 3 4H28l3-4-3-4 3-4-3-4z" fill={raised} />
      <path d="M18 34h44l6 92H12z" fill={raised} />
      <circle cx="40" cy="74" r="15" />
      <path d="M40 59v7" />
      <path d="M30 126v12h20v-12" />
      <rect x="24" y="148" width="32" height="24" rx="4" fill={accent} />
      <path d="M6 176h68v8H6z" fill={ink} />
    </svg>
  );
}

export function BagInViewfinder() {
  return (
    <svg aria-hidden="true" width="210" height="300" viewBox="0 0 210 300" fill="none">
      <g stroke="var(--paper-raised)" strokeWidth="2">
        <path
          d="M30 30h150l14 30v220a10 10 0 0 1-10 10H26a10 10 0 0 1-10-10V60z"
          strokeOpacity="0.35"
        />
        <path d="M16 60h178" strokeOpacity="0.35" />
        <path d="M30 30l-8-14h166l-8 14" strokeOpacity="0.25" />
        <circle cx="105" cy="120" r="26" strokeOpacity="0.3" />
      </g>
      <path
        d="M60 220h4M68 220h2M74 220h6M84 220h2M90 220h4M98 220h6M108 220h2M114 220h4M122 220h2M128 220h6M138 220h2M144 220h4"
        stroke="var(--paper-raised)"
        strokeOpacity="0.8"
        strokeWidth="30"
      />
      <path
        d="M44 196v-10h10M166 196v-10h-10M44 244v10h10M166 244v10h-10"
        stroke={accent}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M40 220h130" stroke={accent} strokeWidth="2.5" />
    </svg>
  );
}

export function ApplianceInViewfinder() {
  return (
    <svg
      aria-hidden="true"
      width="350"
      height="400"
      viewBox="0 0 350 400"
      fill="none"
      stroke="var(--paper-raised)"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M0 330H350" strokeOpacity="0.25" />
      <g strokeOpacity="0.55">
        <path d="M150 70h50l-6 30h-38z" />
        <path d="M120 100h110l14 210H106z" />
        <circle cx="175" cy="170" r="30" />
        <path d="M175 140v12" />
        <path d="M155 310v12h40v-12" />
      </g>
      <path
        d="M92 56h28M92 56v28M258 56h-28M258 56v28M92 344h28M92 344v-28M258 344h-28M258 344v-28"
        stroke={accent}
        strokeWidth="3.5"
      />
    </svg>
  );
}
