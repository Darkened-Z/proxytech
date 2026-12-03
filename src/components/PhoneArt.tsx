"use client";

import { useId } from "react";
import type { PhoneArtKind } from "@/lib/lineup";

/** Draws the back of a phone in the chosen colour, so every colour option looks right without photos. */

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

function Lens({ cx, cy, r, ring }: { cx: number; cy: number; r: number; ring: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={ring} />
      <circle cx={cx} cy={cy} r={r * 0.8} fill="#111214" />
      <circle cx={cx} cy={cy} r={r * 0.45} fill="#23314d" opacity={0.85} />
      <circle cx={cx - r * 0.22} cy={cy - r * 0.25} r={r * 0.14} fill="#fff" opacity={0.55} />
    </g>
  );
}
const Flash = ({ cx, cy, r = 5 }: { cx: number; cy: number; r?: number }) => (
  <circle cx={cx} cy={cy} r={r} fill="#f4efe1" stroke="#00000022" />
);

export function PhoneArt({
  kind,
  hex,
  height = 320,
  title,
  style,
}: {
  kind: PhoneArtKind;
  hex: string;
  height?: number;
  title?: string;
  style?: React.CSSProperties;
}) {
  const id = useId().replace(/:/g, "");
  const light = isLight(hex);
  const edge = shade(hex, light ? -0.22 : -0.35);
  const bump = shade(hex, light ? -0.06 : 0.1);
  const ring = shade(hex, light ? -0.3 : 0.2);
  const wide = kind === "iphone-fold" || kind === "galaxy-fold";
  const flip = kind === "galaxy-flip";
  const vb = wide ? "0 0 330 400" : flip ? "0 0 200 240" : "0 0 200 400";
  const [vw, vh] = vb.split(" ").slice(2).map(Number);

  const body = (x: number, y: number, w: number, h: number, rx: number) => (
    <rect x={x} y={y} width={w} height={h} rx={rx} fill={`url(#g${id})`} stroke={edge} strokeWidth={3} />
  );

  return (
    <svg
      viewBox={vb}
      height={height}
      width={(height * vw) / vh}
      role="img"
      aria-label={title}
      style={{ filter: "drop-shadow(0 18px 22px rgba(0,0,0,0.16))", maxWidth: "100%", ...style }}
    >
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(hex, 0.2)} />
          <stop offset="0.55" stopColor={hex} />
          <stop offset="1" stopColor={shade(hex, -0.14)} />
        </linearGradient>
      </defs>

      {kind === "iphone-dual" && (
        <>
          {body(10, 10, 180, 380, 36)}
          <rect x={26} y={26} width={58} height={110} rx={29} fill={bump} stroke={edge} strokeWidth={1.5} />
          <Lens cx={55} cy={56} r={20} ring={ring} />
          <Lens cx={55} cy={106} r={20} ring={ring} />
          <Flash cx={100} cy={40} />
        </>
      )}

      {kind === "iphone-pro" && (
        <>
          {body(10, 10, 180, 380, 36)}
          <rect x={22} y={22} width={100} height={100} rx={28} fill={bump} stroke={edge} strokeWidth={1.5} />
          <Lens cx={50} cy={50} r={20} ring={ring} />
          <Lens cx={50} cy={96} r={20} ring={ring} />
          <Lens cx={94} cy={73} r={20} ring={ring} />
          <Flash cx={96} cy={38} />
        </>
      )}

      {kind === "iphone-plateau" && (
        <>
          {body(10, 10, 180, 380, 36)}
          <rect x={10} y={22} width={180} height={104} rx={30} fill={bump} stroke={edge} strokeWidth={1.5} />
          <Lens cx={46} cy={50} r={19} ring={ring} />
          <Lens cx={46} cy={98} r={19} ring={ring} />
          <Lens cx={88} cy={74} r={19} ring={ring} />
          <Flash cx={156} cy={52} r={6} />
          <circle cx={156} cy={96} r={7} fill="#1b1c1f" />
        </>
      )}

      {kind === "iphone-air" && (
        <>
          {body(10, 10, 180, 380, 36)}
          <rect x={20} y={26} width={160} height={56} rx={28} fill={bump} stroke={edge} strokeWidth={1.5} />
          <Lens cx={48} cy={54} r={19} ring={ring} />
          <Flash cx={150} cy={54} />
        </>
      )}

      {kind === "iphone-fold" && (
        <>
          {body(10, 10, 310, 380, 30)}
          <rect x={160} y={10} width={10} height={380} fill={edge} opacity={0.45} />
          <rect x={184} y={26} width={120} height={56} rx={28} fill={bump} stroke={edge} strokeWidth={1.5} />
          <Lens cx={212} cy={54} r={18} ring={ring} />
          <Lens cx={254} cy={54} r={18} ring={ring} />
          <Flash cx={290} cy={54} />
        </>
      )}

      {(kind === "galaxy" || kind === "galaxy-ultra") && (
        <>
          {body(10, 10, 180, 380, kind === "galaxy-ultra" ? 16 : 34)}
          <Lens cx={46} cy={52} r={18} ring={ring} />
          <Lens cx={46} cy={98} r={18} ring={ring} />
          <Lens cx={46} cy={144} r={18} ring={ring} />
          {kind === "galaxy-ultra" ? (
            <>
              <Lens cx={88} cy={66} r={12} ring={ring} />
              <Lens cx={88} cy={110} r={12} ring={ring} />
              <Flash cx={88} cy={36} />
            </>
          ) : (
            <Flash cx={80} cy={52} />
          )}
        </>
      )}

      {kind === "galaxy-fold" && (
        <>
          {body(10, 10, 310, 380, 22)}
          <rect x={161} y={10} width={8} height={380} fill={edge} opacity={0.5} />
          <Lens cx={286} cy={52} r={15} ring={ring} />
          <Lens cx={286} cy={92} r={15} ring={ring} />
          <Lens cx={286} cy={132} r={15} ring={ring} />
          <Flash cx={256} cy={52} />
        </>
      )}

      {kind === "galaxy-flip" && (
        <>
          {body(10, 10, 180, 220, 30)}
          <rect x={18} y={18} width={164} height={98} rx={22} fill="#0e0f12" />
          <Lens cx={44} cy={44} r={15} ring="#2a2b2f" />
          <Lens cx={82} cy={44} r={15} ring="#2a2b2f" />
          <rect x={10} y={120} width={180} height={6} fill={edge} opacity={0.5} />
        </>
      )}
    </svg>
  );
}
