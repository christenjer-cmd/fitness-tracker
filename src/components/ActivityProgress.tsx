import { useMemo } from 'react';
import { useStore } from '../store/useStore';
import { HEART_ZONES, formatMinutes, heartZone, startOfWeek, toLocalISODate } from '../utils';
import type { RunSport } from '../types';

interface Props {
  sport: RunSport;
}

const WEEKS_SHOWN = 12;

export default function ActivityProgress({ sport }: Props) {
  const allRuns = useStore((s) => s.runs);
  const maxHeartRate = useStore((s) => s.maxHeartRate);

  const runs = useMemo(() => allRuns.filter((r) => r.sport === sport), [allRuns, sport]);

  const weeks = useMemo(() => {
    // Douze semaines glissantes, y compris celles sans activité : un trou dans
    // l'entraînement est une information, pas une ligne à masquer.
    const buckets: { start: string; km: number; minutes: number; count: number }[] = [];
    const monday = startOfWeek(new Date());
    for (let i = WEEKS_SHOWN - 1; i >= 0; i--) {
      const d = new Date(monday);
      d.setDate(d.getDate() - i * 7);
      buckets.push({ start: toLocalISODate(d), km: 0, minutes: 0, count: 0 });
    }

    for (const r of runs) {
      // La dernière semaine dont le lundi précède la date de l'activité.
      for (let i = buckets.length - 1; i >= 0; i--) {
        if (r.date >= buckets[i].start) {
          buckets[i].km += r.distanceKm;
          buckets[i].minutes += r.durationMin;
          buckets[i].count += 1;
          break;
        }
      }
    }
    return buckets;
  }, [runs]);

  const zoneCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const r of runs) {
      const zone = heartZone(r.avgHeartRate, maxHeartRate);
      if (!zone) continue;
      counts.set(zone.index, (counts.get(zone.index) ?? 0) + 1);
    }
    return counts;
  }, [runs, maxHeartRate]);

  if (runs.length === 0) {
    return (
      <p className="text-slate-500 text-sm text-center py-6">
        Aucune activité enregistrée dans cette catégorie.
      </p>
    );
  }

  const totalKm = runs.reduce((acc, r) => acc + r.distanceKm, 0);
  const totalMin = runs.reduce((acc, r) => acc + r.durationMin, 0);
  const withPace = runs.filter((r) => r.avgPaceMinPerKm);
  const bestPace = withPace.length
    ? Math.min(...withPace.map((r) => r.avgPaceMinPerKm as number))
    : undefined;
  const maxWeekKm = Math.max(...weeks.map((w) => w.km), 1);
  const zoneTotal = [...zoneCounts.values()].reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <div className="card p-3">
          <p className="label-micro">Total</p>
          <p className="text-lg font-bold tabular-nums leading-tight text-gradient">
            {totalKm.toFixed(0)}
            <span className="text-xs font-normal text-slate-400"> km</span>
          </p>
        </div>
        <div className="card p-3">
          <p className="label-micro">Temps</p>
          <p className="text-lg font-bold tabular-nums leading-tight text-gradient">
            {Math.round(totalMin / 60)}
            <span className="text-xs font-normal text-slate-400"> h</span>
          </p>
        </div>
        <div className="card p-3">
          <p className="label-micro">{bestPace ? 'Record' : 'Sorties'}</p>
          <p className="text-lg font-bold tabular-nums leading-tight text-gradient">
            {bestPace
              ? `${Math.floor(bestPace)}:${Math.round((bestPace % 1) * 60)
                  .toString()
                  .padStart(2, '0')}`
              : runs.length}
            {bestPace && <span className="text-xs font-normal text-slate-400"> /km</span>}
          </p>
        </div>
      </div>

      <div className="card p-3">
        <p className="text-xs text-slate-400 mb-2">Distance par semaine (km)</p>
        <div className="flex items-end gap-1 h-24">
          {weeks.map((w) => (
            <div key={w.start} className="flex-1 flex flex-col items-center gap-1 min-w-0 h-full justify-end">
              <span className="text-[9px] text-slate-500 tabular-nums">
                {w.km > 0 ? w.km.toFixed(0) : ''}
              </span>
              <div
                className={`w-full rounded-t ${w.km > 0 ? 'bg-accent' : 'bg-white/[0.06]'}`}
                style={{ height: `${Math.max(2, (w.km / maxWeekKm) * 100)}%` }}
                title={`${w.start} : ${w.km.toFixed(1)} km, ${formatMinutes(w.minutes)}`}
              />
            </div>
          ))}
        </div>
        <p className="text-[10px] text-slate-600 mt-1.5">
          Les 12 dernières semaines, la plus récente à droite.
        </p>
      </div>

      {zoneTotal > 0 && (
        <div className="card p-3">
          <p className="text-xs text-slate-400 mb-2">Répartition par zone d'effort</p>
          <div className="flex h-2.5 rounded-full overflow-hidden bg-white/[0.06]">
            {HEART_ZONES.map((z) => {
              const share = ((zoneCounts.get(z.index) ?? 0) / zoneTotal) * 100;
              if (share === 0) return null;
              return (
                <div
                  key={z.index}
                  className={z.bar}
                  style={{ width: `${share}%` }}
                  title={`Z${z.index} ${z.label} : ${zoneCounts.get(z.index)} activités`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
            {HEART_ZONES.filter((z) => zoneCounts.get(z.index)).map((z) => (
              <span key={z.index} className="text-[10px] text-slate-500">
                <span className={`font-semibold ${z.tone.split(' ')[0]}`}>Z{z.index}</span>{' '}
                {z.label} · {zoneCounts.get(z.index)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
