import { useMemo } from 'react';
import { useCoachStore } from '../store/useCoachStore';
import { useStore } from '../store/useStore';
import {
  activeDietBreak,
  computeTargets,
  currentPhase,
  latestWeight,
  todayISO,
  weekdayIndex,
} from './plan';
import { activityDates, dailyScores, sessionsThisWeek, streaks } from './motivation';

/**
 * Tout ce que l'accueil et l'onglet Repas dérivent du profil : objectifs,
 * phase, scores et séries. Les sélecteurs ne lisent que des valeurs brutes du
 * store ; les calculs restent dans useMemo pour ne pas faire boucler React.
 */
export function useCoach() {
  const profile = useCoachStore((s) => s.profile);
  const weights = useCoachStore((s) => s.weights);
  const adjustments = useCoachStore((s) => s.adjustments);
  const foodLog = useCoachStore((s) => s.foodLog);
  const habits = useCoachStore((s) => s.habits);
  const daily = useCoachStore((s) => s.daily);
  const dietBreaks = useCoachStore((s) => s.dietBreaks);
  const workouts = useStore((s) => s.workouts);
  const runs = useStore((s) => s.runs);
  const today = todayISO();

  return useMemo(() => {
    if (!profile) return null;
    const currentKg = latestWeight(weights, profile.startWeightKg);
    const dietBreak = activeDietBreak(dietBreaks, today);
    const targets = computeTargets(profile, currentKg, adjustments, { dietBreak: !!dietBreak });
    const scores = dailyScores({ profile, targets, today, foodLog, habits, workouts, runs, daily });
    const streak = streaks(scores, today);
    const { training } = activityDates(workouts, runs);
    const trainingDates = [...training].sort();
    const lastTemplateId = workouts.find((w) => w.finishedAt && w.templateId)?.templateId;
    return {
      profile,
      today,
      currentKg,
      targets,
      scores,
      streak,
      phase: currentPhase(profile, today),
      sessionsThisWeek: sessionsThisWeek(workouts, today),
      trainedToday: training.has(today),
      plannedToday: profile.trainingDays.includes(weekdayIndex(today)),
      lastTraining: trainingDates[trainingDates.length - 1],
      lastTemplateId,
      dietBreak,
      metricsToday: daily[today],
    };
  }, [profile, weights, adjustments, foodLog, habits, daily, dietBreaks, workouts, runs, today]);
}

export type CoachSummary = NonNullable<ReturnType<typeof useCoach>>;
