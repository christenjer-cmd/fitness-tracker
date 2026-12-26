import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { addDays, daysBetween, formatShort, todayISO } from '../coach/plan';
import {
  cyclesFrom,
  cycleToday,
  healthFlags,
  periodsFrom,
  PHASES,
  symptomLabel,
  symptomPatterns,
  type CycleToday,
} from '../cycle/cycle';
import { useCycleStore } from '../store/useCycleStore';
import CycleWheel, { WheelLegend } from '../components/cycle/CycleWheel';
import CycleCalendar from '../components/cycle/CycleCalendar';
import DayLog from '../components/cycle/DayLog';
import { HorizontalBars } from '../components/stats/charts';
import { CloseIcon, DropIcon, ShieldIcon } from '../components/icons';

function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-CH', { weekday: 'long', day: 'numeric', month: 'long' });
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default function CyclePage() {
  const days = useCycleStore((s) => s.days);
  const settings = useCycleStore((s) => s.settings);
  const setDay = useCycleStore((s) => s.setDay);
  const today = todayISO();
  const [picked, setPicked] = useState<string | null>(null);

  const now = useMemo(() => cycleToday(days, settings, today), [days, settings, today]);
  const periods = useMemo(() => periodsFrom(days), [days]);

  if (!now) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Onboarding />
        <Settings />
        <Sources />
      </div>
    );
  }

  const flowToday = days[today]?.flow;

  return (
    <div className="space-y-4 animate-fade-in">
      <Hero now={now} hormonal={settings.hormonal} />

      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="label-micro">Aujourd’hui</p>
          <span className="text-xs text-slate-500">{longDate(today)}</span>
        </div>
        {!now.inPeriod && !flowToday && (
          <button onClick={() => setDay(today, { flow: 'moyen' })} className="btn-primary w-full py-3">
            Mes règles ont commencé aujourd’hui
          </button>
        )}
        <DayLog date={today} />
      </div>

      <PhaseCard now={now} />

      <div className="card p-4">
        <p className="label-micro mb-3">Calendrier</p>
        <CycleCalendar days={days} settings={settings} today={today} onPick={setPicked} />
      </div>

      <History />
      <Health periods={periods} now={now} today={today} />
      <Settings />
      <Sources />

      {/* Rendue hors de la page : l'animation d'entrée de la page piégerait la fenêtre sous la barre d'onglets. */}
      {picked && createPortal(
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-ink/70 backdrop-blur-sm p-3" onClick={() => setPicked(null)}>
          <div
            className="card w-full max-w-md p-4 space-y-3 animate-scale-in max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={`Jour du ${longDate(picked)}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{capitalize(longDate(picked))}</p>
              <button onClick={() => setPicked(null)} className="text-slate-500 p-1" aria-label="Fermer">
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>
            <DayLog date={picked} />
            <button onClick={() => setPicked(null)} className="btn-soft w-full py-2.5 text-sm">
              C’est noté
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function Hero({ now, hormonal }: { now: CycleToday; hormonal: boolean }) {
  const info = PHASES[now.phase];
  const late = now.daysUntilNext < 0;
  const fertileAhead = !hormonal && now.fertileTo && now.fertileTo >= todayISO();
  return (
    <div className="card-glow p-4">
      <div className="flex flex-col items-center text-center">
        <CycleWheel now={now} hormonal={hormonal} />
        <p className="text-lg font-bold mt-1">{info.name}</p>
        <p className="text-xs text-slate-500">{info.short}</p>
        <p className={`text-sm mt-2.5 ${late ? 'text-amber-300 font-semibold' : 'text-slate-300'}`}>
          {now.inPeriod
            ? `Jour ${now.day} des règles`
            : late
              ? `Règles attendues depuis ${-now.daysUntilNext} jour${-now.daysUntilNext > 1 ? 's' : ''} (estimation)`
              : now.daysUntilNext === 0
                ? 'Règles attendues aujourd’hui (estimation)'
                : `Prochaines règles dans ${now.daysUntilNext} jour${now.daysUntilNext > 1 ? 's' : ''}, vers le ${formatShort(now.nextPeriod)}`}
        </p>
        {fertileAhead && (
          <p className="text-xs text-slate-500 mt-1">
            Fenêtre fertile estimée : du {formatShort(now.fertileFrom!)} au {formatShort(now.fertileTo!)}
          </p>
        )}
        {late && -now.daysUntilNext >= 7 && (
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Un retard peut venir du stress, d’un manque de sommeil, d’un déficit calorique trop fort ou d’une grossesse.
            S’il dure, un test ou un avis médical rassure.
          </p>
        )}
        <div className="mt-3">
          <WheelLegend hormonal={hormonal} />
        </div>
      </div>
    </div>
  );
}

function PhaseCard({ now }: { now: CycleToday }) {
  const info = PHASES[now.phase];
  const rows = [
    { label: 'Hormones', text: info.hormones },
    { label: 'Ressenti', text: info.feel },
    { label: 'Entraînement', text: info.training },
    { label: 'Alimentation', text: info.food },
    { label: 'Bien-être', text: info.wellbeing },
  ];
  return (
    <div className="card p-4">
      <p className="label-micro mb-1">Ce qui se passe en ce moment</p>
      <p className="text-sm font-semibold mb-3">{info.name}</p>
      <dl className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-xs font-semibold text-accent">{r.label}</dt>
            <dd className="text-xs text-slate-400 leading-relaxed mt-0.5">{r.text}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
        Chaque femme vit son cycle différemment : ces repères sont des moyennes. Tes notes de ressenti montreront
        peu à peu ce qui est vrai pour toi.
      </p>
    </div>
  );
}

function History() {
  const days = useCycleStore((s) => s.days);
  const settings = useCycleStore((s) => s.settings);
  const periods = useMemo(() => periodsFrom(days), [days]);
  const cycles = useMemo(() => cyclesFrom(periods).slice(-6), [periods]);
  const now = cycleToday(days, settings, todayISO());
  const patterns = useMemo(() => symptomPatterns(days, settings).slice(0, 4), [days, settings]);
  if (!now) return null;
  const { stats } = now;

  return (
    <div className="card p-4 space-y-4">
      <p className="label-micro">Tes cycles</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile value={`${stats.cycleLength} j`} label="Cycle moyen" />
        <Tile value={`${stats.periodLength} j`} label="Règles" />
        <Tile
          value={stats.variation === null ? 'À venir' : stats.variation <= 7 ? 'Régulier' : stats.variation <= 9 ? 'Assez' : 'Variable'}
          label={stats.variation === null ? 'Régularité' : `Écart ${stats.variation} j`}
        />
      </div>
      {!stats.fromHistory && (
        <p className="text-xs text-slate-500 leading-relaxed">
          Estimations faites avec tes réglages ({settings.cycleLength} jours de cycle, {settings.periodLength} jours de
          règles). Dès 2 cycles complets notés, l’appli calcule tes propres moyennes.
        </p>
      )}
      {cycles.length > 0 && (
        <div>
          <p className="text-xs text-slate-400 mb-2">Durée des derniers cycles, par date de début</p>
          <HorizontalBars
            data={cycles.map((c) => ({
              key: c.start,
              label: new Date(`${c.start}T12:00:00`).toLocaleDateString('fr-CH', { day: 'numeric', month: 'short' }),
              value: c.length,
            }))}
            unit="j"
            label="Durée des derniers cycles"
          />
        </div>
      )}
      {patterns.length > 0 && (
        <div>
          <p className="text-xs text-slate-400 mb-1.5">Ce qui revient le plus</p>
          <ul className="space-y-1">
            {patterns.map((p) => (
              <li key={p.id} className="flex justify-between gap-2 text-xs">
                <span className="text-slate-300">{symptomLabel(p.id)}</span>
                <span className="text-slate-500">
                  {p.count} jour{p.count > 1 ? 's' : ''} · surtout : {PHASES[p.phase].name.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-surface-sunken border border-line px-2 py-2.5">
      <p className="text-base font-bold tabular-nums">{value}</p>
      <p className="text-[10px] text-slate-500 mt-0.5">{label}</p>
    </div>
  );
}

function Health({ periods, now, today }: { periods: ReturnType<typeof periodsFrom>; now: CycleToday; today: string }) {
  const flags = healthFlags(periods, now.stats, today);
  const [open, setOpen] = useState(false);
  return (
    <div className={flags.length > 0 ? 'card-glow p-4' : 'card p-4'}>
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl grid place-items-center bg-accent/10 border border-accent/20 shrink-0">
          <ShieldIcon className="w-5 h-5 text-accent" />
        </span>
        <p className="text-sm font-semibold">Ta santé d’abord</p>
      </div>
      {flags.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-amber-300 font-semibold">À signaler à ton médecin ou ta gynécologue :</p>
          <ul className="mt-1 space-y-1">
            {flags.map((f) => (
              <li key={f} className="text-xs text-slate-300 leading-relaxed">
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-slate-400 leading-relaxed mt-3">
        En déficit calorique, des règles qui se décalent ou s’arrêtent sont un signal d’alarme : le corps manque
        d’énergie (consensus du CIO sur le REDs, 2023). Dans ce cas, remonte tes calories et parles-en.
      </p>
      <button onClick={() => setOpen((v) => !v)} className="text-xs text-accent underline underline-offset-4 mt-2" aria-expanded={open}>
        {open ? 'Masquer' : 'Quand consulter ?'}
      </button>
      {open && (
        <ul className="mt-2 space-y-1 text-xs text-slate-400 leading-relaxed list-disc pl-4">
          <li>Cycles souvent plus courts que 24 jours ou plus longs que 38 jours.</li>
          <li>Plus de 9 jours d’écart d’un cycle à l’autre.</li>
          <li>Règles de plus de 8 jours, ou si abondantes qu’il faut changer de protection toutes les heures.</li>
          <li>Douleurs qui t’empêchent de vivre normalement malgré les antidouleurs habituels.</li>
          <li>Saignements entre les règles, ou plus de règles pendant 3 mois.</li>
        </ul>
      )}
      <p className="text-[11px] text-slate-500 mt-3">
        Les dates d’ovulation et de fenêtre fertile sont des estimations de calendrier : elles ne remplacent pas une
        contraception.
      </p>
    </div>
  );
}

function Onboarding() {
  const setDay = useCycleStore((s) => s.setDay);
  const setSettings = useCycleStore((s) => s.setSettings);
  const settings = useCycleStore((s) => s.settings);
  const today = todayISO();
  const [start, setStart] = useState('');
  const [length, setLength] = useState(String(settings.cycleLength));
  const days = start ? daysBetween(start, today) : 0;
  const valid = !!start && start <= today && days <= 120;
  const lengthValue = Number(length);

  function save() {
    if (!valid) return;
    if (lengthValue >= 18 && lengthValue <= 60) setSettings({ cycleLength: Math.round(lengthValue) });
    setDay(start, { flow: 'moyen' });
  }

  return (
    <div className="card-glow p-4 space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="w-10 h-10 rounded-2xl grid place-items-center bg-accent/10 border border-accent/20 shrink-0">
          <DropIcon className="w-5 h-5 text-accent" />
        </span>
        <div>
          <p className="font-bold">Suivre mon cycle</p>
          <p className="text-xs text-slate-500">Règles, phases, ressenti et conseils au fil du mois.</p>
        </div>
      </div>
      <label className="block">
        <span className="text-xs text-slate-400">Premier jour de tes dernières règles</span>
        <input
          type="date"
          value={start}
          max={today}
          min={addDays(today, -120)}
          onChange={(e) => setStart(e.target.value)}
          className="field w-full mt-1 px-3 py-2.5 text-base"
        />
      </label>
      <label className="block">
        <span className="text-xs text-slate-400">Durée habituelle de ton cycle (jours)</span>
        <input
          type="number"
          inputMode="numeric"
          value={length}
          onChange={(e) => setLength(e.target.value)}
          className="field w-full mt-1 px-3 py-2.5 text-base"
        />
        <span className="text-[11px] text-slate-500">28 si tu ne sais pas : l’appli apprendra de tes cycles.</span>
      </label>
      <button onClick={save} disabled={!valid} className="btn-primary w-full py-3 disabled:opacity-50">
        Commencer
      </button>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Tout reste sur ce téléphone : ces données ne sont jamais envoyées sur internet. Elles font partie de la
        sauvegarde (onglet Historique).
      </p>
    </div>
  );
}

function Settings() {
  const settings = useCycleStore((s) => s.settings);
  const setSettings = useCycleStore((s) => s.setSettings);
  const number = (value: string, min: number, max: number) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  return (
    <div className="card p-4 space-y-3">
      <p className="label-micro">Réglages</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs text-slate-400">Cycle habituel (j)</span>
          <input
            type="number"
            inputMode="numeric"
            defaultValue={settings.cycleLength}
            onBlur={(e) => {
              const n = number(e.target.value, 18, 60);
              if (n) setSettings({ cycleLength: n });
            }}
            className="field w-full mt-1 px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-xs text-slate-400">Règles habituelles (j)</span>
          <input
            type="number"
            inputMode="numeric"
            defaultValue={settings.periodLength}
            onBlur={(e) => {
              const n = number(e.target.value, 1, 12);
              if (n) setSettings({ periodLength: n });
            }}
            className="field w-full mt-1 px-3 py-2 text-sm"
          />
        </label>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-slate-300">
        <input
          type="checkbox"
          checked={settings.hormonal}
          onChange={(e) => setSettings({ hormonal: e.target.checked })}
          className="w-4 h-4 mt-0.5 accent-accent"
        />
        <span>
          Contraception hormonale
          <span className="block text-xs text-slate-500">
            Pilule, implant, anneau, patch ou stérilet hormonal : pas d’ovulation à estimer.
          </span>
        </span>
      </label>
      <p className="text-[11px] text-slate-500">Utilisés tant que moins de 2 cycles complets sont notés.</p>
    </div>
  );
}

function Sources() {
  return (
    <p className="text-[11px] text-slate-500 leading-relaxed px-1">
      Sources : FIGO 2018 (repères d’un cycle normal) ; Wilcox 1995 (fenêtre fertile) ; McNulty 2020 et
      Colenso-Semple 2023 (cycle et performance) ; Armour 2019, Cochrane (sport et règles douloureuses) ; Pearce
      2020 (sport et syndrome prémenstruel) ; Benton 2020 (dépense au repos) ; White 2011 (rétention d’eau) ; CIO
      2023 (REDs). Cette page informe et ne remplace pas un avis médical.
    </p>
  );
}
