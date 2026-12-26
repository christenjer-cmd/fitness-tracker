import { useState } from 'react';

/**
 * Petits graphiques des statistiques, en HTML simple.
 *
 * Une seule série par graphique, donc une seule teinte (l'accent du thème) et
 * pas de légende : le titre dit ce qui est tracé. Barres fines aux extrémités
 * arrondies, posées sur une ligne de base. Toucher une barre affiche sa valeur ;
 * la plus haute est étiquetée d'office, et un tableau reprend tous les chiffres.
 */

interface Datum {
  key: string;
  label: string;
  value: number;
  /** Texte complet de la barre, pour l'infobulle et les lecteurs d'écran. */
  title?: string;
}

function TableToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} className="text-[11px] text-slate-500 underline underline-offset-4">
      {open ? 'Masquer le tableau' : 'Voir en tableau'}
    </button>
  );
}

function DataTable({ data, format }: { data: Datum[]; format: (v: number) => string }) {
  return (
    <table className="w-full text-xs mt-2">
      <tbody>
        {data.map((d) => (
          <tr key={d.key} className="border-t border-white/[0.06]">
            <td className="py-1 text-slate-400">{d.title?.split(' : ')[0] ?? d.label}</td>
            <td className="py-1 text-right tabular-nums text-slate-200">{format(d.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ColumnChart({ data, format, label }: { data: Datum[]; format: (v: number) => string; label: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(0, ...data.map((d) => d.value));
  const maxKey = max > 0 ? data.reduce((a, b) => (b.value >= a.value ? b : a)).key : null;
  const picked = data.find((d) => d.key === selected);
  const HEIGHT = 96;

  return (
    <div>
      <div className="relative" style={{ height: HEIGHT + 18 }} role="img" aria-label={`${label} : ${data.map((d) => d.title ?? `${d.label} ${format(d.value)}`).join(', ')}`}>
        {/* Ligne de base et repère du maximum, discrets. */}
        <div className="absolute inset-x-0 border-t border-white/[0.08]" style={{ top: HEIGHT }} />
        <div className="absolute inset-0 flex items-end gap-[2px]" style={{ height: HEIGHT }}>
          {data.map((d) => {
            const h = max > 0 ? Math.max(d.value > 0 ? 3 : 0, (d.value / max) * (HEIGHT - 16)) : 0;
            const showValue = d.key === selected || (selected === null && d.key === maxKey);
            return (
              <button
                key={d.key}
                onClick={() => setSelected(d.key === selected ? null : d.key)}
                className="relative flex-1 h-full flex flex-col items-center justify-end"
                aria-label={d.title ?? `${d.label} : ${format(d.value)}`}
              >
                {showValue && (
                  <span className="absolute text-[10px] font-semibold text-slate-200 tabular-nums whitespace-nowrap" style={{ bottom: h + 3 }}>
                    {format(d.value)}
                  </span>
                )}
                <span
                  className={`w-full max-w-[24px] rounded-t-[4px] transition-opacity ${selected && d.key !== selected ? 'bg-accent/40' : 'bg-accent'}`}
                  style={{ height: h }}
                />
              </button>
            );
          })}
        </div>
        <div className="absolute inset-x-0 flex gap-[2px]" style={{ top: HEIGHT + 4 }} aria-hidden="true">
          {data.map((d) => (
            <span key={d.key} className="flex-1 text-center text-[10px] text-slate-500">
              {d.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between mt-1 min-h-[16px]">
        <span className="text-[11px] text-slate-400 tabular-nums">{picked ? picked.title ?? `${picked.label} : ${format(picked.value)}` : ''}</span>
        <TableToggle open={table} onToggle={() => setTable((v) => !v)} />
      </div>
      {table && <DataTable data={data} format={format} />}
    </div>
  );
}

export function HorizontalBars({ data, unit, label }: { data: Datum[]; unit: string; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-2" aria-label={label}>
      {data.map((d) => (
        <li key={d.key} className="flex items-center gap-3">
          <span className="w-24 shrink-0 text-xs text-slate-400 truncate">{d.label}</span>
          <span className="flex-1 flex items-center gap-2 min-w-0">
            {/* Au plus 78 % de la largeur : la valeur tient toujours au bout de la barre. */}
            <span className="h-3 rounded-r-[4px] bg-accent shrink-0" style={{ width: `${Math.max(2, (d.value / max) * 78)}%` }} />
            <span className="text-[11px] text-slate-300 tabular-nums shrink-0">
              {d.value} <span className="text-slate-500">{unit}</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
