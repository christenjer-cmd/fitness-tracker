import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_SETTINGS, type CycleDay, type CycleSettings } from '../cycle/cycle';
import { storageName } from '../variant';

// Suivi du cycle (version rose). Les données restent sur le téléphone : elles
// ne sont jamais publiées, seulement incluses dans les sauvegardes exportées.

interface CycleState {
  days: Record<string, CycleDay>;
  settings: CycleSettings;
  /** Complète ou corrige un jour ; un jour vidé de tout est retiré. */
  setDay: (date: string, patch: Partial<CycleDay>) => void;
  toggleSymptom: (date: string, id: string) => void;
  setSettings: (patch: Partial<CycleSettings>) => void;
}

function clean(day: CycleDay): CycleDay | null {
  const out: CycleDay = {};
  if (day.flow) out.flow = day.flow;
  if (day.symptoms?.length) out.symptoms = day.symptoms;
  if (day.note?.trim()) out.note = day.note;
  return Object.keys(out).length > 0 ? out : null;
}

export const useCycleStore = create<CycleState>()(
  persist(
    (set) => ({
      days: {},
      settings: DEFAULT_SETTINGS,
      setDay: (date, patch) =>
        set((s) => {
          const next = clean({ ...s.days[date], ...patch });
          const days = { ...s.days };
          if (next) days[date] = next;
          else delete days[date];
          return { days };
        }),
      toggleSymptom: (date, id) =>
        set((s) => {
          const current = s.days[date]?.symptoms ?? [];
          const symptoms = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
          const next = clean({ ...s.days[date], symptoms });
          const days = { ...s.days };
          if (next) days[date] = next;
          else delete days[date];
          return { days };
        }),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
    }),
    { name: storageName('fitness-cycle-storage'), version: 1 }
  )
);
