import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { focusState } from '../../supabase/functions/_shared/focus.ts';
import { db } from '../data/db';
import { currentFocus } from '../data/focus';
import { ensureOccurrences } from '../data/recurrence';
import { localDate } from '../lib/dates';
import { useOpenLinks } from '../push/openLinks';
import type { Task } from '../data/types';
import { IconButton, TabBar, type TabItem } from '../ui/encre';
import { AddTaskSheet } from './AddTaskSheet';
import { CheckSheet } from './CheckSheet';
import { FocusScreen } from './FocusScreen';
import { AddHabitSheet, HabitSheet } from './HabitSheet';
import { HabitsScreen } from './HabitsScreen';
import { RoutineSheet } from './RoutineSheet';
import { SettingsSheet } from './SettingsSheet';
import { ProjectScreen } from './ProjectScreen';
import { ProjectsScreen } from './ProjectsScreen';
import { ReviewScreen } from './ReviewScreen';
import { SyncBadge } from './SyncBadge';
import { TaskSheet } from './TaskSheet';
import { TodayScreen } from './TodayScreen';

type Tab = 'today' | 'projects' | 'habits' | 'focus' | 'review';

const TABS: TabItem[] = [
  { id: 'today', label: "Aujourd'hui", icon: 'calendar' },
  { id: 'projects', label: 'Projets', icon: 'book' },
  { id: 'habits', label: 'Habitudes', icon: 'repeat' },
  { id: 'focus', label: 'Focus', icon: 'focus' },
  { id: 'review', label: 'Bilan', icon: 'chart' },
];

export function Shell() {
  const [tab, setTabState] = useState<Tab>('today');
  // The project whose page is open in the Projets tab; changing tab goes back to the list.
  const [projectId, setProjectId] = useState<string | null>(null);
  const setTab = (next: Tab) => {
    setTabState(next);
    setProjectId(null);
  };
  // The add sheet; `at` when a slot of the timeline was tapped.
  const [adding, setAdding] = useState<false | { at?: { date: string; time: string } }>(false);
  const [opened, setOpened] = useState<Task | null>(null);
  // The sheet opens at once with the tapped task, then follows it live (closes if deleted elsewhere).
  const live = useLiveQuery(() => (opened ? db.tasks.get(opened.id) : undefined), [opened?.id]);
  const openTask = opened ? (live ?? opened) : null;
  const onOpen = (t: Task) => setOpened(t);
  const [addingHabit, setAddingHabit] = useState<{ routineId: string | null } | null>(null);
  const [habitId, setHabitId] = useState<string | null>(null);
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  // « Où en est cette tâche ? »: a late block, or a notification at the start of the next one.
  const [checkId, setCheckId] = useState<string | null>(null);
  const closeCheck = useCallback(() => setCheckId(null), []);
  // The task to select when Focus opens from Today; a new value starts a fresh Focus screen.
  const [focusFrom, setFocusFrom] = useState<{ taskId: string | null; n: number }>({
    taskId: null,
    n: 0,
  });
  const openFocus = (taskId?: string) => {
    setFocusFrom((f) => ({ taskId: taskId ?? null, n: f.n + 1 }));
    setTab('focus');
  };
  const closeProject = useCallback(() => setProjectId(null), []);
  const canAdd = tab === 'today' || tab === 'projects' || tab === 'habits';
  /** A notification's task may not be on the device yet (today's occurrence, a pull in progress). */
  const [linkMissing, setLinkMissing] = useState(false);
  async function openLinkedTask(id: string) {
    await ensureOccurrences(localDate());
    for (let i = 0; i < 10; i++) {
      const t = await db.tasks.get(id);
      if (t) {
        setOpened(t);
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    // Still not here after 5 s (offline, or deleted elsewhere): say so instead of nothing.
    setLinkMissing(true);
    setTimeout(() => setLinkMissing(false), 6000);
  }
  // A session whose focus time ended while the app was closed asks « Qu'as-tu accompli ? » at once.
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const now = new Date();
      const current = currentFocus(await db.focusSessions.toArray(), now);
      if (current && focusState(current, now).needsOutcome) setTab('focus');
    };
    void check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  useOpenLinks(
    (id) => void openLinkedTask(id),
    (id) => setHabitId(id),
    () => openFocus(),
    () => setTab('review'),
    (id) => {
      void ensureOccurrences(localDate());
      setCheckId(id);
    },
  );

  return (
    <div className="en-screen app-shell">
      <div className="en-screen-head">
        <SyncBadge />
        <div className="app-head-actions">
          <IconButton label="Réglages" icon="menu" tone="soft" onClick={() => setSettings(true)} />
          {tab === 'habits' ? (
            <IconButton
              label="Ajouter une habitude"
              icon="plus"
              onClick={() => setAddingHabit({ routineId: null })}
            />
          ) : canAdd ? (
            <IconButton label="Ajouter une tâche" icon="plus" onClick={() => setAdding({})} />
          ) : null}
        </div>
      </div>
      {linkMissing ? (
        <p className="app-muted" role="status">
          Cette tâche n'est pas sur cet appareil.
        </p>
      ) : null}
      {tab === 'today' ? (
        <TodayScreen
          onOpen={onOpen}
          onOpenHabit={setHabitId}
          onFocus={openFocus}
          onReview={() => setTab('review')}
          onAddAt={(date, time) => setAdding({ at: { date, time } })}
          onCheck={(t) => setCheckId(t.id)}
        />
      ) : null}
      {tab === 'projects' && projectId ? (
        <ProjectScreen id={projectId} onOpen={onOpen} onBack={closeProject} />
      ) : null}
      {tab === 'projects' && !projectId ? (
        <ProjectsScreen onOpen={onOpen} onOpenProject={setProjectId} />
      ) : null}
      {tab === 'habits' ? (
        <HabitsScreen
          onAdd={(id) => setAddingHabit({ routineId: id })}
          onOpenHabit={setHabitId}
          onOpenRoutine={setRoutineId}
        />
      ) : null}
      {tab === 'focus' ? <FocusScreen key={focusFrom.n} preselect={focusFrom.taskId} /> : null}
      {tab === 'review' ? <ReviewScreen /> : null}
      <div className="app-tabbar">
        <TabBar items={TABS} active={tab} onChange={(id) => setTab(id as Tab)} />
      </div>
      {adding ? (
        <AddTaskSheet
          initial={tab === 'projects' ? 'someday' : 'today'}
          projectId={tab === 'projects' ? projectId : null}
          at={adding.at}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {addingHabit ? (
        <AddHabitSheet
          routineId={addingHabit.routineId}
          onCreated={(h) => {
            setAddingHabit(null);
            setHabitId(h.id);
          }}
          onClose={() => setAddingHabit(null)}
        />
      ) : null}
      {habitId ? <HabitSheet key={habitId} id={habitId} onClose={() => setHabitId(null)} /> : null}
      {routineId ? (
        <RoutineSheet key={routineId} id={routineId} onClose={() => setRoutineId(null)} />
      ) : null}
      {settings ? <SettingsSheet onClose={() => setSettings(false)} /> : null}
      {checkId ? <CheckSheet key={checkId} taskId={checkId} onClose={closeCheck} /> : null}
      {openTask && !openTask.deletedAt ? (
        <TaskSheet key={openTask.id} task={openTask} onClose={() => setOpened(null)} />
      ) : null}
    </div>
  );
}
