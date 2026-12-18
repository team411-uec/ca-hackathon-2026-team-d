/**
 * Static parts of the lottery machine.
 *
 * NOTE: The Figma SVG assets could not be downloaded in the authoring sandbox
 * (www.figma.com was not reachable), so these shapes are an APPROXIMATION
 * traced from the screenshot. Replace them with the exported SVGs
 * (Figma nodes 54:142 drum, 47:47 stand, 47:52 tray) when available.
 * Coordinates are in the 390x844 stage space.
 */

export const DRUM_SIZE = 307.593;
export const DRUM_LEFT = 13.64; // 13 + 0.64
export const DRUM_TOP = 203.64; // 210 - 6.36

/** Triangle stand, drawn behind the drum. */
export function Stand() {
  return (
    <svg
      aria-hidden
      style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
      width={390}
      height={520}
      viewBox="0 0 390 520"
    >
      <g transform="translate(-15 0)">
        <polygon points="166.5,322 127,472 157,472 180,322" fill="#d9d9d9" />
        <polygon points="180,322 206,472 236,472 193,322" fill="#d9d9d9" />
      </g>
    </svg>
  );
}

/** Hexagonal drum with handle. The caller rotates this element. */
export function Drum() {
  return (
    <svg aria-hidden width={DRUM_SIZE} height={DRUM_SIZE} viewBox={`0 0 ${DRUM_SIZE} ${DRUM_SIZE}`}>
      <polygon
        points="41.4,153.8 96.4,56.4 209.4,56.4 266.4,153.8 209.4,251.4 96.4,251.4"
        fill="var(--acsent)"
      />
      <line x1="146" y1="150" x2="226" y2="212" stroke="#d9d9d9" strokeWidth="18" />
      <circle cx="215.4" cy="206.4" r="7" fill="#d9a441" />
    </svg>
  );
}

/** Base bar and tray, drawn in front of the drum. */
export function BaseAndTray() {
  return (
    <>
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 55,
          top: 472,
          width: 321,
          height: 12,
          background: "var(--acsent)",
        }}
      />
      <svg
        aria-hidden
        style={{ position: "absolute", left: 244, top: 464, pointerEvents: "none" }}
        width={85}
        height={8}
        viewBox="0 0 85 8"
      >
        <polygon points="0,0 85,0 65,8 20,8" fill="#d9d9d9" />
      </svg>
    </>
  );
}
