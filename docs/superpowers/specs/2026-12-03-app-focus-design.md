# Focus — design

> Date : 2026-12-03 · Auteur du besoin : Evan · Rédaction : Claude
> Les éléments marqués **[choix Claude]** sont des décisions laissées au constructeur ; Evan peut les contester.

## 1. Intention

Evan utilise Structured pour planifier ses journées, mais :

- il ne l'a pas sur son PC Windows et la synchro entre appareils est mauvaise ;
- Structured ne gère qu'une timeline : pas de tâches sans heure, pas d'habitudes ni de routines.

Surtout, **Evan procrastine**. Ce qui le fait passer à l'action : une vraie deadline, quelqu'un qui compte sur lui, et un « coup de pied au cul » au bon moment, qui insiste. L'app doit donc **faire comprendre ce qui est à faire et insister jusqu'à ce que ce soit fait**, pas seulement lister.

Second objectif (ajouté) : le code est **open source sur GitHub** (compte `beraultweb`) pour le CV d'Evan et pour qu'il apprenne GitHub (branches, PR, CI, issues, releases).

### Journée type

- **Matin :** ouvrir l'app → les 3 priorités du jour d'abord, puis les autres tâches et les habitudes.
- **Journée :** cocher depuis l'iPhone surtout ; recevoir des rappels qui insistent ; lancer des sessions focus.
- **Soir :** voir ce qui est accompli (%, temps de focus, séries), ce qui ne l'est pas, décider pour chaque tâche non faite, planifier demain.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Disponible partout et synchronisé : Chrome Windows, Mac, iPhone, iPad. Une modification apparaît ailleurs en quelques secondes.
- Gratuit : uniquement des offres gratuites. Seule exception tolérée : un coach IA optionnel à quelques centimes par mois, désactivé par défaut.
- Tâches avec ou sans date, avec ou sans heure, avec échéance précise (« avant 14 h »).
- Maximum 3 priorités par jour, très visibles en haut.
- Habitudes (tous les jours ou certains jours), regroupables en routines, avec séries.
- Rappels qui montent en intensité et ne s'arrêtent que quand la tâche est cochée.
- Mode focus (Pomodoro / Deep Work) avec blocage des distractions.
- Coach qui relance, motive, demande des comptes.
- Bilan du soir + planification de demain.
- Dépôt GitHub public propre : README, licence, CI, aucun secret.

**Non-objectifs**

- Pas d'app iPhone native (compte Apple Developer payant).
- Pas de multi-utilisateurs ni de collaboration. **L'app est pour Evan seul** ; le code est public et chacun peut déployer **sa propre copie** avec son propre Supabase en suivant le README. Pas d'instance publique avec inscriptions. (Plus tard : partage en lecture des priorités avec une personne de confiance, phase 5.)
- Pas de synchro Google Agenda / Structured.

**Anti-objectifs** (échec même si « ça marche »)

- Des rappels qu'on apprend à ignorer : seules les tâches **prioritaires** ou **avec échéance** insistent.
- Une app lente : ajouter ou cocher en plus de 2–3 tapotements = échec.
- Des tâches non faites reportées **en silence**.
- Une app qui culpabilise : le coach est exigeant mais bienveillant.
- Quoi que ce soit de payant activé sans choix explicite.
- **[ajout open source]** Un secret (clé Supabase service, clé VAPID privée, clé d'IA) publié sur GitHub.

## 3. Contraintes

- Interface en **français**, tutoiement, ton défini par le design system Encre.
- Mobile d'abord (iPhone, PWA ajoutée à l'écran d'accueil), mode sombre.
- Web Push sur iOS : seulement depuis iOS 16.4 et **seulement si l'app est ajoutée à l'écran d'accueil**. La permission doit être demandée depuis un geste utilisateur, dans l'app installée. iOS n'affiche pas de boutons d'action dans les notifications web : un tap ouvre l'app sur la tâche.
- Une web app ne peut pas bloquer d'autres apps : le blocage passe par un Raccourci iOS (mode Concentration) et une extension Chrome.
- Offre gratuite Supabase : projet mis en pause après ~7 jours sans activité ; 500 000 invocations d'Edge Functions / mois ; 500 Mo de base.
- Offre gratuite Vercel (Hobby) : usage non commercial, ce qui est le cas.

## 4. Approches considérées

### Plateforme (décidée par Evan avant cette session)

- **A. PWA + serveur gratuit** ✅ choisie : une seule app, gratuite, installable partout.
- B. App iOS native + web app : blocage plus solide, mais 99 $/an et deux apps. Rejetée (pas gratuite).
- C. Assembler des apps gratuites existantes : versions bridées, pas de coach, rappels qui n'insistent pas. Rejetée.

### Où vivent les données sur l'appareil (choisie par Evan dans cette session)

- **1. Local d'abord + synchronisation** ✅ choisie : l'app lit/écrit dans une base locale (IndexedDB) ; une file d'attente pousse vers Supabase dès que le réseau est là ; Supabase Realtime ramène les changements des autres appareils. Ouverture instantanée, vrai hors ligne. Coût : ~1 jour de plus sur le socle ; conflit hors ligne sur une même ligne = « la dernière modification gagne ».
- 2. Supabase source unique + cache : plus simple, mais cocher hors ligne fragile et ouverture dépendante du réseau.
- 3. Moteur de synchro tiers (PowerSync, ElectricSQL) : un service de plus, offre gratuite limitée.

### Hébergeur **[choix Claude, à valider]**

**Vercel** : se branche sur GitHub en deux clics et crée un aperçu par PR, idéal pour apprendre le flux PR. Cloudflare Pages aurait aussi convenu.

### Intégration du design system Encre **[choix Claude]**

Encre (artifact claude.ai « Encre », créé par Evan) fournit tokens, CSS et 17 composants React sur `window.Encre`. Les sources du dossier `project/` de l'artifact (README, `tokens.json`, `components/bundle.css`, `bundle.js`, `index.d.ts`, aperçus) ont été récupérées ; seules ces sources, écrites pour Evan, sont publiées sous MIT, pas les fichiers propres au type d'artifact. On **porte ces composants en TypeScript dans le dépôt** (`src/ui/encre/`) plutôt que de charger le bundle tel quel : typage, tests, code lisible sur GitHub. Le rendu doit rester identique aux aperçus de l'artifact. Les polices Fraunces et DM Sans (licence OFL) sont **auto-hébergées** (`@fontsource`) pour le hors ligne.

## 5. Ce qui est décidé

### 5.1 Pile technique

- **Front :** React + TypeScript + Vite, PWA via `vite-plugin-pwa` en mode `injectManifest` (service worker sur mesure pour gérer `push` et `notificationclick`). Routage simple par onglets.
- **Données locales :** Dexie (IndexedDB) + `useLiveQuery` pour des écrans réactifs. **[choix Claude]**
- **Back :** Supabase gratuit : Auth (lien magique e-mail), Postgres avec RLS, Realtime, Edge Functions (Deno), `pg_cron` + `pg_net`.
- **Hébergement :** Vercel.
- **Notifications :** Web Push avec clés VAPID ; clé privée uniquement dans les secrets Supabase.
- **Tests :** Vitest + Testing Library pour la logique et les composants ; un test de bout en bout Playwright minimal à partir de la phase 2. **[choix Claude]**
- **Qualité :** ESLint + Prettier + `tsc --noEmit`.

### 5.2 Mono-utilisateur et auto-hébergement

- Connexion par e-mail : le mail contient **un lien magique et un code à 6 chiffres**. Sur iPhone, un lien tapé dans Mail s'ouvre dans Safari et non dans l'app installée, donc dans l'app on saisit le code. **[choix Claude]** Après la création de son compte, l'utilisateur **désactive les inscriptions** dans Supabase (étape du guide). Toutes les tables ont `user_id` et une politique RLS `user_id = auth.uid()`.
- Le README explique comment déployer sa propre copie : créer un projet Supabase, appliquer les migrations (`supabase db push`), définir les secrets, déployer sur Vercel.

### 5.3 Modèle de données **[choix Claude, détails ajustables]**

Toutes les tables : `id uuid` généré **côté client**, `user_id`, `updated_at` (serveur), `client_updated_at` (appareil), `deleted_at` (suppression douce, nécessaire à la synchro).

- `tasks` : `title`, `note`, `date` (date locale `YYYY-MM-DD`, nulle = boîte de réception), `time` (heure prévue, optionnelle), `deadline_at` (timestamptz, optionnelle ; si `date` est vide à la création, `date` = jour de l'échéance), `needs_prep` (« À préparer la veille »), `is_priority`, `estimate_min`, `status` (`open` | `done` | `dropped`), `done_at`, `position`, `recurrence` (jsonb : `{freq: 'daily'|'weekly', days?: [1..7], interval?}`), `template_id` (pour une occurrence de tâche récurrente).
- `routines` : `name`, `reminder_time`, `position`.
- `habits` : `name`, `icon`, `days` (jours ISO 1–7 ; vide = tous les jours), `reminder_time`, `routine_id`, `position`, `archived`.
- `habit_logs` : `habit_id`, `date`, unique (`habit_id`, `date`).
- `focus_sessions` : `started_at`, `ends_at`, `planned_min`, `break_min`, `task_ids uuid[]`, `status` (`running` | `paused` | `done` | `stopped`), `paused_remaining_s`, `outcome_note`.
- `day_reviews` : `date`, `validated_at`, `summary` (jsonb : %, priorités faites, minutes de focus).
- `settings` (une ligne) : `timezone`, `insistence` (`gentle` | `normal` | `kick`), `quiet_start`, `quiet_end`, `morning_time`, `review_time`, `focus_presets`, `chrome_whitelist text[]`, `ios_shortcut_name`, `extension_token`, `coach_ai_enabled` (faux par défaut), `coach_ai_provider`.
- `push_subscriptions` : `endpoint`, `keys`, `device_label`.
- `reminder_log` : `task_id` / `habit_id` / `kind`, `step`, `sent_at` — évite les doublons d'envoi.

**Tâches récurrentes :** la tâche modèle porte `recurrence` et n'a pas de date. Ses occurrences sont créées à la demande pour un jour donné avec un **id déterministe** (UUID v5 de `template_id + date`) : deux appareils hors ligne créent la même ligne, pas de doublon.

**Règle des 3 priorités :** appliquée dans l'app (une 4e étoile déclenche un message du coach au lieu d'être ajoutée) ; un trigger Postgres refuse une 4e priorité ouverte pour une même date en filet de sécurité.

### 5.4 Synchronisation

- Écriture : l'app écrit dans Dexie et ajoute une entrée à une table `outbox`. Un « pousseur » vide l'outbox par `upsert` vers Supabase quand le réseau est disponible (événement `online`, retour au premier plan, intervalle court).
- « La dernière modification gagne » : un trigger serveur ignore un upsert dont `client_updated_at` est plus ancien que la ligne existante.
- Lecture : au démarrage et au retour du réseau, on récupère les lignes `updated_at > dernier_pull`. En direct, un abonnement Realtime applique les changements dans Dexie.
- Un indicateur discret montre « hors ligne » / « N modifications en attente ».

### 5.5 Écrans (onglets Encre : Aujourd'hui, Boîte, Habitudes, Focus, Bilan ; Réglages depuis l'en-tête)

- **Aujourd'hui :** en-tête du jour, `DayProgress`, bloc « Priorités » (3 `PriorityCard`, les vides en pointillés), `CoachMessage` du moment, tâches du jour groupées (À tout moment / Matin / Après-midi / Soir), puis habitudes groupées par routine (`HabitRow`), puis une section repliable **« À venir »** : les tâches avec échéance dans les 7 prochains jours qui ne sont pas planifiées aujourd'hui (non comptées dans le %), pour voir ce qui arrive (demande d'Evan). Bouton flottant « Lancer un focus » + bouton « + » d'ajout.
- **Ajout rapide :** feuille `QuickAdd` avec clavier ouvert + `Chip` de date (Aujourd'hui, Ce soir, Demain, Un jour → boîte). Taper + Entrée = 2 tapotements. Détails (note, échéance, durée, récurrence) dans une fiche optionnelle.
- **Boîte de réception :** tâches sans date ; glisser/tapoter pour planifier.
- **Habitudes :** liste, fiche avec `StreakGrid`, création/édition, routines ordonnées.
- **Focus :** choix des tâches + `SegmentedControl` 25/5, 50/10, 90/15 → `FocusTimer` plein écran.
- **Bilan :** % du jour, priorités faites ou non, temps de focus, séries ; `ReviewItem` pour chaque tâche non faite (Reporter / Replanifier / Abandonner) ; on ne valide que quand tout est décidé ; puis « Planifier demain » (3 priorités, échéances, habitudes prévues).
- **Onboarding iPhone :** si l'app n'est pas en mode installé sur iOS, écran guidé « Ajouter à l'écran d'accueil » ; ensuite bouton pour activer les notifications.

**Pourcentage du jour** = (tâches datées du jour faites + habitudes prévues du jour faites) / (tâches datées du jour non abandonnées + habitudes prévues du jour). La boîte de réception n'est jamais comptée.

**Tâches non faites d'un jour passé** : elles ne bougent pas toutes seules. Si le bilan d'hier n'a pas été fait, l'écran Aujourd'hui affiche en haut « Bilan d'hier à terminer » avec les tâches concernées. **[choix Claude]**

### 5.6 Rappels qui insistent

Envoyés **par le serveur** (pour arriver app fermée) : `pg_cron` appelle chaque minute une Edge Function `send-reminders` qui calcule les rappels dus, vérifie l'état de la tâche **au moment de l'envoi**, respecte les heures de silence, envoie le Web Push et note l'envoi dans `reminder_log`.

- **Tâches prioritaires ou avec échéance** — paliers (alignés sur `DeadlineTag` : calm → soon → now → late) :
  1. doux à `morning_time` ;
  2. direct en début d'après-midi (13 h 30 par défaut) ou 3 h avant l'échéance si plus tôt ;
  3. très direct 1 h avant l'échéance ;
  4. dernier rappel à l'échéance ;
  - priorité sans échéance : 1, 2 puis un rappel en fin d'après-midi.
  - Insistance : `gentle` = paliers 1 et 4 ; `normal` = tous ; `kick` = tous + un palier supplémentaire 2 h avant l'échéance.
- **Échéance dans plusieurs jours** (décidé avec Evan) : les jours d'avant, un seul rappel doux le matin, uniquement les jours où la tâche est planifiée ; la veille, un rappel « Demain avant 14 h » ; le jour J, tous les paliers.
- **Tâche « À préparer la veille »** (`needs_prep`, demande d'Evan) : la veille du jour J, la série complète de paliers s'applique, avec pour cible la fin d'après-midi de la veille (18 h par défaut), pour que tout soit prêt le jour J ; le jour J, les paliers normaux continuent si elle n'est pas cochée.
- **Après l'échéance** (décidé avec Evan) : relance toutes les 2 h jusqu'au début des heures de silence, puis plus rien ; la tâche attend la décision du bilan du soir. En insistance `gentle`, aucune relance après l'échéance.
- **Ça s'arrête dès que la tâche est cochée.** Glisser la notification ne compte pas.
- **Autres tâches et habitudes :** un seul rappel à l'heure choisie (`time` ou `reminder_time`), sinon rien.
- **Routine :** un rappel à l'heure de la routine.
- Le texte vient du coach (même catalogue que dans l'app), le ton monte avec le palier.

### 5.7 Coach

- **Par défaut, sans IA :** catalogue de messages écrits à l'avance, variés (plusieurs variantes par situation, tirées sans répétition immédiate), déclenchés par des règles : matin, priorité pas commencée, échéance proche, série en danger, session terminée, bilan du soir, 4e priorité refusée. Le catalogue est partagé entre l'app et les Edge Functions (`supabase/functions/_shared/coach/`).
- **Coach IA (phase 5, optionnel, désactivé par défaut) :** Edge Function `coach-ai` derrière une interface de fournisseur interchangeable ; clé uniquement dans les secrets Supabase. Fournisseur choisi par Evan en phase 5 (Claude ou Gemini gratuit).

### 5.8 Focus et blocage

- La session est enregistrée dans `focus_sessions` (avec `ends_at`) : elle reprend correctement si l'app est fermée, et les autres appareils/l'extension la voient.
- Fin de session : le coach demande « Qu'as-tu accompli ? » (note libre + cocher les tâches).
- **iPhone/iPad :** au lancement, l'app ouvre `shortcuts://run-shortcut?name=<ios_shortcut_name>&input=text&text=<minutes>`. Le Raccourci active un mode Concentration (liste blanche d'apps) pour N minutes puis revient à l'app. Guide pas à pas dans `docs/guides/`.
- **Chrome (Windows/Mac) :** extension Manifest V3 dans `extension/`, `declarativeNetRequest` : pendant une session active, tout est bloqué sauf la liste blanche (+ le domaine de l'app). L'extension s'authentifie avec un **jeton d'extension** (généré dans Réglages) auprès d'une Edge Function `focus-status` qui renvoie `{active, ends_at, whitelist}` ; elle interroge toutes les 30 s et via une alarme. Elle s'installe « non empaquetée » (mode développeur de Chrome), car publier sur le Chrome Web Store est payant. **[choix Claude]** Limite : ne bloque pas les applications de bureau (suggestion de bloqueur gratuit dans le guide).

### 5.9 Pause Supabase gratuite

Un workflow GitHub Actions planifié (tous les 3 jours) appelle l'API du projet pour le garder actif. Limite connue : GitHub désactive les workflows planifiés d'un dépôt public après 60 jours sans commit — le README le signale. **[choix Claude]**

### 5.10 Dépôt GitHub et open source **[choix Claude]**

- Licence **MIT**. Code, commentaires et messages de commit en anglais ; **README en anglais avec une section en français** ; interface en français.
- Structure : `src/` (app), `src/ui/encre/` (design system), `supabase/` (migrations, fonctions), `extension/`, `docs/` (specs, plans, guides).
- Secrets : `.env*` ignorés, `.env.example` documenté ; scan de secrets (gitleaks) dans la CI ; « push protection » GitHub activée.
- **Qui fait quoi** (décidé avec Evan) : Claude exécute Git et GitHub (commits, branches, PR, issues, releases) sur le compte `beraultweb` et **explique chaque étape** au fur et à mesure (ce que c'est, pourquoi) ; Evan relit et fusionne les PR sur GitHub. Evan crée lui-même les comptes Supabase et Vercel, guidé écran par écran, et saisit les secrets ; Claude ne voit ni ne tape de mot de passe.
- Flux : `main` protégée ; une branche + une PR par phase (ou sous-étape), la CI (lint, types, tests, build) doit passer ; aperçu Vercel par PR ; une issue et un jalon par phase ; une release taguée à la fin de chaque phase.
- README : capture d'écran, fonctionnalités, architecture (schéma), déploiement de sa propre copie, guides iPhone/Chrome.

## 6. Phases et critère de fin

1. **Socle** — dépôt GitHub + CI, PWA installable, Supabase (auth lien magique, schéma, RLS), Encre porté, déploiement Vercel, synchro local-first. Tâches simples : créer, cocher, supprimer, synchro entre appareils. _Fini quand_ : l'app est installée sur l'iPhone et le PC d'Evan, une tâche cochée sur l'un apparaît sur l'autre en quelques secondes, et on peut cocher hors ligne.
2. **Cœur quotidien** — écran Aujourd'hui complet, 3 priorités, échéances, boîte de réception, tâches récurrentes, habitudes et routines avec séries, barre de progression. _Fini quand_ : Evan peut vivre sa journée dans l'app sans Structured.
3. **Rappels** — Web Push, onboarding iPhone, rappels simples, rappels qui insistent, heures de silence, réglage d'insistance, coach à règles. _Fini quand_ : une priorité avec échéance déclenche la série de rappels sur l'iPhone et elle s'arrête quand on coche.
4. **Focus** — minuteur, sessions enregistrées, Raccourci iOS + mode Concentration, extension Chrome. _Fini quand_ : une session lancée bloque les distractions sur iPhone et dans Chrome, et son temps apparaît dans les stats.
5. **Bilan et suite** — bilan du soir, planifier demain, statistiques simples. Puis options : coach IA, vue timeline, partage en lecture.

Evan voit l'app tourner à la fin de chaque phase avant de passer à la suivante.

## 7. Laissé au constructeur

Structure fine du code, bibliothèques secondaires, détails du schéma (index, noms), stratégie de tests, découpage des PR, textes du coach (en respectant le ton Encre), icônes et écran de démarrage de la PWA.

## 8. À décider plus tard (à demander à Evan au bon moment)

- **Phase 3 :** heures par défaut (rappel du matin, début d'après-midi, bilan du soir, heures de silence).
- **Phase 4 :** liste blanche du mode focus (apps iPhone, sites Chrome) et nom du Raccourci.
- **Phase 5 :** fournisseur du coach IA.
