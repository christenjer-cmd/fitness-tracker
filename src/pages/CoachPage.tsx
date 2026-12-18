import { useEffect, useState } from 'react';
import { useCoach } from '../coach/useCoach';
import { useCoachStore } from '../store/useCoachStore';
import ProfileForm from '../components/coach/ProfileForm';
import TodayTab, { type CoachTab } from '../components/coach/TodayTab';
import ProgressTab from '../components/coach/ProgressTab';
import PlanTab from '../components/coach/PlanTab';

type Tab = CoachTab;

const TAB_LABELS: Record<Tab, string> = {
  jour: 'Aujourd’hui',
  progres: 'Progrès',
  plan: 'Plan',
};

export default function CoachPage() {
  const profile = useCoachStore((s) => s.profile);
  const coach = useCoach();
  const [tab, setTab] = useState<Tab>('jour');
  const [editing, setEditing] = useState(false);
  const [anchor, setAnchor] = useState<string | null>(null);

  // Après un changement d'onglet demandé par une carte, on descend jusqu'à la section visée.
  useEffect(() => {
    if (!anchor) return;
    const id = window.setTimeout(() => {
      document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setAnchor(null);
    }, 50);
    return () => window.clearTimeout(id);
  }, [anchor, tab]);

  function goTo(next: Tab, target?: string) {
    setTab(next);
    if (target) setAnchor(target);
    else window.scrollTo(0, 0);
  }

  if (!coach || editing) {
    return (
      <ProfileForm
        initial={profile}
        onDone={() => {
          setEditing(false);
          setTab('jour');
        }}
      />
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex gap-1.5 p-1 bg-surface-sunken border border-line rounded-2xl">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2 rounded-xl text-[13px] font-semibold transition ${
              tab === t ? 'bg-surface-raised text-accent shadow-card' : 'text-slate-500'
            }`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {tab === 'jour' && <TodayTab coach={coach} goTo={goTo} />}
      {tab === 'progres' && <ProgressTab coach={coach} />}
      {tab === 'plan' && <PlanTab coach={coach} onEdit={() => setEditing(true)} />}
    </div>
  );
}
