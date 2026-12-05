import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import type { Task } from '../data/types';
import { IconButton, TabBar, type TabItem } from '../ui/encre';
import { AddTaskSheet } from './AddTaskSheet';
import { InboxScreen } from './InboxScreen';
import { SyncBadge } from './SyncBadge';
import { TaskSheet } from './TaskSheet';
import { TodayScreen } from './TodayScreen';

type Tab = 'today' | 'inbox' | 'habits' | 'focus' | 'review';

const TABS: TabItem[] = [
  { id: 'today', label: "Aujourd'hui", icon: 'calendar' },
  { id: 'inbox', label: 'Boîte', icon: 'inbox' },
  { id: 'habits', label: 'Habitudes', icon: 'repeat' },
  { id: 'focus', label: 'Focus', icon: 'focus' },
  { id: 'review', label: 'Bilan', icon: 'chart' },
];

export function Shell() {
  const [tab, setTab] = useState<Tab>('today');
  const [adding, setAdding] = useState(false);
  const [opened, setOpened] = useState<Task | null>(null);
  // The sheet opens at once with the tapped task, then follows it live (closes if deleted elsewhere).
  const live = useLiveQuery(() => (opened ? db.tasks.get(opened.id) : undefined), [opened?.id]);
  const openTask = opened ? (live ?? opened) : null;
  const onOpen = (t: Task) => setOpened(t);
  const canAdd = tab === 'today' || tab === 'inbox';

  return (
    <div className="en-screen app-shell">
      <div className="en-screen-head">
        <SyncBadge />
        {canAdd ? (
          <IconButton label="Ajouter une tâche" icon="plus" onClick={() => setAdding(true)} />
        ) : null}
      </div>
      {tab === 'today' ? <TodayScreen onOpen={onOpen} /> : null}
      {tab === 'inbox' ? <InboxScreen onOpen={onOpen} /> : null}
      {!canAdd ? <p className="app-empty">Arrive bientôt.</p> : null}
      <div className="app-tabbar">
        <TabBar items={TABS} active={tab} onChange={(id) => setTab(id as Tab)} />
      </div>
      {adding ? (
        <AddTaskSheet
          initial={tab === 'inbox' ? 'someday' : 'today'}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {openTask && !openTask.deletedAt ? (
        <TaskSheet key={openTask.id} task={openTask} onClose={() => setOpened(null)} />
      ) : null}
    </div>
  );
}
