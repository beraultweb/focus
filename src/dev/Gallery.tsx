import { useState } from 'react';
import {
  Badge,
  Button,
  Chip,
  CoachMessage,
  DayProgress,
  DeadlineTag,
  FocusTimer,
  HabitRow,
  IconButton,
  PriorityCard,
  QuickAdd,
  ReviewItem,
  SectionHeader,
  SegmentedControl,
  StreakGrid,
  TabBar,
  TaskCard,
  type ReviewDecision,
} from '../ui/encre';
import { applyTheme } from '../ui/theme';

/** Visual check of every Encre component. Open the app with ?gallery. */
export function Gallery() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const [done, setDone] = useState<Record<string, boolean>>({ p2: true, t2: true, h1: true });
  const [preset, setPreset] = useState('25 / 5');
  const [decision, setDecision] = useState<ReviewDecision | undefined>();
  const t = (k: string) => () => setDone((d) => ({ ...d, [k]: !d[k] }));
  const days = Array.from({ length: 70 }, (_, i) =>
    i === 69
      ? { state: 'done' as const, today: true }
      : i % 7 === 6
        ? ('skip' as const)
        : i % 5 === 0
          ? ('missed' as const)
          : ('done' as const),
  );

  return (
    <div className="en-screen">
      <div className="en-screen-head">
        <IconButton label="Menu" icon="menu" />
        <Button
          variant="secondary"
          onClick={() => {
            applyTheme(dark ? 'light' : 'dark');
            setDark(!dark);
          }}
        >
          {dark ? 'Thème clair' : 'Thème sombre'}
        </Button>
      </div>
      <div className="en-screen-day">
        <h1>Jeudi</h1>
        <p>3 décembre</p>
      </div>
      <DayProgress done={Object.values(done).filter(Boolean).length} total={6} />
      <h2 className="en-block-title">Priorités</h2>
      <div className="en-stack-3">
        <PriorityCard
          rank={1}
          title="Envoyer le rapport à Solubat"
          deadline="avant 14 h"
          deadlineLevel="soon"
          done={done.p1}
          onToggle={t('p1')}
        />
        <PriorityCard
          rank={2}
          title="Réviser le partiel de réseaux"
          done={done.p2}
          onToggle={t('p2')}
        />
        <PriorityCard rank={3} empty />
      </div>
      <CoachMessage tone="insist" actions={[{ label: 'Lancer 25 min' }, { label: 'Plus tard' }]}>
        Le rapport est pour 14 h. Un premier jet maintenant, et l'après-midi est libre.
      </CoachMessage>
      <SectionHeader label="Après-midi" count={2} icon="sun" tone="accent" onAdd={() => {}} />
      <div className="en-stack">
        <TaskCard
          title="Répondre aux mails"
          duration="15 min"
          done={done.t1}
          onToggle={t('t1')}
          tint="accent"
        />
        <TaskCard
          title="Appeler le garage"
          duration="5 min"
          done={done.t2}
          onToggle={t('t2')}
          repeat
          subtasks={{ done: 1, total: 3 }}
        />
      </div>
      <div className="en-row" style={{ padding: 0 }}>
        <DeadlineTag level="calm">avant 18 h</DeadlineTag>
        <DeadlineTag level="soon">avant 14 h</DeadlineTag>
        <DeadlineTag level="now">avant 14 h</DeadlineTag>
        <DeadlineTag level="late">14 h</DeadlineTag>
      </div>
      <SectionHeader label="Habitudes" count={2} icon="repeat" />
      <div className="en-stack">
        <HabitRow
          title="Lire 20 pages"
          icon="book"
          streak={12}
          week={[1, 1, 1, 1, 1, 1, 0]}
          done={done.h1}
          onToggle={t('h1')}
        />
        <HabitRow
          title="Courir"
          icon="run"
          week={[1, null, 1, null, 1, null, 0]}
          done={done.h2}
          onToggle={t('h2')}
          time="18 h"
        />
      </div>
      <StreakGrid days={days} />
      <QuickAdd />
      <div className="en-row" style={{ padding: 0 }}>
        <Chip icon="sun" selected>
          Aujourd'hui
        </Chip>
        <Chip icon="moon">Ce soir</Chip>
        <Chip icon="calendar">Demain</Chip>
        <Chip icon="inbox">Un jour</Chip>
      </div>
      <SegmentedControl
        label="Durée"
        options={['25 / 5', '50 / 10', '90 / 15']}
        value={preset}
        onChange={setPreset}
        block
      />
      <div className="en-row" style={{ padding: 0 }}>
        <Button>Primaire</Button>
        <Button variant="secondary">Secondaire</Button>
        <Button variant="accent" icon="plus">
          Ajouter
        </Button>
        <Button variant="ghost">Plus tard</Button>
        <Button variant="danger">Abandonner</Button>
        <Badge>Record</Badge>
        <Badge tone="ink">Priorité</Badge>
        <Badge tone="neutral">2 / 3</Badge>
      </div>
      <ReviewItem
        title="Réviser le partiel"
        priority
        decision={decision}
        onDecide={setDecision}
        note={decision ? 'Décidé' : 'À décider'}
      />
      <FocusTimer
        total={1500}
        remaining={1122}
        running
        task="Envoyer le rapport à Solubat"
        phase="Focus · 1 / 4"
        sub="Mode Concentration activé"
      />
      <Button size="lg" block>
        Planifier demain
      </Button>
      <TabBar
        active="today"
        items={[
          { id: 'today', label: "Aujourd'hui", icon: 'calendar' },
          { id: 'projects', label: 'Projets', icon: 'book' },
          { id: 'habits', label: 'Habitudes', icon: 'repeat' },
          { id: 'focus', label: 'Focus', icon: 'focus' },
          { id: 'review', label: 'Bilan', icon: 'chart', dot: true },
        ]}
      />
    </div>
  );
}
