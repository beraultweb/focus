/* @ds-bundle: {"format":4,"namespace":"Encre","components":[{"name":"Button"},{"name":"IconButton"},{"name":"Badge"},{"name":"Chip"},{"name":"SegmentedControl"},{"name":"QuickAdd"},{"name":"SectionHeader"},{"name":"DayProgress"},{"name":"PriorityCard"},{"name":"DeadlineTag"},{"name":"TaskCard"},{"name":"HabitRow"},{"name":"StreakGrid"},{"name":"CoachMessage"},{"name":"FocusTimer"},{"name":"ReviewItem"},{"name":"TabBar"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }
  function omit(p, keys) { var r = Object.assign({}, p); keys.forEach(function (k) { delete r[k]; }); return r; }

  var PATHS = {
    plus: 'M12 5v14M5 12h14',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    x: 'M6 6l12 12M18 6L6 18',
    'chevron-down': 'M6 9l6 6 6-6',
    'chevron-left': 'M15 6l-6 6 6 6',
    'chevron-right': 'M9 6l6 6-6 6',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    menu: 'M5 9h14M5 15h9',
    'arrow-right': 'M5 12h14M13 6l6 6-6 6',
    clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    sun: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
    sunset: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M5.5 10.5l1.5 1.5M18.5 10.5L17 12',
    moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    todo: 'M5 5h14v14H5zM8.5 12l2.5 2.5 4.5-5',
    inbox: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2h4l1-2h5',
    calendar: 'M4 7h16v13H4zM4 11h16M8 4v4M16 4v4',
    repeat: 'M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4',
    focus: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4',
    chart: 'M5 19V11M12 19V5M19 19v-6',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
    star: 'M12 4l2.4 5 5.3.6-3.9 3.6 1 5.3L12 16l-4.8 2.5 1-5.3-3.9-3.6 5.3-.6z',
    play: 'M8 5.5v13l10.5-6.5z',
    pause: 'M8 5v14M16 5v14',
    stop: 'M6.5 6.5h11v11h-11z',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
    drop: 'M12 3.5s-6 6.5-6 10.5a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z',
    book: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 1 2-2h12v3H7',
    run: 'M13 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8 21l3-6 3 2v5M7 12l3-3 4 1 2 3 3 1',
    laptop: 'M5 6h14v10H5zM3 19h18',
    'arrow-forward': 'M5 12h12M13 7l5 5-5 5',
    'calendar-edit': 'M4 7h16v13H4zM4 11h16M8 4v4M16 4v4M10 16h4',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'
  };

  function Icon(props) {
    var name = props.name;
    if (name && typeof name !== 'string') return name;
    var d = PATHS[name] || PATHS.plus;
    var filled = name === 'play' || name === 'stop';
    return h('svg', { className: cx('en-ico', props.className), viewBox: '0 0 24 24', fill: filled ? 'currentColor' : 'none', stroke: 'currentColor',
      strokeWidth: name === 'more' ? 3.5 : (name === 'pause' ? 2.6 : 1.8), strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      h('path', { d: d }));
  }

  function Button(p) {
    var variant = p.variant || 'primary', size = p.size || 'md';
    return h('button', Object.assign({ type: 'button' }, omit(p, ['variant', 'size', 'block', 'icon', 'className']), {
      className: cx('en-btn', 'en-btn-' + variant, size === 'lg' && 'en-btn-lg', p.block && 'en-btn-block', p.className)
    }), p.icon ? h(Icon, { name: p.icon }) : null, p.children);
  }

  function IconButton(p) {
    var tone = p.tone || 'float';
    return h('button', Object.assign({ type: 'button', 'aria-label': p.label, title: p.label }, omit(p, ['tone', 'icon', 'label', 'className']), {
      className: cx('en-iconbtn', tone === 'ink' && 'en-iconbtn-ink', tone === 'soft' && 'en-iconbtn-sm', p.className)
    }), h(Icon, { name: p.icon || 'plus' }));
  }

  function Badge(p) {
    return h('span', { className: cx('en-badge', 'en-badge-' + (p.tone || 'accent'), p.className) }, p.children);
  }

  function Chip(p) {
    return h('button', Object.assign({ type: 'button', 'aria-pressed': p.selected ? 'true' : 'false' }, omit(p, ['icon', 'selected', 'className']), {
      className: cx('en-chip', p.className)
    }), p.icon ? h(Icon, { name: p.icon }) : null, p.children);
  }

  function SegmentedControl(p) {
    return h('div', { role: 'radiogroup', 'aria-label': p.label, className: cx('en-seg', p.block && 'en-seg-block', p.className) },
      (p.options || []).map(function (o) {
        var v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label;
        return h('button', { key: v, type: 'button', role: 'radio', 'aria-checked': v === p.value ? 'true' : 'false',
          onClick: function () { if (p.onChange) p.onChange(v); } }, l);
      }));
  }

  function QuickAdd(p) {
    var s = React.useState(''), text = s[0], setText = s[1];
    var pr = React.useState(false), prio = pr[0], setPrio = pr[1];
    function submit(e) {
      if (e) e.preventDefault();
      var t = text.trim(); if (!t) return;
      if (p.onAdd) p.onAdd({ title: t, priority: prio });
      setText(''); setPrio(false);
    }
    return h('form', { className: cx('en-quick', p.className), onSubmit: submit },
      h('input', { value: text, onChange: function (e) { setText(e.target.value); }, placeholder: p.placeholder || 'Ajouter une tâche…',
        'aria-label': 'Nouvelle tâche', enterKeyHint: 'done', autoFocus: p.autoFocus }),
      p.allowPriority === false ? null : h('button', { type: 'button', className: 'en-quick-star', 'aria-pressed': prio ? 'true' : 'false',
        'aria-label': 'Prioritaire', title: 'Prioritaire', onClick: function () { setPrio(!prio); } }, h(Icon, { name: 'star' })),
      h('button', { type: 'submit', className: 'en-iconbtn en-iconbtn-ink', 'aria-label': 'Ajouter', disabled: !text.trim() }, h(Icon, { name: 'arrow-right' })));
  }

  function SectionHeader(p) {
    var expanded = p.expanded !== false;
    var label = p.label + (p.count != null ? ' (' + p.count + ')' : '');
    return h('div', { className: cx('en-section', p.tone === 'accent' && 'en-section-accent', p.className) },
      h('button', { type: 'button', className: 'en-section-toggle', 'aria-expanded': expanded ? 'true' : 'false', onClick: p.onToggle },
        p.icon ? h(Icon, { name: p.icon }) : null, label, h(Icon, { name: 'chevron-down', className: 'en-chev' })),
      p.onAdd ? h('button', { type: 'button', className: 'en-section-add', 'aria-label': 'Ajouter dans ' + p.label, onClick: p.onAdd }, h(Icon, { name: 'plus' })) : null);
  }

  function DayProgress(p) {
    var total = p.total || 0, done = Math.min(p.done || 0, total);
    var pct = total ? Math.round((done / total) * 100) : 0;
    return h('div', { className: cx('en-dayprog', p.className) },
      h('div', { className: 'en-dayprog-top' },
        h('span', { className: 'en-dayprog-pct' }, pct + ' %'),
        h('span', { className: 'en-dayprog-meta' }, done + ' / ' + total + (p.suffix ? ' ' + p.suffix : ' fait'))),
      h('div', { className: 'en-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': p.label || 'Journée accomplie' },
        h('i', { style: { width: pct + '%' } })));
  }

  var DEADLINE_WORD = { late: 'En retard', now: 'Maintenant' };
  function DeadlineTag(p) {
    var level = p.level || 'calm';
    var word = DEADLINE_WORD[level];
    return h('span', { className: cx('en-deadline', 'en-deadline-' + level, p.className) },
      h(Icon, { name: 'clock' }), word && !p.children ? word : (word ? word + ' · ' : ''), p.children);
  }

  function Check(p) {
    return h('button', { type: 'button', role: 'checkbox', 'aria-checked': p.done ? 'true' : 'false', 'aria-label': (p.done ? 'Décocher : ' : 'Fait : ') + p.title,
      className: 'en-check', onClick: p.onToggle }, p.done ? h(Icon, { name: 'check' }) : null);
  }

  function PriorityCard(p) {
    if (p.empty) {
      return h('button', { type: 'button', className: cx('en-prio', 'en-prio-empty', p.className), onClick: p.onPick },
        h('span', { className: 'en-prio-num', 'aria-hidden': true }, p.rank),
        h('span', { className: 'en-prio-body' }, h('span', null, p.title || 'Choisir une priorité')));
    }
    return h('div', { className: cx('en-prio', p.done && 'en-prio-done', p.className) },
      h('span', { className: 'en-prio-num', 'aria-label': 'Priorité ' + p.rank }, p.rank),
      h('div', { className: 'en-prio-body' },
        h('p', { className: 'en-prio-title' }, p.title),
        p.deadline ? h(DeadlineTag, { level: p.done ? 'calm' : (p.deadlineLevel || 'calm') }, p.deadline) : null),
      h(Check, { done: p.done, title: p.title, onToggle: p.onToggle }));
  }

  function TaskCard(p) {
    var done = !!p.done, sub = p.subtasks;
    var pct = sub && sub.total ? Math.round((sub.done / sub.total) * 100) : 0;
    return h('div', { className: cx('en-task', p.tint === 'accent' && 'en-task-accent', done && 'en-task-done', p.className) },
      h('div', { className: 'en-task-disc', 'aria-hidden': true }, h(Icon, { name: p.icon || 'todo' })),
      h('div', { className: 'en-task-body' },
        h('p', { className: 'en-task-title' }, p.title),
        h('div', { className: 'en-task-meta' },
          p.duration ? h('span', null, p.duration) : null,
          p.deadline ? h(DeadlineTag, { level: done ? 'calm' : (p.deadlineLevel || 'calm') }, p.deadline) : null,
          p.repeat ? h('span', { 'aria-label': 'Récurrente' }, h(Icon, { name: 'repeat', className: 'en-ico-xs' })) : null,
          sub ? h('span', { className: 'en-progress', role: 'progressbar', 'aria-valuenow': sub.done, 'aria-valuemax': sub.total, 'aria-label': 'Étapes' }, h('i', { style: { width: pct + '%' } })) : null,
          sub ? h('span', null, sub.done + '/' + sub.total) : null)),
      h(Check, { done: done, title: p.title, onToggle: p.onToggle }));
  }

  function HabitRow(p) {
    var week = p.week || [];
    var streak = p.streak || 0;
    return h('div', { className: cx('en-habit', p.done && 'en-habit-done', p.className) },
      h('div', { className: 'en-task-disc', 'aria-hidden': true }, h(Icon, { name: p.icon || 'repeat' })),
      h('div', { className: 'en-habit-body' },
        h('p', { className: 'en-habit-title' }, p.title),
        h('div', { className: 'en-habit-meta' },
          h('span', { className: cx('en-streak', !streak && 'en-streak-zero') }, streak ? 'Série ' + streak + ' j' : 'Pas de série'),
          week.length ? h('span', { className: 'en-week', 'aria-label': '7 derniers jours' }, week.map(function (w, i) {
            return h('i', { key: i, className: w === 1 || w === true ? 'on' : (w === null ? 'off' : '') });
          })) : null,
          p.time ? h('span', null, p.time) : null)),
      h(Check, { done: p.done, title: p.title, onToggle: p.onToggle }));
  }

  function StreakGrid(p) {
    var days = p.days || [];
    return h('div', { className: p.className },
      h('div', { className: 'en-grid', role: 'img', 'aria-label': p.label || 'Historique de l\'habitude' },
        days.map(function (d, i) {
          var st = typeof d === 'object' && d ? d.state : d;
          var today = typeof d === 'object' && d && d.today;
          return h('i', { key: i, className: cx(st === 'done' && 'done', st === 'skip' && 'skip', today && 'today') });
        })),
      p.legend === false ? null : h('div', { className: 'en-grid-legend' },
        h('span', null, h('i', { style: { background: 'var(--ink)' } }), 'Fait'),
        h('span', null, h('i', { style: { background: 'var(--surface-200)' } }), 'Manqué'),
        h('span', null, h('i', { style: { boxShadow: 'inset 0 0 0 1px var(--line)' } }), 'Non prévu')));
  }

  function CoachMessage(p) {
    var tone = p.tone || 'calm';
    return h('div', { className: cx('en-coach', tone === 'insist' && 'en-coach-insist', p.className), role: 'status' },
      h('span', { className: 'en-coach-mark', 'aria-hidden': true }),
      h('div', { className: 'en-coach-body' },
        h('p', { className: 'en-coach-who' }, p.from || 'Coach'),
        h('p', { className: 'en-coach-text' }, p.children),
        p.actions && p.actions.length ? h('div', { className: 'en-coach-actions' }, p.actions.map(function (a, i) {
          return h(Button, { key: i, variant: i === 0 ? 'primary' : 'ghost', onClick: a.onClick }, a.label);
        })) : null));
  }

  function fmt(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r; }
  function FocusTimer(p) {
    var total = p.total || 1500, left = p.remaining != null ? p.remaining : total;
    var R = 116, C = 2 * Math.PI * R, frac = Math.max(0, Math.min(1, left / total));
    return h('section', { className: cx('en-focus', p.className), 'aria-label': 'Session focus' },
      h('p', { className: 'en-focus-phase' }, p.phase || 'Focus'),
      h('div', { className: 'en-focus-ring' },
        h('svg', { viewBox: '0 0 248 248', 'aria-hidden': true },
          h('circle', { className: 'trk', cx: 124, cy: 124, r: R, fill: 'none', strokeWidth: 6 }),
          h('circle', { className: 'val', cx: 124, cy: 124, r: R, fill: 'none', strokeWidth: 6, strokeLinecap: 'round', strokeDasharray: C, strokeDashoffset: C * (1 - frac) })),
        h('span', { className: 'en-focus-time', role: 'timer', 'aria-live': 'off' }, fmt(left))),
      h('div', null,
        h('p', { className: 'en-focus-task' }, p.task),
        p.sub ? h('p', { className: 'en-focus-sub' }, p.sub) : null),
      h('div', { className: 'en-focus-ctrl' },
        h(IconButton, { label: 'Arrêter', icon: 'stop', onClick: p.onStop }),
        h(IconButton, { label: p.running ? 'Pause' : 'Reprendre', icon: p.running ? 'pause' : 'play', className: 'en-iconbtn-main', onClick: p.onToggle })));
  }

  var REVIEW = [
    { v: 'postpone', label: 'Reporter', icon: 'arrow-forward', hint: 'Demain' },
    { v: 'reschedule', label: 'Replanifier', icon: 'calendar-edit', hint: 'Autre date' },
    { v: 'drop', label: 'Abandonner', icon: 'trash', hint: 'Retirée' }
  ];
  function ReviewItem(p) {
    return h('div', { className: cx('en-review', p.className) },
      h('div', { className: 'en-review-head' },
        h('p', { className: 'en-review-title' }, p.title),
        p.priority ? h(Badge, { tone: 'neutral' }, 'Priorité') : null),
      h('div', { className: 'en-review-actions', role: 'group', 'aria-label': 'Que faire de « ' + p.title + ' » ?' },
        REVIEW.map(function (r) {
          return h('button', { key: r.v, type: 'button', className: r.v === 'drop' ? 'en-drop' : undefined, 'aria-pressed': p.decision === r.v ? 'true' : 'false',
            onClick: function () { if (p.onDecide) p.onDecide(r.v); } }, h(Icon, { name: r.icon }), r.label);
        })),
      p.note ? h('span', { className: 'en-review-decided' }, p.note) : null);
  }

  function TabBar(p) {
    return h('nav', { className: cx('en-tabbar', p.className), 'aria-label': p.label || 'Navigation' },
      (p.items || []).map(function (it) {
        var active = it.id === p.active;
        return h('button', { key: it.id, type: 'button', className: 'en-tab', 'aria-current': active ? 'page' : undefined,
          onClick: function () { if (p.onChange) p.onChange(it.id); } },
          h(Icon, { name: it.icon }), it.label, it.dot ? h('span', { className: 'en-tab-dot', 'aria-label': 'Nouveau' }) : null);
      }));
  }

  window.Encre = Object.assign(window.Encre || {}, {
    Icon: Icon, Button: Button, IconButton: IconButton, Badge: Badge, Chip: Chip, SegmentedControl: SegmentedControl, QuickAdd: QuickAdd,
    SectionHeader: SectionHeader, DayProgress: DayProgress, PriorityCard: PriorityCard, DeadlineTag: DeadlineTag, TaskCard: TaskCard,
    HabitRow: HabitRow, StreakGrid: StreakGrid, CoachMessage: CoachMessage, FocusTimer: FocusTimer, ReviewItem: ReviewItem, TabBar: TabBar
  });
})();
