import { useState } from 'react';
import { deleteRoutine, moveRoutine, renameRoutine, useRoutine } from '../data/habits';
import type { Routine } from '../data/types';
import { Button } from '../ui/encre';
import { Sheet } from './Sheet';

/** Rename, reorder or delete a routine (its habits stay). */
export function RoutineSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const routine = useRoutine(id);
  if (!routine || routine.deletedAt) return null;
  return <RoutineForm routine={routine} onClose={onClose} />;
}

function RoutineForm({ routine, onClose }: { routine: Routine; onClose: () => void }) {
  const [name, setName] = useState(routine.name);
  return (
    <Sheet label={routine.name} onClose={onClose}>
      <input
        className="app-input app-title-input"
        aria-label="Nom de la routine"
        value={name}
        maxLength={200}
        onChange={(e) => {
          setName(e.target.value);
          void renameRoutine(routine.id, e.target.value);
        }}
      />
      <div className="app-row">
        <Button variant="secondary" onClick={() => void moveRoutine(routine.id, -1)}>
          Monter
        </Button>
        <Button variant="secondary" onClick={() => void moveRoutine(routine.id, 1)}>
          Descendre
        </Button>
      </div>
      <p className="app-muted">Supprimer la routine garde ses habitudes, sans routine.</p>
      <Button
        variant="danger"
        icon="trash"
        onClick={async () => {
          await deleteRoutine(routine.id);
          onClose();
        }}
      >
        Supprimer la routine
      </Button>
    </Sheet>
  );
}
