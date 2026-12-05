# Focus — phase 3 : rappels — design

> Date : 2026-12-05 · Besoin : Evan · Rédaction : Claude
> Complète la spec générale [2026-12-03-app-focus-design.md](2026-12-03-app-focus-design.md) (§3, §5.3, §5.6, §5.7, §6 phase 3), qui reste l'autorité. Les éléments marqués **[choix Claude]** sont des décisions laissées au constructeur ; Evan peut les contester.

## 1. Intention

Evan procrastine. Ce qui le fait passer à l'action : une vraie échéance et un « coup de pied au cul » au bon moment, qui insiste. La phase 3 fait sortir l'app de l'écran : **elle vient le chercher sur son iPhone, même fermée**, monte le ton à l'approche d'une échéance, et se tait dès que la tâche est cochée.

**Fini quand** (spec §6) : une priorité avec échéance déclenche la série de rappels sur l'iPhone d'Evan, et la série s'arrête quand il coche.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Notifications Web Push sur l'iPhone, app fermée, envoyées par le serveur.
- Rappels qui insistent pour les **priorités** et les **tâches avec échéance** (paliers de la spec §5.6) ; un seul rappel pour les autres tâches avec heure, les habitudes et les routines avec heure.
- Heures de silence ; réglage d'insistance (Doux / Normal / Coup de pied) ; heures réglables.
- Onboarding iPhone (ajouter à l'écran d'accueil, puis activer les notifications).
- Coach à règles : message du moment sur Aujourd'hui, et textes des notifications, depuis un même catalogue.

**Non-objectifs**

- **Notifications uniquement sur l'iPhone** (décidé par Evan) : pas sur Mac, PC ni iPad.
- Pas de boutons d'action dans les notifications (iOS ne les affiche pas pour une web app) : un tap ouvre l'app sur la tâche.
- Pas de coach IA (phase 5). Pas de contenu du bilan du soir (phase 5) : l'heure du bilan est seulement enregistrée.
- Pas de rappels pour les tâches des jours passés : elles attendent le bilan (spec §5.6, « puis plus rien »).

**Anti-objectifs** (échec même si « ça marche »)

- Des rappels qu'on apprend à ignorer : seules les priorités et les tâches avec échéance insistent.
- Une notification pendant les heures de silence, un doublon, ou un rappel pour une tâche déjà cochée **et synchronisée**.
- Un secret (clé VAPID privée, secret du cron, clé service Supabase) dans le code, le chat ou GitHub.
- Quoi que ce soit de payant.

## 3. Contraintes

- iOS 16.4+, **app ajoutée à l'écran d'accueil** ; la permission se demande depuis un geste de l'utilisateur, dans l'app installée (spec §3).
- Offre gratuite Supabase : 500 000 invocations d'Edge Functions / mois. Une invocation par minute ≈ 45 000 / mois.
- Le serveur ne connaît que ce qui a été synchronisé : une tâche cochée hors ligne peut encore déclencher un rappel jusqu'au retour du réseau. Accepté.
- Les Edge Functions tournent sous Deno : pas de dépendance Node. Envoi Web Push avec `jsr:@negrel/webpush` (SubtleCrypto) ; la bibliothèque Node `web-push` a des incompatibilités connues sous Deno.

## 4. Approches considérées

1. **Le serveur recalcule chaque minute (choisie par Evan).** `pg_cron` appelle chaque minute une Edge Function qui lit les tâches ouvertes, les habitudes et les réglages, calcule ce qui est dû maintenant, vérifie l'état au moment d'envoyer, envoie et note l'envoi. Simple, rien à tenir à jour, une seule règle testable ; ~45 000 invocations / mois.
2. **Planifier les rappels à l'avance** dans une table, recalculée à chaque modification. Rejetée : à recalculer à chaque changement venant de n'importe quel appareil, risque de rappels oubliés ou en double.
3. **Rappels programmés par le téléphone.** Impossible pour une web app sur iPhone.

## 5. Ce qui est décidé

### 5.1 Architecture

```
pg_cron (chaque minute) ──pg_net──▶ Edge Function send-reminders
                                     │ lit settings, tasks, habits, habit_logs, routines,
                                     │ push_subscriptions, reminder_log (clé service)
                                     │ dueReminders(...)  ← module partagé, pur
                                     │ Web Push (VAPID) ──▶ iPhone (service worker)
                                     └ insère reminder_log (clé unique = pas de doublon)
```

- **Module partagé pur** `supabase/functions/_shared/` **[choix Claude]** : `reminders.ts` (calcul des rappels dus) et `coach/` (catalogue de messages). Aucun appel Deno ni navigateur : importé par l'Edge Function **et** par l'app (Vite), testé avec Vitest.
- Le cron s'authentifie auprès de la fonction avec un **secret de cron** (en-tête), stocké dans le Vault Supabase côté base et dans les secrets de la fonction ; la fonction est déployée sans vérification JWT et refuse tout appel sans ce secret.
- **Fenêtre de rattrapage** **[choix Claude]** : un rappel est dû si son heure prévue est passée depuis **moins de 10 minutes** et qu'il n'est pas dans `reminder_log`. Une minute de cron ratée ne perd rien ; une panne de plusieurs heures ne déclenche pas une avalanche.

### 5.2 Données (nouvelle migration)

- `settings` — **une ligne par utilisateur**, synchronisée comme les autres tables (id déterministe dérivé du `user_id`, pour que deux appareils créent la même ligne) :
  `timezone` (fuseau IANA de l'appareil à la création, ex. `Europe/Paris`), `insistence` (`gentle` | `normal` | `kick`, défaut `normal`), `morning_time` 08:00, `afternoon_time` 13:30, `late_afternoon_time` 17:30, `prep_time` 18:00, `review_time` 21:00, `quiet_start` 22:00, `quiet_end` 07:30. **[choix Claude]** `afternoon_time`, `late_afternoon_time` et `prep_time` sont ajoutés à la liste de la spec pour rendre ses heures « par défaut » réglables. Les colonnes des phases 4 et 5 viendront avec leur migration. Sans ligne `settings`, le serveur utilise ces valeurs par défaut et le fuseau `Europe/Paris`.
- `push_subscriptions` — `endpoint` (unique), `p256dh`, `auth`, `device_label`, `created_at`. Écrite **directement en ligne** (pas d'outbox : s'abonner exige le réseau). RLS par `user_id`. Un abonnement que le service push déclare mort (HTTP 404 / 410) est supprimé par la fonction.
- `reminder_log` — `key` (unique par utilisateur), `task_id` / `habit_id` / `routine_id`, `step`, `sent_at`. Écrite seulement par la fonction (clé service) ; lisible par son utilisateur. Purge des lignes de plus de 30 jours par le cron. **Clé** : `kind:id:date:step`, ex. `task:<uuid>:2026-12-07:s2`.

### 5.3 Règles des rappels (module `dueReminders`)

Entrées : instant présent, réglages, tâches non supprimées, habitudes, journaux d'habitudes, routines, clés déjà envoyées. Toutes les heures sont **locales au fuseau des réglages** (changement d'heure compris). Sortie : la liste des rappels dus maintenant (clé, cible, palier, ton, texte).

Une tâche n'est concernée que si elle est **ouverte** (ni faite, ni abandonnée, ni supprimée) et n'est pas un modèle de tâche récurrente. `today` = date locale du jour.

**Tâches récurrentes** (décidé par Evan) : le serveur calcule lui-même les occurrences du jour à partir des modèles, avec les mêmes règles et les mêmes ids déterministes (UUID v5) que l'app. Les fonctions `occursOn` et `occurrenceId` passent donc dans le module partagé. Une occurrence qui existe déjà en base (faite, abandonnée, modifiée ou supprimée) fait foi. Une occurrence qui n'existe pas encore est traitée comme le modèle planifié aujourd'hui. Ainsi, le rappel arrive même si l'app n'a pas été ouverte de la journée.

**Priorités et tâches avec échéance, le jour J** (`date = today`, ou `deadline_at` tombe aujourd'hui) :

| Palier | Avec échéance `E` | Priorité sans échéance |
|---|---|---|
| s1 doux | `morning_time` | `morning_time` |
| s2 direct | le plus tôt de `afternoon_time` et `E − 3 h` | `afternoon_time` |
| s2b (Coup de pied seulement) | `E − 2 h` | — |
| s3 très direct | `E − 1 h` | `late_afternoon_time` |
| s4 dernier | `E` | — |
| après | toutes les 2 h après `E` jusqu'à `quiet_start` | — |

- Insistance **Normal** : tous sauf s2b. **Coup de pied** : tous. **Doux** : s1 et s4 seulement, pas de relance après l'échéance ; pour une priorité sans échéance, s1 et s3 **[choix Claude]** (la spec ne prévoit pas ce cas).
- Un palier dont l'heure tombe avant un palier précédent du même jour est ignoré (ex. échéance à 9 h : s2 à 6 h n'a pas de sens).

**Échéance dans plusieurs jours** (spec, décidé avec Evan) : les jours avant, **un rappel doux à `morning_time`**, seulement les jours où la tâche est planifiée (`date = today`). Exception, décidée par Evan : une **priorité** planifiée aujourd'hui reçoit la série « priorité sans échéance », puisqu'il a choisi d'avancer dessus aujourd'hui ; **la veille** de l'échéance, un rappel « Demain avant 14 h » à `late_afternoon_time` **[choix Claude pour l'heure]** ; le jour J, les paliers ci-dessus.

**« À préparer la veille »** (`needs_prep`) : la veille de l'échéance, la série complète avec pour cible `prep_time` (s1 matin, s2 `min(afternoon_time, prep − 3 h)`, s3 `prep − 1 h`, s4 `prep`) ; le jour J, les paliers normaux continuent si elle n'est pas cochée. Remplace le rappel « Demain avant … » de la veille.

**Échéance déjà passée, tâche replanifiée à aujourd'hui** **[choix Claude]** : les relances « toutes les 2 h » n'ont lieu que le jour de l'échéance. Les jours suivants, la tâche est traitée comme si elle n'avait pas d'échéance : une priorité reçoit la série « priorité sans échéance », une autre tâche reçoit un seul rappel à son heure si elle en a une.

**Les autres** : une tâche datée du jour avec une heure (`time`), ni priorité ni échéance → un rappel à `time`. Une habitude prévue aujourd'hui, pas encore cochée, avec `reminder_time` → un rappel. Une routine avec `reminder_time` → un rappel si au moins une de ses habitudes prévues aujourd'hui n'est pas cochée.

**Heures de silence** : un rappel dont l'heure tombe entre `quiet_start` et `quiet_end` (la plage peut passer minuit) **n'est pas envoyé et n'est pas reporté** **[choix Claude]** ; les paliers d'avant et d'après ont eu ou auront lieu. Exception, ajoutée après la relecture finale **[choix Claude]** : si l'échéance du jour tombe pendant le silence du soir (« à rendre ce soir, 23 h 59 »), un **dernier rappel** part 15 min avant `quiet_start` et remplace ce qui tombait dans ce quart d'heure, sinon la montée en pression s'arrêterait à l'après-midi.

**Ça s'arrête quand c'est coché** : l'état est relu à chaque minute ; une tâche faite, abandonnée ou supprimée n'a plus de rappel dû.

### 5.4 Notifications et service worker

- Contenu : titre = le titre de la tâche (ou de l'habitude / de la routine), corps = le texte du coach pour ce palier, `tag` = l'id de la cible pour qu'un nouveau palier **remplace** la notification précédente au lieu de s'empiler, `data.url` = `/?task=<id>` (ou `?habit=`).
- Le service worker (`src/sw.ts`) gère `push` (affiche la notification) et `notificationclick` (ouvre ou met au premier plan l'app sur l'URL). L'app lit `?task=` / `?habit=` au démarrage et ouvre la fiche correspondante.

### 5.5 Coach à règles

- Catalogue `supabase/functions/_shared/coach/` : par situation, plusieurs variantes en français, tutoiement, ton Encre (exigeant mais bienveillant, jamais culpabilisant). Variante choisie de façon déterministe à partir de la clé, en évitant de répéter celle du palier précédent.
- Situations notifications : palier s1 / s2 / s2b / s3 / s4 / après échéance (texte qui monte), échéance dans plusieurs jours, veille d'échéance, à préparer la veille, rappel simple, habitude, routine.
- **Message du moment sur Aujourd'hui** (`CoachMessage`, un seul à la fois, par ordre) : 4e priorité refusée (existe déjà) ; échéance dans moins de 3 h ; priorité pas faite après `afternoon_time` ; série d'habitude en danger (série ≥ 3 jours, pas cochée après `late_afternoon_time`) ; matin avec des priorités à faire ; toutes les priorités faites (bravo). Rien sinon. Les situations « session terminée » et « bilan du soir » arrivent avec les phases 4 et 5.

### 5.6 Écrans

- **Onboarding iPhone** : sur iPhone, dans Safari (app pas installée), un écran explique en 3 étapes illustrées « Partager → Sur l'écran d'accueil → Ajouter », avec « Continuer dans Safari » pour passer. Sur Mac, PC et iPad : rien.
- **Activer les notifications** : seulement dans l'app installée sur iPhone. Une carte sur Aujourd'hui « Active les rappels pour que je puisse te relancer » avec le bouton, tant que ce n'est pas fait (masquable). Le même bouton dans Réglages, avec l'état (activées / refusées dans les réglages iOS / pas encore) et **« Envoyer une notification de test »** (Edge Function `push-test`, appelée avec la session de l'utilisateur) pour vérifier de bout en bout.
- **Réglages > Rappels** : Insistance (`SegmentedControl` Doux · Normal · Coup de pied) ; heures du matin, de l'après-midi, de fin d'après-midi, de la veille, du bilan ; heures de silence (début, fin) ; fuseau affiché.
- **Fiche de tâche** : une ligne « Prochain rappel : aujourd'hui 13 h 30 » (ou « Pas de rappel ») calculée avec le même module, pour qu'Evan voie ce qui va se passer.

### 5.7 Mise en place par Evan (guidée, dans `docs/guides/deploiement.md`)

Claude prépare un script local qui **génère** les clés VAPID et le secret du cron et les **envoie directement** dans les secrets Supabase sans les afficher ; seule la clé publique VAPID est affichée (elle est publique). Evan :

1. lance `npx supabase db push --remote` depuis le dossier du projet (nouvelles tables, extensions `pg_cron` / `pg_net`, tâche planifiée) ;
2. lance le script des secrets. Le script copie le secret du cron dans le presse-papiers du Mac sans jamais l'afficher **[choix Claude]**. Evan le colle tout de suite dans le Vault, à une étape guidée du tableau de bord Supabase, puis le script vide le presse-papiers ;
3. déploie les fonctions (`npx supabase functions deploy …`) ;
4. ajoute `VITE_VAPID_PUBLIC_KEY` dans Vercel et dans `.env.local` ;
5. sur l'iPhone : ouvre l'app installée, active les notifications, envoie une notification de test.

L'expéditeur VAPID (`subject`) est l'URL de l'app, pas une adresse e-mail (vie privée).

## 6. Laissé au constructeur

Découpage en tâches et PR, structure fine des fichiers, mécanisme exact d'appel cron → fonction (Vault + `pg_net`), façon de tester la migration malgré `pg_cron` absent de PGlite, textes exacts du catalogue (dans le ton), illustrations de l'onboarding, détection iPhone / mode installé, purge de `reminder_log`.

## 7. Critère de fin et démonstration

Sur l'iPhone d'Evan : une priorité avec échéance dans l'heure reçoit ses paliers (avec des heures rapprochées pour la démo, via les réglages), la notification ouvre la fiche, et plus rien n'arrive une fois cochée. Rien pendant les heures de silence. La notification de test fonctionne.
