import { formatKg, formatShort } from '../../coach/plan';
import type { MonthlyReview } from '../../coach/monthly';
import { CameraIcon, CloseIcon, TrophyIcon } from '../icons';

interface Props {
  review: MonthlyReview;
  onClose?: () => void;
  onPhoto?: () => void;
}

const signed = (n: number) => `${n <= 0 ? '−' : '+'}${formatKg(Math.abs(n))}`;

/** Carte du bilan des 4 dernières semaines : tous les indicateurs côte à côte. */
export default function MonthlyCard({ review, onClose, onPhoto }: Props) {
  const tiles: { label: string; value: string; good?: boolean }[] = [
    {
      label: 'Poids (tendance)',
      value: review.weightChange !== undefined ? `${signed(review.weightChange)} kg` : 'à mesurer',
      good: review.weightChange !== undefined && review.weightChange < 0,
    },
    {
      label: 'Tour de taille',
      value: review.waistChange !== undefined ? `${signed(review.waistChange)} cm` : 'à mesurer',
      good: review.waistChange !== undefined && review.waistChange < 0,
    },
    {
      label: 'Force',
      value: review.strength
        ? `${review.strength.changePct >= 0 ? '+' : '−'}${Math.abs(Math.round(review.strength.changePct))} %`
        : 'pas assez de séances',
      good: !!review.strength && review.strength.changePct > 0,
    },
    {
      label: 'Séances',
      value: `${review.sessions} / ${review.plannedSessions}`,
      good: review.sessions >= review.plannedSessions,
    },
    { label: 'Jours réussis', value: `${review.successDays} / 28`, good: review.successDays >= 20 },
    { label: 'Protéines atteintes', value: `${review.proteinDays} / 28`, good: review.proteinDays >= 20 },
  ];

  const headline =
    review.highlights.length > 0
      ? `En 4 semaines : ${review.highlights.join(', ')}.`
      : 'Le muscle se construit lentement : ce mois sert de base au suivant. Regarde surtout la régularité.';

  return (
    <div className="card-glow p-4">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl grid place-items-center bg-amber-400/10 border border-amber-400/25 shrink-0">
          <TrophyIcon className="w-5 h-5 text-amber-300" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="label-micro">Bilan du mois {review.month}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Du {formatShort(review.from)} au {formatShort(review.to)}
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-slate-500 p-1 -m-1 shrink-0" aria-label="Fermer le bilan">
            <CloseIcon className="w-4 h-4" />
          </button>
        )}
      </div>
      <p className="text-sm text-slate-200 mt-3 leading-relaxed">{headline}</p>
      <div className="grid grid-cols-3 gap-2 mt-3">
        {tiles.map((t) => (
          <div key={t.label} className="bg-black/25 border border-white/[0.06] rounded-xl px-2.5 py-2">
            <p className="text-[10px] text-slate-500 leading-tight">{t.label}</p>
            <p className={`text-sm font-bold tabular-nums mt-0.5 ${t.good ? 'text-accent' : 'text-slate-200'}`}>
              {t.value}
            </p>
          </div>
        ))}
      </div>
      {onPhoto && (
        <button onClick={onPhoto} className="btn-soft w-full py-2.5 mt-3 text-sm flex items-center justify-center gap-2">
          <CameraIcon className="w-4 h-4" />
          Prendre la photo du mois
        </button>
      )}
    </div>
  );
}
