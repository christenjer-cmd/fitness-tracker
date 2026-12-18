import { useState } from 'react';
import { useCoach } from '../coach/useCoach';
import { useCoachStore } from '../store/useCoachStore';
import ProfileForm from '../components/coach/ProfileForm';
import TodayTab from '../components/coach/TodayTab';
import ProgressTab from '../components/coach/ProgressTab';
import PlanTab from '../components/coach/PlanTab';

type Tab = 'jour' | 'progres' | 'plan';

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

      {tab === 'jour' && <TodayTab coach={coach} />}
      {tab === 'progres' && <ProgressTab coach={coach} />}
      {tab === 'plan' && <PlanTab coach={coach} onEdit={() => setEditing(true)} />}
    </div>
  );
}
