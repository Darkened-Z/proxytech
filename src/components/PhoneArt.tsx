"use client";

import { useId } from "react";
import type { PhoneArtKind } from "@/lib/lineup";

/**
 * Draws a phone in the chosen colour - the back with its camera, and the front with a glowing
 * wallpaper standing in front of it - so every colour option looks right without photos.
 * `view="back"` draws just the back (for small thumbnails).
 */

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
const isLight = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170;
};

type Ctx = { id: string; hex: string; edge: string; bump: string; light: boolean };

function Lens({ cx, cy, r, c }: { cx: number; cy: number; r: number; c: Ctx }) {
  return (
    <g>
      <circle cx={cx} cy={cy + 1.5} r={r + 1} fill="#000" opacity={0.25} />
      <circle cx={cx} cy={cy} r={r} fill={`url(#ring${c.id})`} stroke={c.edge} strokeWidth={0.8} />
      <circle cx={cx} cy={cy} r={r * 0.78} fill="#0a0b0e" />
      <circle cx={cx} cy={cy} r={r * 0.62} fill={`url(#glass${c.id})`} />
      <circle cx={cx} cy={cy} r={r * 0.3} fill="#05060a" />
      <circle cx={cx} cy={cy} r={r * 0.62} fill="none" stroke="#ffffff" strokeOpacity={0.08} strokeWidth={1} />
      <ellipse cx={cx - r * 0.25} cy={cy - r * 0.3} rx={r * 0.17} ry={r * 0.11} fill="#fff" opacity={0.7} transform={`rotate(-35 ${cx - r * 0.25} ${cy - r * 0.3})`} />
      <circle cx={cx + r * 0.28} cy={cy + r * 0.26} r={r * 0.06} fill="#9fb7ff" opacity={0.6} />
    </g>
  );
}
const Flash = ({ cx, cy, r = 5 }: { cx: number; cy: number; r?: number }) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="#fbf6e6" stroke="#00000030" strokeWidth={0.8} />
    <circle cx={cx} cy={cy} r={r * 0.55} fill="#f1dfae" />
  </g>
);
const Mic = ({ cx, cy }: { cx: number; cy: number }) => <circle cx={cx} cy={cy} r={2.2} fill="#141518" />;

function AppleLogo({ cx, cy, size, c }: { cx: number; cy: number; size: number; c: Ctx }) {
  const s = size / 110;
  return (
    <g transform={`translate(${cx - 50 * s} ${cy - 58 * s}) scale(${s})`} opacity={0.9}>
      <mask id={`bite${c.id}`}>
        <rect x={-10} y={-10} width={130} height={140} fill="#fff" />
        <circle cx={98} cy={56} r={17} fill="#000" />
      </mask>
      <path
        mask={`url(#bite${c.id})`}
        d="M50 32 C38 24 14 26 10 52 C6 80 26 112 40 112 C46 112 48 108 50 108 C52 108 54 112 60 112 C74 112 94 80 90 52 C86 26 62 24 50 32 Z"
        fill={`url(#logo${c.id})`}
      />
      <path d="M52 26 C50 14 58 4 70 2 C72 14 64 24 52 26 Z" fill={`url(#logo${c.id})`} />
    </g>
  );
}

/** Body of a phone: metal frame, coloured glass back, rim light and a soft sheen. */
function Body({ x, y, w, h, rx, c, sheen = true }: { x: number; y: number; w: number; h: number; rx: number; c: Ctx; sheen?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={`url(#frame${c.id})`} />
      <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx={rx - 3} fill={`url(#back${c.id})`} />
      <rect x={x + 3.5} y={y + 3.5} width={w - 7} height={h - 7} rx={rx - 3.5} fill="none" stroke={shade(c.hex, 0.45)} strokeOpacity={0.55} strokeWidth={1} />
      {sheen && <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx={rx - 3} fill={`url(#sheen${c.id})`} />}
    </g>
  );
}

/** Side buttons sticking out of the frame. */
function Buttons({ x, y, side, sizes, c }: { x: number; y: number; side: "l" | "r"; sizes: number[]; c: Ctx }) {
  const tops = sizes.map((_, i) => y + sizes.slice(0, i).reduce((a, h) => a + h + 8, 0));
  return (
    <g>
      {sizes.map((h, i) => (
        <rect key={i} x={side === "l" ? x - 2.5 : x - 0.5} y={tops[i]} width={3} height={h} rx={1.5} fill={shade(c.hex, c.light ? -0.25 : -0.1)} />
      ))}
    </g>
  );
}

/** Back of a regular phone in a 200x400 box. */
function Back({ kind, c }: { kind: PhoneArtKind; c: Ctx }) {
  const isApple = kind.startsWith("iphone");
  const rx = kind === "galaxy-ultra" ? 18 : 36;
  return (
    <g>
      <Buttons x={10} y={110} side="l" sizes={[18, 34, 34]} c={c} />
      <Buttons x={190} y={140} side="r" sizes={[52]} c={c} />
      <Body x={10} y={10} w={180} h={380} rx={rx} c={c} />

      {kind === "iphone-dual" && (
        <>
          <rect x={24} y={24} width={60} height={112} rx={30} fill={`url(#bump${c.id})`} stroke={c.edge} strokeWidth={1} />
          <Lens cx={54} cy={55} r={20} c={c} />
          <Lens cx={54} cy={106} r={20} c={c} />
          <Flash cx={100} cy={40} />
        </>
      )}
      {kind === "iphone-pro" && (
        <>
          <rect x={20} y={20} width={106} height={106} rx={30} fill={`url(#bump${c.id})`} stroke={c.edge} strokeWidth={1} />
          <Lens cx={50} cy={50} r={21} c={c} />
          <Lens cx={50} cy={97} r={21} c={c} />
          <Lens cx={96} cy={73} r={21} c={c} />
          <Flash cx={98} cy={38} />
          <Mic cx={98} cy={108} />
        </>
      )}
      {kind === "iphone-plateau" && (
        <>
          <rect x={13} y={22} width={174} height={106} rx={30} fill={`url(#bump${c.id})`} stroke={c.edge} strokeWidth={1} />
          <Lens cx={46} cy={51} r={20} c={c} />
          <Lens cx={46} cy={99} r={20} c={c} />
          <Lens cx={90} cy={75} r={20} c={c} />
          <Flash cx={156} cy={54} r={6} />
          <circle cx={156} cy={96} r={7} fill="#141518" />
        </>
      )}
      {kind === "iphone-air" && (
        <>
          <rect x={16} y={26} width={168} height={58} rx={29} fill={`url(#bump${c.id})`} stroke={c.edge} strokeWidth={1} />
          <Lens cx={46} cy={55} r={19} c={c} />
          <Flash cx={152} cy={55} />
          <Mic cx={128} cy={55} />
        </>
      )}
      {(kind === "galaxy" || kind === "galaxy-ultra") && (
        <>
          <Lens cx={46} cy={52} r={18} c={c} />
          <Lens cx={46} cy={98} r={18} c={c} />
          <Lens cx={46} cy={144} r={18} c={c} />
          {kind === "galaxy-ultra" ? (
            <>
              <Lens cx={88} cy={68} r={12} c={c} />
              <Lens cx={88} cy={110} r={12} c={c} />
              <Flash cx={88} cy={36} />
            </>
          ) : (
            <Flash cx={82} cy={52} />
          )}
        </>
      )}
      {isApple ? <AppleLogo cx={100} cy={235} size={42} c={c} /> : <SamsungMark x={100} y={355} c={c} />}
    </g>
  );
}

function SamsungMark({ x, y, c }: { x: number; y: number; c: Ctx }) {
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={10} letterSpacing={2.4} fontFamily="Arial, sans-serif" fontWeight={700} fill={shade(c.hex, c.light ? -0.3 : 0.25)} opacity={0.75}>
      SAMSUNG
    </text>
  );
}

/** Glowing ribbon wallpaper in the phone's colour, inside a screen box. */
function Wallpaper({ x, y, w, h, rx, c }: { x: number; y: number; w: number; h: number; rx: number; c: Ctx }) {
  const bands = Math.max(3, Math.round(h / 95));
  const step = h / bands;
  return (
    <g clipPath={`url(#clip${c.id}-${x}-${y})`}>
      <defs>
        <clipPath id={`clip${c.id}-${x}-${y}`}>
          <rect x={x} y={y} width={w} height={h} rx={rx} />
        </clipPath>
      </defs>
      <rect x={x} y={y} width={w} height={h} fill={`url(#wall${c.id})`} />
      {Array.from({ length: bands }, (_, i) => {
        const y0 = y + step * (i + 0.15);
        const d = `M${x - 10} ${y0 + step * 0.55} C${x + w * 0.3} ${y0 + step * 0.65}, ${x + w * 0.35} ${y0 - step * 0.05}, ${x + w * 0.62} ${y0 + step * 0.1} S${x + w * 0.72} ${y0 + step * 0.9}, ${x + w + 10} ${y0 + step * 0.7}`;
        return (
          <g key={i}>
            <path d={`${d} L${x + w + 10} ${y0 + step * 1.3} L${x - 10} ${y0 + step * 1.3} Z`} fill={`url(#ribbon${c.id})`} opacity={0.9} />
            <path d={d} fill="none" stroke={shade(c.hex, 0.7)} strokeWidth={6} opacity={0.35} filter={`url(#glow${c.id})`} />
            <path d={d} fill="none" stroke={shade(c.hex, 0.85)} strokeWidth={1.4} opacity={0.9} />
          </g>
        );
      })}
      <rect x={x} y={y} width={w} height={h} fill={`url(#glare${c.id})`} />
    </g>
  );
}

/** Front of a phone: frame, black bezel, wallpaper and the island / punch-hole camera. */
function Front({ w, h, rx, apple, c, crease }: { w: number; h: number; rx: number; apple: boolean; c: Ctx; crease?: "v" | "h" }) {
  return (
    <g>
      <Buttons x={0} y={h * 0.27} side="l" sizes={apple ? [18, 34, 34] : [40]} c={c} />
      <Buttons x={w} y={h * 0.33} side="r" sizes={apple ? [52] : [26, 40]} c={c} />
      <rect x={0} y={0} width={w} height={h} rx={rx} fill={`url(#frame${c.id})`} />
      <rect x={3} y={3} width={w - 6} height={h - 6} rx={rx - 3} fill="#050506" />
      <Wallpaper x={9} y={9} w={w - 18} h={h - 18} rx={rx - 8} c={c} />
      {crease === "v" && <rect x={w / 2 - 3} y={9} width={6} height={h - 18} fill="url(#creaseV)" opacity={0.5} />}
      {crease === "h" && <rect x={9} y={h / 2 - 3} width={w - 18} height={6} fill="url(#creaseH)" opacity={0.5} />}
      {apple ? (
        <g>
          <rect x={w / 2 - 28} y={18} width={56} height={17} rx={8.5} fill="#000" />
          <circle cx={w / 2 + 18} cy={26.5} r={3.6} fill="#10131c" />
          <circle cx={w / 2 + 17.2} cy={25.7} r={1.1} fill="#5d6f9e" />
        </g>
      ) : (
        <g>
          <circle cx={crease === "v" ? w * 0.75 : w / 2} cy={22} r={5.5} fill="#000" />
          <circle cx={(crease === "v" ? w * 0.75 : w / 2) - 1.4} cy={20.6} r={1.3} fill="#4f5d86" />
        </g>
      )}
      <text x={apple ? 30 : 26} y={30} fontSize={10} fontWeight={600} fontFamily="-apple-system, Segoe UI, Arial, sans-serif" fill="#fff" opacity={0.92}>
        9:41
      </text>
    </g>
  );
}

export function PhoneArt({
  kind,
  hex,
  height = 320,
  title,
  style,
  view = "pair",
}: {
  kind: PhoneArtKind;
  hex: string;
  height?: number;
  title?: string;
  style?: React.CSSProperties;
  view?: "pair" | "back";
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const light = isLight(hex);
  const c: Ctx = {
    id,
    hex,
    light,
    edge: shade(hex, light ? -0.25 : -0.4),
    bump: shade(hex, light ? -0.05 : 0.08),
  };
  const apple = kind.startsWith("iphone");
  const fold = kind === "iphone-fold" || kind === "galaxy-fold";
  const flip = kind === "galaxy-flip";

  let vb: [number, number];
  let content: React.ReactNode;

  if (fold) {
    // Behind: the closed fold from the back. In front: opened, showing the big inner screen.
    const back = (
      <g>
        <Buttons x={10} y={120} side="l" sizes={[40]} c={c} />
        <Body x={10} y={10} w={170} h={380} rx={kind === "galaxy-fold" ? 20 : 32} c={c} />
        {kind === "iphone-fold" ? (
          <>
            <rect x={18} y={24} width={154} height={56} rx={28} fill={`url(#bump${c.id})`} stroke={c.edge} strokeWidth={1} />
            <Lens cx={46} cy={52} r={18} c={c} />
            <Lens cx={88} cy={52} r={18} c={c} />
            <Flash cx={142} cy={52} />
            <AppleLogo cx={95} cy={235} size={40} c={c} />
          </>
        ) : (
          <>
            <Lens cx={44} cy={50} r={16} c={c} />
            <Lens cx={44} cy={92} r={16} c={c} />
            <Lens cx={44} cy={134} r={16} c={c} />
            <Flash cx={78} cy={50} />
            <SamsungMark x={95} y={355} c={c} />
          </>
        )}
      </g>
    );
    if (view === "back") {
      vb = [190, 400];
      content = back;
    } else {
      vb = [420, 420];
      content = (
        <>
          {back}
          <g transform="translate(96 40) scale(0.94)">
            <Front w={330} h={390} rx={kind === "galaxy-fold" ? 22 : 30} apple={false} c={c} crease="v" />
          </g>
        </>
      );
    }
  } else if (flip) {
    const back = (
      <g>
        <Body x={10} y={10} w={180} h={220} rx={32} c={c} />
        <rect x={18} y={18} width={164} height={100} rx={24} fill="#0b0c0f" />
        <rect x={18} y={18} width={164} height={100} rx={24} fill={`url(#glare${c.id})`} />
        <Lens cx={44} cy={44} r={15} c={{ ...c, edge: "#000" }} />
        <Lens cx={84} cy={44} r={15} c={{ ...c, edge: "#000" }} />
        <text x={160} y={44} textAnchor="end" fontSize={13} fontWeight={600} fontFamily="Arial, sans-serif" fill="#fff" opacity={0.9}>9:41</text>
        <rect x={10} y={122} width={180} height={7} fill={c.edge} opacity={0.55} />
        <SamsungMark x={100} y={205} c={c} />
      </g>
    );
    if (view === "back") {
      vb = [200, 240];
      content = back;
    } else {
      vb = [360, 420];
      content = (
        <>
          <g transform="translate(0 178)">{back}</g>
          <g transform="translate(170 10) scale(0.95)">
            <Front w={190} h={410} rx={30} apple={false} c={c} crease="h" />
          </g>
        </>
      );
    }
  } else if (view === "back") {
    vb = [200, 400];
    content = <Back kind={kind} c={c} />;
  } else {
    vb = [350, 420];
    content = (
      <>
        <g transform="translate(0 0) scale(0.96)">
          <Back kind={kind} c={c} />
        </g>
        <g transform="translate(150 28) scale(0.95)">
          <Front w={200} h={400} rx={kind === "galaxy-ultra" ? 20 : 38} apple={apple} c={c} />
        </g>
      </>
    );
  }

  const [vw, vh] = vb;
  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      height={height}
      width={(height * vw) / vh}
      role="img"
      aria-label={title}
      style={{ filter: "drop-shadow(0 20px 26px rgba(0,0,0,0.22))", maxWidth: "100%", overflow: "visible", ...style }}
    >
      <defs>
        <linearGradient id={`back${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(hex, 0.18)} />
          <stop offset="0.5" stopColor={hex} />
          <stop offset="1" stopColor={shade(hex, -0.2)} />
        </linearGradient>
        <linearGradient id={`frame${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={shade(hex, light ? -0.3 : -0.25)} />
          <stop offset="0.08" stopColor={shade(hex, 0.45)} />
          <stop offset="0.2" stopColor={shade(hex, -0.05)} />
          <stop offset="0.8" stopColor={shade(hex, -0.1)} />
          <stop offset="0.93" stopColor={shade(hex, 0.35)} />
          <stop offset="1" stopColor={shade(hex, light ? -0.35 : -0.3)} />
        </linearGradient>
        <linearGradient id={`sheen${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.38} />
          <stop offset="0.28" stopColor="#fff" stopOpacity={0.06} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.78" stopColor="#fff" stopOpacity={0.1} />
          <stop offset="1" stopColor="#000" stopOpacity={0.12} />
        </linearGradient>
        <linearGradient id={`bump${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(c.bump, 0.25)} />
          <stop offset="1" stopColor={shade(c.bump, -0.12)} />
        </linearGradient>
        <linearGradient id={`ring${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(hex, 0.55)} />
          <stop offset="0.5" stopColor={shade(hex, light ? -0.2 : 0.05)} />
          <stop offset="1" stopColor={shade(hex, -0.45)} />
        </linearGradient>
        <radialGradient id={`glass${id}`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#3a4f86" />
          <stop offset="0.45" stopColor="#1a2240" />
          <stop offset="1" stopColor="#07080c" />
        </radialGradient>
        <linearGradient id={`logo${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(hex, light ? -0.12 : 0.28)} />
          <stop offset="1" stopColor={shade(hex, light ? -0.28 : 0.08)} />
        </linearGradient>
        <linearGradient id={`wall${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(hex, -0.55)} />
          <stop offset="1" stopColor={shade(hex, -0.82)} />
        </linearGradient>
        <linearGradient id={`ribbon${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(hex, 0.15)} stopOpacity={0.9} />
          <stop offset="0.45" stopColor={shade(hex, -0.45)} stopOpacity={0.5} />
          <stop offset="1" stopColor={shade(hex, -0.8)} stopOpacity={0} />
        </linearGradient>
        <linearGradient id={`glare${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.16} />
          <stop offset="0.35" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="creaseV" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity={0} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0.25} />
          <stop offset="1" stopColor="#000" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="creaseH" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity={0} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0.25} />
          <stop offset="1" stopColor="#000" stopOpacity={0} />
        </linearGradient>
        <filter id={`glow${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={3} />
        </filter>
      </defs>
      {content}
    </svg>
  );
}
