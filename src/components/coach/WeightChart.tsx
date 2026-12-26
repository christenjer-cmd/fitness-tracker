import { themeColor } from '../../theme';
import { useMemo, useRef, useState } from 'react';
import type { TrendPoint } from '../../coach/plan';
import { daysBetween, formatKg } from '../../coach/plan';
import { formatDate } from '../../utils';

interface Props {
  points: TrendPoint[];
  targetKg?: number;
}

// Dimensions du repère, en unités du viewBox. Le SVG s'adapte en largeur en
// gardant ses proportions, ce qui évite de déformer les textes.
const W = 340;
const H = 170;
const M = { top: 12, right: 34, bottom: 20, left: 30 };

// Vert du trait de tendance : un cran plus sombre que l'accent pour rester
// dans la bande de clarté lisible sur le fond sombre (validateur dataviz).
const TREND = themeColor('chart-trend');
const RAW = themeColor('slate-500');
const REFERENCE = themeColor('slate-400');
const SURFACE = themeColor('chart-surface');
const LABEL = themeColor('slate-500');
const VALUE = themeColor('slate-200');

function niceStep(range: number): number {
  const candidates = [0.5, 1, 2, 5, 10, 20];
  return candidates.find((s) => range / s <= 5) ?? 50;
}

export default function WeightChart({ points, targetKg }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const geometry = useMemo(() => {
    if (points.length === 0) return null;
    const first = points[0].date;
    const span = Math.max(1, daysBetween(first, points[points.length - 1].date));
    const values = points.flatMap((p) => [p.kg, p.trend]);
    if (targetKg) values.push(targetKg);
    let min = Math.min(...values) - 0.5;
    let max = Math.max(...values) + 0.5;
    const step = niceStep(max - min);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;

    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;
    const x = (date: string) =>
      points.length === 1 ? M.left + plotW / 2 : M.left + (daysBetween(first, date) / span) * plotW;
    const y = (kg: number) => M.top + (1 - (kg - min) / (max - min)) * plotH;

    const ticks: number[] = [];
    for (let v = min; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(1)));

    const trendPath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.trend).toFixed(1)}`)
      .join(' ');

    return { x, y, ticks, trendPath, plotW, plotH };
  }, [points, targetKg]);

  if (!geometry) {
    return <p className="text-sm text-slate-500 text-center py-8">Aucune pesée pour l'instant.</p>;
  }
  const { x, y, ticks, trendPath } = geometry;
  const last = points[points.length - 1];
  const hovered = hover !== null ? points[hover] : undefined;

  // Le réticule s'aimante à la pesée la plus proche : on vise une date, pas un trait de 2 px.
  function onPointer(e: React.PointerEvent<SVGRectElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDist = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(x(p.date) - px);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    setHover(best);
  }

  const tooltipLeft = hovered ? (x(hovered.date) / W) * 100 : 0;

  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true">
            <circle cx="5" cy="5" r="3.5" style={{ fill: RAW }} />
          </svg>
          Pesée
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="10" aria-hidden="true">
            <path d="M1 5h14" strokeWidth="2" strokeLinecap="round" style={{ stroke: TREND }} />
          </svg>
          Tendance
        </span>
        {targetKg && (
          <span className="flex items-center gap-1.5">
            <svg width="16" height="10" aria-hidden="true">
              <path d="M1 5h14" strokeWidth="1.5" strokeDasharray="4 3" style={{ stroke: REFERENCE }} />
            </svg>
            Objectif
          </span>
        )}
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none touch-none"
          role="img"
          aria-label={`Évolution du poids : tendance actuelle ${formatKg(last.trend)} kg`}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <text x={M.left - 6} y={y(t) + 3} textAnchor="end" fontSize="9" className="tabular-nums" style={{ fill: LABEL }}>
                {t.toLocaleString('fr-CH')}
              </text>
            </g>
          ))}

          <text x={M.left} y={H - 5} fontSize="9" style={{ fill: LABEL }}>
            {formatDate(points[0].date)}
          </text>
          {points.length > 1 && (
            <text x={W - M.right} y={H - 5} fontSize="9" textAnchor="end" style={{ fill: LABEL }}>
              {formatDate(last.date)}
            </text>
          )}

          {targetKg && (
            <g>
              <line
                x1={M.left}
                x2={W - M.right}
                y1={y(targetKg)}
                y2={y(targetKg)}
               
                strokeWidth="1.5"
                strokeDasharray="6 4" style={{ stroke: REFERENCE }} />
              <text x={M.left + 4} y={y(targetKg) - 4} fontSize="9" style={{ fill: REFERENCE }}>
                Objectif {formatKg(targetKg)} kg
              </text>
            </g>
          )}

          {points.map((p) => (
            <circle key={p.date} cx={x(p.date)} cy={y(p.kg)} r="3" strokeWidth="1.5" style={{ fill: RAW, stroke: SURFACE }} />
          ))}

          {points.length > 1 && (
            <path d={trendPath} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: TREND }} />
          )}
          <circle cx={x(last.date)} cy={y(last.trend)} r="4" strokeWidth="2" style={{ fill: TREND, stroke: SURFACE }} />
          <text x={x(last.date) + 7} y={y(last.trend) + 3} fontSize="10" fontWeight="600" style={{ fill: VALUE }}>
            {formatKg(last.trend)}
          </text>

          {hovered && (
            <g pointerEvents="none">
              <line
                x1={x(hovered.date)}
                x2={x(hovered.date)}
                y1={M.top}
                y2={H - M.bottom}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="1"
              />
              <circle cx={x(hovered.date)} cy={y(hovered.kg)} r="4.5" strokeWidth="2" style={{ fill: RAW, stroke: SURFACE }} />
              <circle cx={x(hovered.date)} cy={y(hovered.trend)} r="4.5" strokeWidth="2" style={{ fill: TREND, stroke: SURFACE }} />
            </g>
          )}

          <rect
            x={M.left}
            y={M.top}
            width={W - M.left - M.right}
            height={H - M.top - M.bottom}
            fill="transparent"
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {hovered && (
          <div
            className="absolute top-0 -translate-x-1/2 pointer-events-none rounded-lg border border-white/10 bg-surface-raised/95 px-2.5 py-1.5 shadow-card text-[11px] whitespace-nowrap"
            style={{ left: `${Math.min(80, Math.max(20, tooltipLeft))}%` }}
          >
            <p className="text-slate-400">{formatDate(hovered.date)}</p>
            <p className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-0.5 rounded" style={{ background: RAW }} />
              <span className="font-semibold text-slate-100 tabular-nums">{formatKg(hovered.kg)} kg</span>
              <span className="text-slate-500">pesée</span>
            </p>
            <p className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-0.5 rounded" style={{ background: TREND }} />
              <span className="font-semibold text-slate-100 tabular-nums">{formatKg(hovered.trend)} kg</span>
              <span className="text-slate-500">tendance</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
