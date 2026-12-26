import { FLOWS, SYMPTOMS, type Flow } from '../../cycle/cycle';
import { useCycleStore } from '../../store/useCycleStore';

/** Saisie d'un jour : flux, symptômes et note. Tout s'enregistre au toucher. */
export default function DayLog({ date }: { date: string }) {
  const entry = useCycleStore((s) => s.days[date]);
  const setDay = useCycleStore((s) => s.setDay);
  const toggleSymptom = useCycleStore((s) => s.toggleSymptom);
  const flow = entry?.flow;

  const pickFlow = (value: Flow | undefined) => setDay(date, { flow: value });

  return (
    <div className="space-y-3">
      <div>
        <p className="label-micro mb-1.5">Règles</p>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => pickFlow(undefined)} className={`${!flow ? 'chip-on' : 'chip-off'} px-3 py-1.5 text-xs`}>
            Aucune
          </button>
          {FLOWS.map((f) => (
            <button
              key={f.id}
              onClick={() => pickFlow(f.id)}
              className={`${flow === f.id ? 'chip-on' : 'chip-off'} px-3 py-1.5 text-xs`}
              aria-pressed={flow === f.id}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="label-micro mb-1.5">Ressenti</p>
        <div className="flex flex-wrap gap-1.5">
          {SYMPTOMS.map((s) => {
            const on = entry?.symptoms?.includes(s.id) ?? false;
            return (
              <button
                key={s.id}
                onClick={() => toggleSymptom(date, s.id)}
                className={`${on ? 'chip-on' : 'chip-off'} px-3 py-1.5 text-xs`}
                aria-pressed={on}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
      <label className="block">
        <span className="label-micro">Note</span>
        <input
          value={entry?.note ?? ''}
          onChange={(e) => setDay(date, { note: e.target.value })}
          placeholder="Optionnel"
          className="field w-full mt-1.5 px-3 py-2 text-sm"
        />
      </label>
    </div>
  );
}
