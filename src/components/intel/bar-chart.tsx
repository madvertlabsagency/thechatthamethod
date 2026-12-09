/**
 * Single-series daily column chart (server-rendered SVG). One series, so no legend: the
 * title says what is plotted. Each column has a hover tooltip; a table view is included.
 * Days without data are gaps, never zeros.
 */
export type BarPoint = { day: string; value: number | null; label: string };

const COLOR = "#2f8cff";

export function BarChart({ title, points, period, source }: { title: string; points: BarPoint[]; period: string; source: string }) {
  const W = 640, H = 180, padL = 8, padB = 22, padT = 10;
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null);
  const max = Math.max(1, ...vals);
  const slot = (W - padL * 2) / Math.max(points.length, 1);
  const bw = Math.min(24, Math.max(3, slot - 2));
  const ih = H - padB - padT;
  const peak = vals.length ? points.reduce((a, b) => ((b.value ?? -1) > (a.value ?? -1) ? b : a)) : null;
  return (
    <figure className="glass rounded-2xl p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-[11px] text-fg-3">{period} · {source}</span>
      </figcaption>
      {vals.length ? (
        <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full" role="img" aria-label={`${title}, ${period}. Peak ${peak?.label ?? "n/a"} on ${peak?.day ?? ""}. See table for all values.`}>
          {[0.5, 1].map((f) => <line key={f} x1={0} x2={W} y1={padT + ih * (1 - f)} y2={padT + ih * (1 - f)} stroke="rgba(148,163,184,0.14)" strokeWidth={1} />)}
          <line x1={0} x2={W} y1={padT + ih} y2={padT + ih} stroke="rgba(148,163,184,0.3)" strokeWidth={1} />
          {points.map((p, i) => {
            if (p.value === null) return null;
            const h = Math.max(1, (p.value / max) * ih);
            const x = padL + i * slot + (slot - bw) / 2, y = padT + ih - h, r = Math.min(4, bw / 2, h);
            return (
              <g key={p.day} className="group">
                <rect x={padL + i * slot} y={padT} width={slot} height={ih} fill="transparent"><title>{`${p.day}: ${p.label}`}</title></rect>
                <path d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y + h} Z`} fill={COLOR} className="pointer-events-none opacity-85 group-hover:opacity-100" />
              </g>
            );
          })}
          {peak && peak.value !== null && (() => {
            const i = points.indexOf(peak);
            const x = padL + i * slot + slot / 2, y = padT + ih - (peak.value / max) * ih - 4;
            return <text x={Math.min(Math.max(x, 30), W - 30)} y={Math.max(y, 10)} textAnchor="middle" fontSize={11} fill="#cbd5e1">{peak.label}</text>;
          })()}
          <text x={padL} y={H - 6} fontSize={10} fill="#7c8aa0">{points[0]?.day}</text>
          <text x={W - padL} y={H - 6} fontSize={10} fill="#7c8aa0" textAnchor="end">{points.at(-1)?.day}</text>
        </svg>
      ) : <p className="py-10 text-center text-sm text-fg-3">No data in this period.</p>}
      <details className="mt-1 text-xs text-fg-2">
        <summary className="cursor-pointer text-fg-3 hover:text-fg-2">Table view</summary>
        <table className="mt-2 w-full"><thead><tr className="text-left text-fg-3"><th className="font-medium">Day</th><th className="font-medium">{title}</th></tr></thead>
          <tbody>{points.filter((p) => p.value !== null).map((p) => <tr key={p.day}><td>{p.day}</td><td className="tabular-nums">{p.label}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
