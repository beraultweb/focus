import { CATALOG, coachText } from '../../supabase/functions/_shared/coach.ts';
import type { Project, Task } from '../data/types';
import { projectCoach } from './projectCoach';

const NEXT = '2026-12-10';

const project = (over: Partial<Project>): Project => ({
  id: crypto.randomUUID(),
  userId: null,
  name: 'Agence IA',
  targetDate: null,
  position: 1,
  status: 'active',
  createdAt: '',
  updatedAt: null,
  clientUpdatedAt: '',
  deletedAt: null,
  ...over,
});

const task = (over: Partial<Task>): Task => ({
  id: crypto.randomUUID(),
  userId: null,
  title: 't',
  note: null,
  date: null,
  time: null,
  deadlineAt: null,
  needsPrep: false,
  isPriority: false,
  estimateMin: null,
  status: 'open',
  doneAt: null,
  position: 0,
  recurrence: null,
  templateId: null,
  postponedCount: 0,
  projectId: null,
  projectPosition: 1,
  weekOf: null,
  evening: false,
  plannedOn: null,
  createdAt: '',
  updatedAt: null,
  clientUpdatedAt: '',
  deletedAt: null,
  ...over,
});

test('a project with nothing planned this week is pointed out first', () => {
  const p = project({ name: 'Agence IA', targetDate: '2027-01-31' });
  const tasks = [task({ projectId: p.id }), task({ projectId: p.id, date: '2026-12-17' })];
  expect(projectCoach([p], tasks, NEXT, 's')).toBe(
    coachText('projectIdle', 's', 0, { title: 'Agence IA' }),
  );
});

test('otherwise a target date says what is left and how many days', () => {
  const p = project({ name: 'Mémoire', targetDate: '2026-12-22' });
  const tasks = [
    task({ projectId: p.id, date: '2026-12-16' }),
    task({ projectId: p.id }),
    task({ projectId: p.id, status: 'done' }),
  ];
  expect(projectCoach([p], tasks, NEXT, 's')).toBe(
    coachText('projectTarget', 's', 0, { title: 'Mémoire', left: '2 tâches', days: '12 jours' }),
  );
  const one = [task({ projectId: p.id, date: NEXT })];
  const tomorrowTarget = project({ id: p.id, name: 'Mémoire', targetDate: '2026-12-11' });
  expect(projectCoach([tomorrowTarget], one, NEXT, 's')).toBe(
    coachText('projectTarget', 's', 0, { title: 'Mémoire', left: '1 tâche', days: '1 jour' }),
  );
});

test('nothing to say for closed projects, finished ones or a passed target', () => {
  const done = project({ status: 'done' });
  const empty = project({ targetDate: '2027-01-31' });
  const late = project({ targetDate: '2026-12-01' });
  const tasks = [
    task({ projectId: done.id }),
    task({ projectId: empty.id, status: 'done' }),
    task({ projectId: late.id, date: NEXT }),
  ];
  expect(projectCoach([done, empty, late], tasks, NEXT, 's')).toBeNull();
  expect(CATALOG.projectTarget.length).toBeGreaterThanOrEqual(3);
});
