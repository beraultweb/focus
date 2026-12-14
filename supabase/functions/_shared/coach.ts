// The coach's words: a catalogue per situation. The tone is « cash, sans gros mots »: direct,
// never an insult, it talks about what is done or not, never about who you are. Situations that
// last (a task dragging on, a habit missed) have two levels: the second insists harder. Notifications and the message of the moment on Today both come from here.
import type { FocusSessionCore, FocusState } from './focus.ts';
import type { CoachSituation } from './reminders.ts';
import { daysWord, missedDays, staleWords, type Level, type Missed } from './nudges.ts';
import { isoWeekday } from './recurrence.ts';
import { isQuiet, type ReminderSettings } from './settings.ts';
import { addDays, formatHour, formatMinutes, zonedDate, zonedInstant, zonedTime } from './time.ts';

export const CATALOG: Record<CoachSituation, readonly string[]> = {
  step1: [
    "C'est pour aujourd'hui, {deadline}. Tu t'y mets ce matin, pas cet après-midi.",
    "Échéance aujourd'hui, {deadline}. Attaque maintenant, tu seras tranquille ce soir.",
    "Aujourd'hui, {deadline}. Pas de « je verrai plus tard » : bloque un créneau ce matin.",
  ],
  step2: [
    "Il reste quelques heures : {deadline}. C'est maintenant qu'il faut s'y mettre.",
    "{deadline}, et ce n'est toujours pas fait. Lance-toi, dix minutes suffisent pour démarrer.",
    'On approche : {deadline}. Lâche le reste et attaque.',
  ],
  step2b: [
    'Plus que deux heures. Pas dans dix minutes : maintenant.',
    "Deux heures avant l'échéance. Tu ranges tout le reste et tu fonces.",
    'Le temps file : {deadline}. Ferme tout et concentre-toi là-dessus.',
  ],
  step3: [
    "Plus qu'une heure. Tu t'y mets maintenant, sans discuter.",
    "Une heure avant l'échéance. Ce n'est pas le moment de commencer autre chose.",
    'Dernière ligne droite : {deadline}. Tout le reste attendra.',
  ],
  step4: [
    "C'est l'heure. Tu la termines ou tu décides quoi en faire, mais tu ne la laisses pas filer.",
    "L'échéance, c'est maintenant. Dernier effort, vas-y.",
    "C'est maintenant. Fais ce que tu peux et coche-la.",
  ],
  lastCall: [
    "Dernier rappel ce soir : c'est à rendre {deadline}. Après, je me tais.",
    "{deadline}, et je ne te relancerai plus ce soir. Si tu la fais ce soir, c'est maintenant.",
    "Je me tais bientôt pour la nuit, et c'est à rendre {deadline}. Finis-la maintenant.",
  ],
  after: [
    "L'échéance est passée. Il n'est pas trop tard pour la finir, même imparfaite. Vas-y.",
    "Toujours pas cochée. Qu'est-ce qui bloque ? Fais la plus petite étape, maintenant.",
    "Elle t'attend encore. Faite vaut mieux que parfaite.",
    "Encore là. Dix minutes maintenant, et tu n'en parles plus.",
  ],
  priority1: [
    "C'est une de tes priorités du jour. Tu commences par elle.",
    "Priorité du jour. Le plus dur, c'est de démarrer : démarre ce matin.",
    "Tu l'as choisie pour aujourd'hui. Alors tu lui donnes un créneau ce matin.",
  ],
  priority2: [
    "Ta priorité n'est toujours pas faite. L'après-midi commence : c'est maintenant.",
    'Mi-journée, et cette priorité attend encore. Vingt minutes dessus, tout de suite.',
    "Tu l'as choisie ce matin. Tiens parole : attaque-la.",
  ],
  priority3: [
    "La journée file et ta priorité n'est pas cochée. Il est encore temps, bouge.",
    "Fin d'après-midi. Si tu ne fais qu'une chose avant ce soir, c'est celle-là.",
    "Dernier rappel aujourd'hui. Tu la fais maintenant, ou tu la replanifies honnêtement.",
  ],
  later: [
    "À rendre {deadline}. Avance un morceau aujourd'hui, pas la veille au soir.",
    "Échéance {deadline}. Un bout aujourd'hui, et tu ne paniques pas à la fin.",
    "{deadline} : ça paraît loin. C'est justement pour ça qu'il faut commencer aujourd'hui.",
  ],
  eve: [
    "{deadline}. Prépare ce qu'il faut ce soir, demain tu démarres direct.",
    "C'est pour demain, {deadline}. Cinq minutes ce soir, et demain rien ne te surprend.",
    "Demain, c'est le jour. Note maintenant par quoi tu commences.",
  ],
  prep: [
    "À préparer aujourd'hui : c'est pour {deadline}.",
    "Pour que ce soit prêt {deadline}, c'est aujourd'hui que ça se passe.",
    "C'est la veille : tu la prépares aujourd'hui, pas demain matin dans l'urgence.",
  ],
  prepLast: [
    "C'est l'heure de la préparer. Maintenant, pas à minuit.",
    "Prépare-la maintenant : c'est pour {deadline}.",
    'Dernier moment pour la préparer ce soir. Allez, au boulot.',
  ],
  simple: [
    "C'est l'heure. Go.",
    "C'est le moment prévu. Tu y vas.",
    "Tu l'avais prévue maintenant. Alors maintenant.",
  ],
  // {title}: the block starting now; {prev}: the block before, still open.
  blockNext: [
    "C'est l'heure de {title}. Et {prev}, c'est fini ?",
    "On passe à {title}. {prev}, tu l'as terminée ?",
    "Place à {title}. {prev}, c'est bouclé ou pas ?",
  ],
  // {end}: the hour the block was planned to end, « 10 h ».
  blockEnd: [
    "{title} devait finir à {end}. C'est fait ?",
    'Fin prévue à {end} pour {title}. Terminée, ou pas ?',
    "Il est {end} passé. {title}, c'est fini ou ça déborde ?",
  ],
  habit: [
    "C'est l'heure de ton habitude. Tu la fais maintenant.",
    'Deux minutes maintenant, et ta série continue.',
    "Ton habitude t'attend. Pas de négociation : tu commences.",
  ],
  routine: [
    "C'est l'heure de ta routine. On y va.",
    "Ta routine commence. Une habitude après l'autre, sans traîner.",
    'Routine maintenant. Lève-toi et enchaîne.',
  ],
  momentDeadline: [
    "« {title} » est à rendre {deadline}. C'est maintenant que ça compte.",
    'Plus beaucoup de temps pour « {title} » : {deadline}. Tu te concentres là-dessus.',
    '« {title} », {deadline}. Ferme le reste et finis-la.',
  ],
  momentPriorityLate: [
    "« {title} » n'est toujours pas faite. L'après-midi, c'est maintenant.",
    'Ta priorité « {title} » attend encore. Vingt minutes dessus, maintenant.',
    "Il reste « {title} ». Si tu ne fais qu'une chose, c'est celle-là.",
  ],
  momentStreak: [
    'Ta série « {title} » est en jeu. Coche-la avant ce soir.',
    'Tu tiens « {title} » depuis plusieurs jours. Tu ne vas pas lâcher ce soir.',
    "« {title} » n'est pas encore cochée aujourd'hui. Ne casse pas ta série.",
  ],
  momentMorning: [
    "Bonjour. Tes priorités t'attendent : commence par la plus dure.",
    'Nouvelle journée. Choisis ta première priorité et attaque.',
    "Ce matin, une priorité avant tout le reste. Pas les messages d'abord.",
  ],
  momentBravo: [
    'Toutes tes priorités sont faites. Là, tu assures.',
    'Priorités du jour : bouclées. Profite du reste de ta journée.',
    "Tu as tenu tes priorités. Le reste, c'est du bonus.",
  ],
  // {title}, {days}: the task, « 9 jours » since it was first planned.
  stale1: [
    '{days} que « {title} » traîne. Arrête de tourner autour : tu la fais maintenant.',
    "« {title} » attend depuis {days}. Tu la fais aujourd'hui, pas demain.",
    '{days} que tu repousses « {title} ». Prends-la en premier.',
    '« {title} », {days} déjà. Dix minutes dessus maintenant, et elle avance enfin.',
  ],
  stale2: [
    "{days} que « {title} » traîne. Ça suffit : c'est la première chose que tu fais aujourd'hui.",
    "« {title} », {days}. Tu la fais aujourd'hui ou tu la supprimes, mais tu arrêtes de la traîner.",
    "{days} de report pour « {title} ». Plus d'excuse : tu t'y mets maintenant.",
  ],
  // {title}, {days}: a task flagged for its postpones, « 3 fois ».
  pushed: [
    'Tu as repoussé « {title} » {days}. Cette fois, tu la fais.',
    "« {title} », repoussée {days}. Arrête de la décaler : fais-la aujourd'hui.",
    "{days} que tu décales « {title} ». Aujourd'hui, tu t'y mets.",
  ],
  // {title}, {days}: the task with no day, « 20 jours » since it was created.
  sleepy: [
    '« {title} » dort sans date depuis {days}. Planifie-la ou supprime-la.',
    '{days} que « {title} » attend un jour. Donne-lui une date cette semaine, ou lâche-la.',
    '« {title} » : {days} sans date. Elle compte encore ? Alors planifie-la.',
  ],
  // {title}: the habit or routine; {days}: « 2 jours », or « 2 fois » when not every day.
  missed1: [
    "« {title} » ratée {days} de suite. Tu lâches déjà ? Reprends aujourd'hui.",
    "{days} de suite sans « {title} ». Une fois aujourd'hui, et ça repart.",
    "« {title} » : {days} de suite sans la faire. Pas de drame, mais aujourd'hui tu la fais.",
  ],
  missed2: [
    "« {title} » ratée {days} de suite. Là, tu la laisses tomber. Aujourd'hui, tu la fais.",
    "{days} de suite sans « {title} ». Soit tu reprends aujourd'hui, soit tu assumes d'arrêter.",
    '« {title} », {days} de suite à la trappe. Fais-la maintenant, même en version courte.',
  ],
  noPriority: [
    "Pas encore de priorité aujourd'hui. Choisis-en une maintenant, sinon la journée va filer.",
    "Aucune priorité pour aujourd'hui. Tu avances sur quoi, concrètement ? Choisis.",
    'Sans priorité, tu vas courir partout. Mets une étoile sur une tâche, maintenant.',
  ],
  nothingDone: [
    'Midi, et rien de coché. Prends la tâche la plus courte et règle-la.',
    'La matinée est passée sans rien cocher. Une petite tâche maintenant, pour lancer la machine.',
    "Rien de fait ce matin. Pas grave, mais l'après-midi commence maintenant.",
  ],
  comeback: [
    "Hier, ça n'a pas suivi. Aujourd'hui, on repart : une priorité, et tu la tiens.",
    'Hier, ça a coincé. Oublie, et commence fort ce matin.',
    "Hier était dur. Aujourd'hui, vise moins, mais fais-le vraiment.",
  ],
  // {title}: the habit; {days}: « 7 jours », « 30 jours », « 100 jours ».
  milestone: [
    "{days} d'affilée pour « {title} ». Là, ça devient une vraie habitude.",
    '« {title} » : {days} sans rater. Respect.',
    '{days} de suite pour « {title} ». Continue comme ça.',
  ],
  // {title}, {dur}: the task and its length; {free}: the time free now; {until}: « 14 h ».
  suggest: [
    'Maintenant : {title} ({dur}). Tu as {free} avant {until}.',
    'Maintenant : {title} ({dur}). Ça tient dans tes {free} avant {until}.',
    'Maintenant : {title} ({dur}). {free} de libre avant {until}, vas-y.',
  ],
  focusStart: [
    "C'est parti. Une seule chose, le reste attend.",
    'Les premières minutes sont les plus dures. Tiens bon.',
    'Le téléphone attendra. Toi, tu avances.',
  ],
  focusHalf: [
    'La moitié est passée. Garde ce rythme.',
    'Mi-parcours. Tu es dedans, ne lâche rien.',
    'La moitié est faite. Ce qui reste est plus court que ce que tu viens de faire.',
  ],
  focusLast: [
    'Plus que quelques minutes. Finis proprement.',
    'Dernière ligne droite. Termine ce que tu as commencé.',
    'Presque fini. Un dernier effort, et tu souffles.',
  ],
  focusPaused: [
    'Petite pause. Ça repart tout seul dans quelques minutes.',
    "Respire, bois un verre d'eau. Le minuteur repart bientôt.",
    'Pause courte, retour rapide. Ne te laisse pas embarquer ailleurs.',
  ],
  focusBreak: [
    'Bien joué. Lève-toi, étire-toi, regarde au loin.',
    "Pause méritée. Loin de l'écran, vraiment.",
    "Tu as tenu jusqu'au bout. Profite de ta pause.",
  ],
  focusOutcome: [
    "C'est fini. Qu'est-ce que tu as fait, concrètement ?",
    "Session terminée. Note ce que tu as avancé avant d'oublier.",
    'Bien joué pour cette session. Un mot sur ce que tu as fait ?',
  ],
  // The end of the focus time, with a break after it, then without one.
  focusEnd: [
    "Session terminée. Qu'as-tu accompli ? Note-le, puis prends ta pause.",
    "C'est fini pour cette session. Dis ce que tu as fait, puis lève-toi un moment.",
    'Temps écoulé. Coche ce que tu as fini, puis pause.',
  ],
  focusEndNoBreak: [
    "Session terminée. Qu'as-tu accompli ? Note-le maintenant.",
    "C'est fini pour cette session. Dis ce que tu as fait.",
    'Temps écoulé. Coche ce que tu as fini.',
  ],
  // {title}: the session's task, or « ta session »; {left}: the focus time left, « 12 min ».
  focusResume: [
    "C'est reparti : {title}, encore {left}.",
    'Pause finie. Retour à {title}, encore {left}.',
    'On reprend : {title}, plus que {left}. Tout de suite.',
  ],
  focusBreakEnd: [
    'La pause est terminée. Une autre session ?',
    "Fin de la pause. On s'y remet ?",
    'Pause finie. Choisis la suite et relance-toi.',
  ],
  reviewEvening: [
    'Deux minutes pour fermer ta journée. Maintenant, pas demain matin.',
    'La journée se termine. Regarde ce que tu as fait et décide du reste.',
    "C'est l'heure du bilan. Tu fermes ta journée proprement.",
  ],
  reviewHigh: [
    'Belle journée. Tu as fait ce que tu avais prévu.',
    "Presque tout est fait. C'est comme ça qu'on avance.",
    'Journée solide. Même rythme demain.',
  ],
  reviewMid: [
    "Une bonne partie est faite. Décide du reste, sans te raconter d'histoires.",
    "Pas tout, mais l'essentiel avance. On ajuste pour demain.",
    'Journée correcte. Choisis honnêtement ce qui passe à demain.',
  ],
  reviewLow: [
    'Journée ratée, ça arrive. Mais demain, allège au lieu de tout reporter.',
    "Presque rien de coché. Qu'est-ce qui a bloqué ? Demain, tu commences petit.",
    "Pas ta journée. Garde l'essentiel pour demain et laisse tomber le reste.",
  ],
  reviewEmpty: [
    "Rien n'était prévu aujourd'hui. Prépare demain pour démarrer fort.",
    'Journée sans tâche prévue. Profites-en pour planifier la suite.',
    'Rien à trier ce soir. Pense à demain.',
  ],
  reviewPlanned: [
    'Demain est prêt. Tu peux décrocher.',
    "C'est planifié. Tu sais par quoi tu commences demain.",
    'Ta journée de demain est en place. Bonne soirée.',
  ],
  projectIdle: [
    '{title} : rien de prévu cette semaine. Tu mets une tâche demain ?',
    "Rien n'avance sur {title} cette semaine. Une tâche demain, et ça repart.",
    '{title} attend. Donne-lui une tâche pour demain.',
  ],
  // {left}: « 1 tâche », « 3 tâches »; {days}: « 1 jour », « 12 jours ».
  projectTarget: [
    '{title} : encore {left} pour {days}. Ça se tient si tu avances.',
    '{title} : {days} avant la date prévue, {left} à faire.',
    'Il reste {left} dans {title}, et {days} devant toi. Pas de temps à perdre.',
  ],
};

/** FNV-1a: a small stable hash, so the same seed always picks the same words. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The coach's sentence for a situation. `seed` fixes the choice (target and day for a
 * notification, the day for Today); `nth` moves to the next variant, so two steps in a row
 * never say the same thing.
 */
export function coachText(
  situation: CoachSituation,
  seed: string,
  nth: number,
  params: {
    deadline?: string;
    title?: string;
    left?: string;
    days?: string;
    prev?: string;
    end?: string;
    dur?: string;
    free?: string;
    until?: string;
  } = {},
): string {
  const variants = CATALOG[situation];
  const text = variants[(hash(seed) + nth) % variants.length]
    .replaceAll('{deadline}', params.deadline ?? '')
    .replaceAll('{title}', params.title ?? '')
    .replaceAll('{left}', params.left ?? '')
    .replaceAll('{days}', params.days ?? '')
    .replaceAll('{prev}', params.prev ?? '')
    .replaceAll('{end}', params.end ?? '')
    .replaceAll('{dur}', params.dur ?? '')
    .replaceAll('{free}', params.free ?? '')
    .replaceAll('{until}', params.until ?? '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface Moment {
  situation: CoachSituation;
  text: string;
  tone: 'calm' | 'insist';
  /** What tapping the message opens: the task or the habit it talks about. */
  target?: { kind: 'task' | 'habit'; id: string };
}

const MILESTONES = [7, 30, 100];
/** Under this share of yesterday's tasks done, the morning starts with a comeback. */
const COMEBACK_SHARE = 0.4;

/** 'HH:MM' plus minutes, kept within the day. */
function plusMinutes(hhmm: string, min: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const t = Math.min(h * 60 + m + min, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** The one message the coach shows on Today right now, or null (spec 6.2 §5.9 order). */
export function coachOfMoment(
  now: Date,
  s: ReminderSettings,
  input: {
    priorities: Array<{ title: string; deadlineAt: string | null; done: boolean }>;
    /** Today's other tasks: one due within 3 hours is the first thing said, like a priority. */
    tasks?: Array<{ title: string; deadlineAt: string | null; done: boolean }>;
    habits: Array<{ id?: string; name: string; streak: number; done: boolean }>;
    stale?: { id: string; title: string; days: number; level: Level; postponed?: number } | null;
    missed?: Missed | null;
    sleepy?: { id: string; title: string; days: number } | null;
    today?: { total: number; done: number };
    yesterday?: { total: number; done: number };
  },
): Moment | null {
  const tz = s.timezone;
  const seed = zonedDate(now, tz);
  const hhmm = zonedTime(now, tz);
  const say = (
    situation: CoachSituation,
    tone: Moment['tone'],
    params: { title?: string; deadline?: string; days?: string } = {},
    target?: Moment['target'],
  ): Moment => ({
    situation,
    tone,
    text: coachText(situation, seed, 0, params),
    ...(target ? { target } : {}),
  });
  const open = input.priorities.filter((p) => !p.done);
  const today = input.today ?? { total: 0, done: 0 };

  const urgent = [...open, ...(input.tasks ?? []).filter((t) => !t.done)].find((p) => {
    if (!p.deadlineAt) return false;
    const left = Date.parse(p.deadlineAt) - now.getTime();
    return left > 0 && left <= 3 * 3_600_000;
  });
  if (urgent) {
    const deadline = `avant ${formatHour(zonedTime(new Date(urgent.deadlineAt!), tz))}`;
    return say('momentDeadline', 'insist', { title: urgent.title, deadline });
  }
  const { stale, missed, sleepy, yesterday } = input;
  if (stale) {
    const words = staleWords(stale.days, stale.level, stale.postponed ?? 0);
    return say(
      words.situation,
      'insist',
      { title: stale.title, days: words.days },
      { kind: 'task', id: stale.id },
    );
  }
  if (missed) {
    return say(
      missed.level === 2 ? 'missed2' : 'missed1',
      'insist',
      { title: missed.name, days: missedDays(missed) },
      missed.kind === 'habit' ? { kind: 'habit', id: missed.id } : undefined,
    );
  }
  if (!input.priorities.length && today.total > 0 && hhmm >= plusMinutes(s.morningTime, 120)) {
    return say('noPriority', 'insist');
  }
  if (open.length && hhmm >= s.afternoonTime) {
    return say('momentPriorityLate', 'insist', { title: open[0].title });
  }
  if (today.total > 0 && today.done === 0 && hhmm >= '12:00') return say('nothingDone', 'insist');
  const streak = input.habits.find((h) => h.streak >= 3 && !h.done);
  if (streak && hhmm >= s.lateAfternoonTime) {
    return say('momentStreak', 'insist', { title: streak.name });
  }
  const milestone = input.habits.find((h) => h.done && MILESTONES.includes(h.streak));
  if (milestone) {
    return say('milestone', 'calm', { title: milestone.name, days: daysWord(milestone.streak) });
  }
  if (sleepy && isoWeekday(seed) === 1) {
    return say(
      'sleepy',
      'insist',
      { title: sleepy.title, days: daysWord(sleepy.days) },
      { kind: 'task', id: sleepy.id },
    );
  }
  if (
    yesterday &&
    yesterday.total > 0 &&
    yesterday.done / yesterday.total < COMEBACK_SHARE &&
    hhmm < s.afternoonTime
  ) {
    return say('comeback', 'insist');
  }
  if (open.length && hhmm < s.afternoonTime) return say('momentMorning', 'calm');
  if (input.priorities.length && !open.length) return say('momentBravo', 'calm');
  return null;
}

/** Under this much free time, the coach suggests nothing. */
const MIN_FREE = 15;
/** A task with no length is counted this long. */
const DEFAULT_TASK_MIN = 30;

/**
 * « Maintenant » : one task that fits in the free time before the next block of today's timeline
 * (or the quiet hours). A stale task first, then a priority, then the longest that fits.
 */
export function nowSuggestion(
  now: Date,
  s: ReminderSettings,
  input: {
    blocks: Array<{ time: string; estimateMin: number | null }>;
    candidates: Array<{
      id: string;
      title: string;
      estimateMin: number | null;
      isPriority: boolean;
      stale: boolean;
    }>;
  },
): { taskId: string; text: string } | null {
  const tz = s.timezone;
  const day = zonedDate(now, tz);
  if (isQuiet(zonedTime(now, tz), s)) return null;
  const t = now.getTime();
  // Until the quiet hours when they start later today, else until midnight.
  const quiet = zonedInstant(day, s.quietStart, tz).getTime();
  const midnight = zonedInstant(addDays(day, 1), '00:00', tz).getTime();
  let until = s.quietStart !== s.quietEnd && quiet > t ? quiet : midnight;
  for (const b of input.blocks) {
    const start = zonedInstant(day, b.time, tz).getTime();
    const end = start + (b.estimateMin ?? DEFAULT_TASK_MIN) * 60_000;
    if (start <= t && t < end) return null;
    if (start > t && start < until) until = start;
  }
  const free = Math.floor((until - t) / 60_000);
  if (free < MIN_FREE) return null;
  const length = (c: { estimateMin: number | null }) => c.estimateMin ?? DEFAULT_TASK_MIN;
  const fits = input.candidates.filter((c) => length(c) <= free);
  const pick =
    fits.find((c) => c.stale) ??
    fits.find((c) => c.isPriority) ??
    fits.reduce<(typeof fits)[number] | undefined>(
      (best, c) => (!best || length(c) > length(best) ? c : best),
      undefined,
    );
  if (!pick) return null;
  return {
    taskId: pick.id,
    text: coachText('suggest', `${day}:${pick.id}`, 0, {
      title: pick.title,
      dur: formatMinutes(length(pick)),
      free: formatMinutes(free),
      until: until === midnight ? 'minuit' : formatHour(zonedTime(new Date(until), tz)),
    }),
  };
}

/** The coach's words on the focus timer: one text per phase, the same for the whole phase. */
export function focusCoach(state: FocusState, s: FocusSessionCore, now: Date): string {
  void now; // the phase in `state` already reflects it
  const total = s.plannedMin * 60;
  let situation: CoachSituation;
  if (state.phase === 'focus') {
    if (state.remainingS <= 300) situation = 'focusLast';
    else if (total - state.remainingS >= total / 2) situation = 'focusHalf';
    else situation = 'focusStart';
  } else if (state.phase === 'paused') situation = 'focusPaused';
  else if (state.phase === 'break') situation = 'focusBreak';
  else situation = 'focusOutcome';
  return coachText(situation, `${s.id}:${situation}`, 0);
}

/** The coach's words at the top of the review: by the share of the day that got done. */
export function reviewCoach(percent: number | null, seed: string): string {
  const situation: CoachSituation =
    percent === null
      ? 'reviewEmpty'
      : percent >= 80
        ? 'reviewHigh'
        : percent < 40
          ? 'reviewLow'
          : 'reviewMid';
  return coachText(situation, seed, 0);
}
