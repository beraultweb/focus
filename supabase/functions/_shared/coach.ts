// The coach's words: a catalogue per situation, in the Encre tone (demanding but kind, never
// guilt). Notifications and the message of the moment on Today both come from here.
import type { FocusSessionCore, FocusState } from './focus.ts';
import type { CoachSituation } from './reminders.ts';
import type { ReminderSettings } from './settings.ts';
import { formatHour, zonedDate, zonedTime } from './time.ts';

export const CATALOG: Record<CoachSituation, readonly string[]> = {
  step1: [
    "C'est pour aujourd'hui, {deadline}. Un premier pas ce matin et le reste suivra.",
    "Échéance aujourd'hui, {deadline}. Commence par la partie la plus simple.",
    "Aujourd'hui, {deadline}. Bloque un moment ce matin, tu seras tranquille cet après-midi.",
  ],
  step2: [
    "Il reste quelques heures : {deadline}. C'est le bon moment pour t'y mettre.",
    "{deadline}, et ce n'est pas encore fait. Dix minutes suffisent pour démarrer.",
    'On approche : {deadline}. Mets le reste de côté et attaque.',
  ],
  step2b: [
    'Plus que deux heures. Lance-toi maintenant, pas dans dix minutes.',
    "Deux heures avant l'échéance. C'est maintenant que ça se joue.",
    'Le temps file : {deadline}. Ferme le reste et concentre-toi là-dessus.',
  ],
  step3: [
    "Plus qu'une heure. Tu t'y mets maintenant ?",
    "Une heure avant l'échéance. C'est le moment de finir, pas de commencer autre chose.",
    'Dernière ligne droite : {deadline}. Tout le reste peut attendre.',
  ],
  step4: [
    "C'est l'heure. Termine-la ou décide quoi en faire, mais ne la laisse pas filer.",
    "L'échéance, c'est maintenant. Un dernier effort ?",
    "C'est maintenant. Fais ce que tu peux, et coche quand c'est fait.",
  ],
  lastCall: [
    "Dernier rappel de la soirée : c'est à rendre {deadline}. Après, je te laisse tranquille.",
    "{deadline}, et je ne te relancerai plus ce soir. C'est le moment de t'y mettre.",
    "Je me tais bientôt pour la nuit, et c'est à rendre {deadline}. Finis-la maintenant.",
  ],
  after: [
    "L'échéance est passée, mais ce n'est pas trop tard. Finis-la, même imparfaite.",
    "Toujours pas cochée. Qu'est-ce qui bloque ? Commence par la plus petite étape.",
    "Elle t'attend encore. Mieux vaut fait que parfait.",
    "Encore là. Dix minutes maintenant, et tu n'y penses plus.",
  ],
  priority1: [
    "C'est une de tes priorités du jour. Par quoi tu commences ?",
    "Priorité du jour. Le plus dur, c'est de démarrer : fais-le ce matin.",
    "Tu l'as choisie pour aujourd'hui. Garde-lui un créneau ce matin.",
  ],
  priority2: [
    "Ta priorité n'est pas encore faite. L'après-midi commence : c'est maintenant.",
    'Mi-journée, et cette priorité attend toujours. Vingt minutes dessus, maintenant ?',
    "Tu l'as choisie ce matin. Tiens parole : attaque-la maintenant.",
  ],
  priority3: [
    "La journée avance et ta priorité n'est pas cochée. Il est encore temps.",
    "Fin d'après-midi. Si tu ne fais qu'une chose avant ce soir, c'est celle-là.",
    "Dernier rappel pour aujourd'hui. Fais-la maintenant, ou replanifie-la honnêtement.",
  ],
  later: [
    "À rendre {deadline}. Avance un peu aujourd'hui, tu te remercieras.",
    "Échéance {deadline}. Un petit morceau aujourd'hui, et ce sera plus léger.",
    "{deadline} : ça paraît loin, mais un pas aujourd'hui change tout.",
  ],
  eve: [
    "{deadline}. Prépare ce qu'il faut ce soir pour démarrer vite demain.",
    "C'est pour demain, {deadline}. Un coup d'œil ce soir ?",
    "Demain, c'est le jour. Note par quoi tu commenceras.",
  ],
  prep: [
    "À préparer aujourd'hui : c'est pour {deadline}.",
    "Pour que tout soit prêt {deadline}, c'est aujourd'hui qu'il faut s'en occuper.",
    "C'est la veille : prépare-la aujourd'hui, demain sera plus simple.",
  ],
  prepLast: [
    "C'est l'heure de la préparer. Demain, tu te remercieras.",
    "Prépare-la maintenant : c'est pour {deadline}.",
    "Dernier moment pour la préparer ce soir. Allez, on s'y met.",
  ],
  simple: ["C'est l'heure.", "C'est le moment prévu. On y va ?", "Tu l'avais prévue maintenant."],
  // {title}: the block starting now; {prev}: the block before, still open.
  blockNext: [
    "C'est l'heure de {title}. Et {prev}, c'est fini ?",
    'On passe à {title}. Tu as terminé {prev} ?',
    "Place à {title}. {prev}, c'est bouclé ?",
  ],
  // {end}: the hour the block was planned to end, « 10 h ».
  blockEnd: [
    "{title} devait finir à {end}. C'est fait ?",
    "Fin prévue à {end} pour {title}. Tu l'as terminée ?",
    "Il est {end} passé. {title}, c'est fini ?",
  ],
  habit: [
    "C'est l'heure de ton habitude.",
    'Un petit geste maintenant, et ta série continue.',
    "Ton habitude t'attend. Deux minutes suffisent pour commencer.",
  ],
  routine: [
    "C'est l'heure de ta routine.",
    "Ta routine commence. Une habitude après l'autre.",
    'On enchaîne ta routine ?',
  ],
  momentDeadline: [
    "« {title} » est à rendre {deadline}. C'est maintenant que ça compte.",
    'Il reste peu de temps pour « {title} » : {deadline}. Concentre-toi dessus.',
    '« {title} », {deadline}. Ferme le reste et finis-la.',
  ],
  momentPriorityLate: [
    "« {title} » n'est pas encore faite. L'après-midi est le bon moment.",
    'Ta priorité « {title} » attend toujours. Vingt minutes dessus ?',
    "Il reste « {title} ». Si tu ne fais qu'une chose, fais celle-là.",
  ],
  momentStreak: [
    'Ta série « {title} » est en jeu. Coche-la avant ce soir.',
    'Tu tiens « {title} » depuis plusieurs jours. Ce soir aussi ?',
    "« {title} » n'est pas encore cochée aujourd'hui. Garde ta série.",
  ],
  momentMorning: [
    "Bonjour. Tes priorités t'attendent : commence par la plus difficile.",
    'Nouvelle journée. Choisis par quelle priorité tu commences.',
    'Ce matin, une priorité avant tout le reste.',
  ],
  momentBravo: [
    'Toutes tes priorités sont faites. Bravo, profite.',
    'Priorités du jour : faites. Belle journée.',
    "Tu as tenu tes priorités. Le reste, c'est du bonus.",
  ],
  focusStart: [
    "C'est parti. Une seule chose à la fois, et le reste attend.",
    'Les premières minutes sont les plus dures. Tiens bon.',
    'Le téléphone peut attendre. Toi, tu avances.',
  ],
  focusHalf: [
    'Tu as passé la moitié. Garde ce rythme.',
    'Mi-parcours. Tu es dedans, ne lâche rien maintenant.',
    'La moitié est faite. Ce qui reste est plus court que ce que tu as fait.',
  ],
  focusLast: [
    'Plus que quelques minutes. Finis proprement.',
    'Dernière ligne droite. Termine ce que tu as commencé.',
    'Presque fini. Encore un effort, et tu souffles.',
  ],
  focusPaused: [
    'Petite pause. Dans quelques minutes, ça reprend tout seul.',
    "Respire, bois un verre d'eau. Le minuteur repart bientôt.",
    'Pause courte, retour rapide. Ne te laisse pas embarquer ailleurs.',
  ],
  focusBreak: [
    'Bien joué. Lève-toi, étire-toi, regarde au loin.',
    "Pause méritée. Loin de l'écran, si tu peux.",
    "Tu as tenu jusqu'au bout. Profite de ta pause.",
  ],
  focusOutcome: [
    "C'est fini. Qu'as-tu accompli ?",
    "Session terminée. Note ce que tu as fait avant d'oublier.",
    'Bravo pour cette session. Un mot sur ce que tu as avancé ?',
  ],
  focusEnd: [
    'Session terminée. Bien joué, prends ta pause.',
    "C'est fini pour cette session. Lève-toi un moment.",
    'Temps écoulé. Tu as tenu, fais une pause.',
  ],
  focusResume: [
    'La pause est finie. On reprend.',
    "Cinq minutes, c'est passé. Retour au travail.",
    'Ta session repart. Reviens à ce que tu faisais.',
  ],
  focusBreakEnd: [
    'La pause est terminée. Une autre session ?',
    "Fin de la pause. On s'y remet ?",
    'Pause finie. Choisis la suite et relance-toi.',
  ],
  reviewEvening: [
    'Deux minutes pour faire le point sur ta journée ?',
    'La journée se termine. Regarde ce que tu as fait et décide du reste.',
    "C'est l'heure du bilan. Ferme ta journée proprement.",
  ],
  reviewHigh: [
    'Belle journée. Tu as tenu ce que tu avais prévu.',
    "Presque tout est fait. C'est comme ça qu'on avance.",
    'Journée solide. Garde ce rythme demain.',
  ],
  reviewMid: [
    'Une bonne partie est faite. Décide du reste sans culpabiliser.',
    "Pas tout, mais l'essentiel avance. On ajuste pour demain.",
    'Journée correcte. Choisis honnêtement ce qui passe à demain.',
  ],
  reviewLow: [
    'Journée difficile. Ça arrive : allège demain plutôt que de tout reporter.',
    "Peu de choses cochées aujourd'hui. Qu'est-ce qui a bloqué ? Demain, commence petit.",
    "Ce n'était pas ta journée. Garde l'essentiel pour demain et laisse tomber le reste.",
  ],
  reviewEmpty: [
    "Rien n'était prévu aujourd'hui. Prépare demain pour bien démarrer.",
    'Journée sans tâche prévue. Profites-en pour planifier la suite.',
    'Rien à trier ce soir. Pense à demain.',
  ],
  reviewPlanned: [
    'Demain est prêt. Tu peux décrocher.',
    "C'est planifié. Tu sais par quoi commencer demain.",
    'Ta journée de demain est en place. Bonne soirée.',
  ],
  projectIdle: [
    '{title} : rien de prévu cette semaine. On met quelque chose demain ?',
    "Rien n'avance sur {title} cette semaine. Une tâche demain suffit pour repartir.",
    '{title} attend. Choisis-lui une tâche pour demain.',
  ],
  // {left}: « 1 tâche », « 3 tâches »; {days}: « 1 jour », « 12 jours ».
  projectTarget: [
    '{title} : encore {left} pour {days}.',
    '{title} : {days} avant la date prévue, {left} à faire.',
    'Il reste {left} dans {title}, et {days} devant toi.',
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
  } = {},
): string {
  const variants = CATALOG[situation];
  const text = variants[(hash(seed) + nth) % variants.length]
    .replaceAll('{deadline}', params.deadline ?? '')
    .replaceAll('{title}', params.title ?? '')
    .replaceAll('{left}', params.left ?? '')
    .replaceAll('{days}', params.days ?? '')
    .replaceAll('{prev}', params.prev ?? '')
    .replaceAll('{end}', params.end ?? '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface Moment {
  situation: CoachSituation;
  text: string;
  tone: 'calm' | 'insist';
}

/** The one message the coach shows on Today right now, or null (spec §5.5 order). */
export function coachOfMoment(
  now: Date,
  s: ReminderSettings,
  input: {
    priorities: Array<{ title: string; deadlineAt: string | null; done: boolean }>;
    habits: Array<{ name: string; streak: number; done: boolean }>;
  },
): Moment | null {
  const tz = s.timezone;
  const seed = zonedDate(now, tz);
  const hhmm = zonedTime(now, tz);
  const say = (situation: CoachSituation, tone: Moment['tone'], title = '', deadline = '') => ({
    situation,
    tone,
    text: coachText(situation, seed, 0, { title, deadline }),
  });
  const open = input.priorities.filter((p) => !p.done);

  const urgent = open.find((p) => {
    if (!p.deadlineAt) return false;
    const left = Date.parse(p.deadlineAt) - now.getTime();
    return left > 0 && left <= 3 * 3_600_000;
  });
  if (urgent) {
    const deadline = `avant ${formatHour(zonedTime(new Date(urgent.deadlineAt!), tz))}`;
    return say('momentDeadline', 'insist', urgent.title, deadline);
  }
  if (open.length && hhmm >= s.afternoonTime) {
    return say('momentPriorityLate', 'insist', open[0].title);
  }
  const streak = input.habits.find((h) => h.streak >= 3 && !h.done);
  if (streak && hhmm >= s.lateAfternoonTime) return say('momentStreak', 'insist', streak.name);
  if (open.length && hhmm < s.afternoonTime) return say('momentMorning', 'calm');
  if (input.priorities.length && !open.length) return say('momentBravo', 'calm');
  return null;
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
