import { ovulationDay, type CycleToday } from '../../cycle/cycle';
import { themeColor } from '../../theme';

/**
 * Le cycle en perles : une perle par jour, rose pour les règles, lilas pour la
 * fenêtre fertile estimée, et la perle du jour mise en avant.
 */
export default function CycleWheel({ now, hormonal }: { now: CycleToday; hormonal: boolean }) {
  const length = Math.max(now.stats.cycleLength, now.day);
  const size = 168;
  const center = size / 2;
  const radius = 68;
  const ov = ovulationDay(now.stats.cycleLength);
  const periodDays = now.inPeriod ? Math.max(now.day, now.stats.periodLength) : now.stats.periodLength;

  const beads = Array.from({ length }, (_, i) => {
    const day = i + 1;
    const angle = (i / length) * 2 * Math.PI - Math.PI / 2;
    const x = center + radius * Math.cos(angle);
    const y = center + radius * Math.sin(angle);
    const period = day <= periodDays;
    const fertile = !hormonal && day >= ov - 5 && day <= ov;
    const late = day > now.stats.cycleLength;
    const color = period ? 'accent' : fertile ? 'cyan' : late ? 'warn' : 'slate-800';
    return { day, x, y, color, ovulation: !hormonal && day === ov };
  });

  const dot = length > 34 ? 3.6 : 4.4;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Jour ${now.day} du cycle`}>
      {beads.map((b) => {
        const today = b.day === now.day;
        return (
          <g key={b.day}>
            {today && <circle cx={b.x} cy={b.y} r={dot + 5} style={{ fill: themeColor('accent', 0.16) }} />}
            <circle cx={b.x} cy={b.y} r={today ? dot + 2.2 : dot} style={{ fill: themeColor(b.color) }} />
            {b.ovulation && (
              <circle cx={b.x} cy={b.y} r={dot + 2.6} fill="none" strokeWidth="1.5" style={{ stroke: themeColor('cyan-soft') }} />
            )}
            {today && (
              <circle cx={b.x} cy={b.y} r={dot + 2.2} fill="none" strokeWidth="2" style={{ stroke: themeColor('surface') }} />
            )}
          </g>
        );
      })}
      <text x={center} y={center - 4} textAnchor="middle" fontSize="34" fontWeight="800" style={{ fill: themeColor('slate-100') }}>
        J{now.day}
      </text>
      <text x={center} y={center + 18} textAnchor="middle" fontSize="11" style={{ fill: themeColor('slate-500') }}>
        sur {now.stats.cycleLength} jours
      </text>
    </svg>
  );
}

export function WheelLegend({ hormonal }: { hormonal: boolean }) {
  const items = [
    { color: 'accent', label: 'Règles' },
    ...(hormonal ? [] : [{ color: 'cyan', label: 'Fenêtre fertile (estimation)' }]),
    { color: 'slate-800', label: 'Autres jours' },
  ];
  return (
    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: themeColor(i.color) }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
