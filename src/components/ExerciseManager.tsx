import { useMemo, useState } from 'react';
import { useStore } from '../store/useStore';
import { CheckIcon, CloseIcon } from './icons';

/**
 * Nettoyage des exercices venus de Garmin. La montre devine le mouvement et se
 * trompe souvent : le même exercice se retrouve éclaté en plusieurs entrées, ou
 * rangé sous « Exercice non identifié ». Renommer et fusionner depuis ici répare
 * tout l'historique d'un coup, sans toucher aux séries.
 */
export default function ExerciseManager() {
  const workouts = useStore((s) => s.workouts);
  const customExercises = useStore((s) => s.customExercises);
  const exerciseUsage = useStore((s) => s.exerciseUsage);
  const renameCustomExercise = useStore((s) => s.renameCustomExercise);
  const mergeExercises = useStore((s) => s.mergeExercises);

  const [editing, setEditing] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [merging, setMerging] = useState<string | null>(null);

  // Recalculé à chaque changement de l'historique ou du catalogue personnalisé.
  const usage = useMemo(
    () => exerciseUsage(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workouts, customExercises, exerciseUsage]
  );

  if (usage.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center py-6">
        Aucun exercice pratiqué pour l'instant.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Les exercices reconnus par la montre sont approximatifs. Renomme-les ou fusionne les
        doublons : tout l'historique suit, les séries ne bougent pas.
      </p>

      <div className="space-y-2">
        {usage.map(({ exercise, sessions, sets }) => {
          const isEditing = editing === exercise.id;
          const isMerging = merging === exercise.id;

          return (
            <div key={exercise.id} className="card p-3">
              {isEditing ? (
                <div className="flex gap-2">
                  <input
                    autoFocus
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameCustomExercise(exercise.id, draftName);
                        setEditing(null);
                      }
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    className="field flex-1 min-w-0 px-3 py-2 text-sm"
                  />
                  <button
                    onClick={() => {
                      renameCustomExercise(exercise.id, draftName);
                      setEditing(null);
                    }}
                    disabled={!draftName.trim()}
                    className="btn-primary px-3"
                    aria-label="Valider"
                  >
                    <CheckIcon className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setEditing(null)}
                    className="btn-soft px-3"
                    aria-label="Annuler"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{exercise.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {sessions} séance{sessions > 1 ? 's' : ''} · {sets} série
                      {sets > 1 ? 's' : ''}
                      {!exercise.isCustom && ' · catalogue'}
                    </p>
                  </div>
                  {exercise.isCustom && (
                    <button
                      onClick={() => {
                        setDraftName(exercise.name);
                        setEditing(exercise.id);
                        setMerging(null);
                      }}
                      className="btn-soft px-3 py-1.5 text-xs shrink-0"
                    >
                      Renommer
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setMerging(isMerging ? null : exercise.id);
                      setEditing(null);
                    }}
                    className="btn-soft px-3 py-1.5 text-xs shrink-0"
                  >
                    Fusionner
                  </button>
                </div>
              )}

              {isMerging && (
                <div className="mt-2.5 pt-2.5 border-t border-line space-y-2 animate-fade-up">
                  <p className="text-xs text-slate-400">
                    Verser « {exercise.name} » dans un autre exercice. Ses séries y seront
                    déplacées.
                  </p>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const target = e.target.value;
                      if (!target) return;
                      const into = usage.find((u) => u.exercise.id === target)?.exercise;
                      if (
                        into &&
                        window.confirm(
                          `Déplacer toutes les séries de « ${exercise.name} » vers « ${into.name} » ?`
                        )
                      ) {
                        mergeExercises(exercise.id, target);
                      }
                      setMerging(null);
                    }}
                    className="field w-full px-3 py-2.5 text-sm"
                  >
                    <option value="">Choisir la destination...</option>
                    {usage
                      .filter((u) => u.exercise.id !== exercise.id)
                      .map((u) => (
                        <option key={u.exercise.id} value={u.exercise.id}>
                          {u.exercise.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
