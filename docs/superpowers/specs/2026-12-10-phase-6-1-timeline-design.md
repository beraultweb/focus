# Phase 6.1 — La timeline de la journée

> Date : 2026-12-10 · Besoin : Evan · Rédaction : Claude
> Phase 6 = 6.1 (cette timeline) puis 6.2 (un coach à règles plus fort, sans IA). La 6.2 aura son propre design.

## 1. Intention

Evan veut **structurer son temps** : le matin, ou quand il veut, il planifie une journée (aujourd'hui, demain, jeudi…) en plaçant ses tâches sur des heures, et il voit sa journée heure par heure. Pendant la journée, l'app le prévient quand la tâche suivante commence et lui demande si la précédente est finie. C'est ce qu'il trouvait dans Structured, l'app qu'il utilisait avant Focus.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Une vue Timeline de la journée, sur l'écran Aujourd'hui, pour aujourd'hui et pour n'importe quel autre jour.
- Placer, déplacer et redimensionner les tâches à la main (toucher et glisser), sur iPhone comme sur ordinateur.
- Une notification au début de chaque bloc, qui demande aussi si le bloc précédent est fini ; une question en fin de bloc quand rien ne suit.
- Une fiche « Où en est cette tâche ? » pour décider vite d'une tâche en retard.

**Non-objectifs**

- Pas de calendrier externe (Google, Apple) : pas d'import ni d'export.
- Pas de vue semaine en timeline ; la vue Semaine du bilan reste comme elle est.
- Pas de planification automatique (l'app ne place pas les tâches toute seule).
- Pas de changement du ton du coach : c'est la phase 6.2.

**Anti-objectifs**

- Un plan qui bouge sans qu'Evan le décide : rien ne se décale tout seul.
- Plus de bruit : une seule notification au début d'un bloc, pas deux à la suite.
- Un glisser qui gêne le défilement sur iPhone : faire défiler la journée doit rester naturel.

## 3. Contraintes

- Web app installée (PWA) ; sur iPhone, les notifications n'ont **pas de boutons** : un tap ouvre l'app.
- Offline-first : tout se fait dans la base locale (Dexie), synchronisée ensuite. Pas de nouvelle table.
- Mêmes règles de rappel des deux côtés : le code partagé `supabase/functions/_shared/reminders.ts` tourne dans l'Edge Function `send-reminders` (cron chaque minute) et dans l'app.
- Gratuit, sans nouvelle dépendance payante. Interface en français, tutoiement, pas d'emoji, ton Encre.
- Toute action en production (déployer l'Edge Function) passe par un oui explicite d'Evan.

## 4. Approches considérées

**Où vit la timeline** (choix d'Evan)

- **Bascule Liste | Timeline sur Aujourd'hui** — retenue. Pas de 6e onglet ; priorités et coach restent au-dessus.
- Nouvel onglet Planning — barre d'onglets serrée sur iPhone, journée à deux endroits.
- Remplacer complètement la liste — trop radical, la liste reste utile pour les tâches sans heure.

**Comment placer une tâche** (choix d'Evan)

- **Toucher puis glisser** — retenue : toucher un créneau vide ou un bloc ouvre une fiche heure + durée, et on peut faire glisser un bloc.
- Toucher seulement — plus simple mais moins direct pour réorganiser.
- Ordre + pousser — pas d'heures précises, ne correspond pas à « structurer mon temps ».

**Quand une tâche déborde** (choix d'Evan)

- **Une fiche pour choisir** — retenue : Finie / Encore 15 min / Plus tard aujourd'hui / Demain. Rien ne bouge sans Evan.
- Décaler tout seul — le plan bouge sans décision.
- Juste rappeler — réorganisation entièrement à la main.

**Comment construire le glisser** (choix de Claude)

- **Pointer Events écrits à la main** — retenu : un seul code pour doigt et souris, petit, testable, sans dépendance.
- Une bibliothèque de glisser-déposer (dnd-kit…) — pensée pour des listes, pas pour une grille d'heures ; ajoute du poids pour peu de gain.

## 5. Ce qui est décidé

### 5.1 Données

- **Une seule nouvelle colonne** : `tasks.evening boolean not null default false` (Dexie : `evening`), pour les tâches « Ce soir » (choix d'Evan, voir 5.2). Le chip « Ce soir » met `evening = true` et **plus d'heure** (fin de `TONIGHT = '19:00'`). Donner une heure à une tâche, ou la changer de jour, remet `evening` à false. Migration : les tâches ouvertes datées d'aujourd'hui ou plus tard avec `time = '19:00'` deviennent `evening = true, time = null` ; c'est la seule façon dont 19:00 a pu être posé jusqu'ici, sauf choix à la main dans la fiche, rare. Même chose dans la mise à jour Dexie. Synchronisée comme les autres colonnes (migration, `TABLES`, version Dexie). **[choix Claude]**
- Une tâche placée = `date` + `time` ('HH:MM') ; sa durée = `estimateMin`, ou **30 min** si elle n'en a pas. **[choix Claude]**
- Le pas de la grille est de **15 min** : heures et durées placées par glisser sont arrondies au quart d'heure. **[choix Claude]**
- Durée minimale d'un bloc : 15 min ; maximale : jusqu'à la fin de la plage affichée. **[choix Claude]**
- Le choix Liste / Timeline est retenu **sur l'appareil** (localStorage `focus.todayView`), pas synchronisé. **[choix Claude]**
- Planifier un autre jour crée d'abord les occurrences des tâches récurrentes de ce jour (`ensureOccurrences(day)`), pour qu'on puisse les placer. Déplacer une occurrence ne change **que ce jour-là**. **[choix Claude]**

### 5.2 L'écran

```
Mercredi 10 décembre             ‹  ›
[ Liste | Timeline ]
Priorités · Focus · Coach         (aujourd'hui seulement)

À placer (2) : Courses · Mail
Ce soir (1)  : Linge
07:30 ▒▒ Routine du matin
08:00 ██ Sport               45 min
09:00 ████ Rapport           1 h
      ║ Focus 25 min ✓
────── maintenant 10:12 ──────
11:00 █ Banque               15 min
```

- **Bascule** `SegmentedControl` Liste | Timeline sous le titre du jour. En mode Liste, Aujourd'hui ne change pas.
- **Changer de jour** : en mode Timeline, deux `IconButton` « Jour précédent » / « Jour suivant » à côté du titre, et un bouton « Aujourd'hui » quand on n'est pas sur aujourd'hui. Pas de limite vers le futur ; vers le passé, la timeline est en lecture seule (on peut regarder, pas déplacer). **[choix Claude]**
- **Sur un autre jour** que aujourd'hui : on garde le titre, la timeline et « À placer » ; les priorités, le bouton Focus, le coach, les bannières, les habitudes en liste et les sections Demain / Cette semaine / Plus tard sont cachés. **[choix Claude]**
- **Sur aujourd'hui** en mode Timeline : priorités, Focus, coach, bannières et la section Habitudes restent au-dessus ; les listes Matin / Après-midi / Soir sont remplacées par la timeline ; Demain / Cette semaine / Plus tard restent en dessous. **[choix Claude]**
- **Plage affichée** : de la fin des heures de silence (`quietEnd`, 07:30 par défaut) au début (`quietStart`, 22:00), élargie à l'heure pleine pour qu'elle commence et finisse sur une ligne d'heure. Si un bloc tombe hors de cette plage, la plage s'élargit pour le montrer. **[choix Claude]**
- **Échelle** : 1 h = 64 px (1 min ≈ 1,07 px), une ligne par heure, un trait léger par demi-heure. **[choix Claude]**
- **Ligne « maintenant »** (aujourd'hui seulement), mise à jour chaque minute (`useNow`). À l'ouverture, la timeline défile pour montrer la ligne « maintenant » (aujourd'hui) ou le premier bloc (autre jour). **[choix Claude]**
- **Blocs de tâches** : titre, heure de début–fin, durée ; une case à cocher ; la priorité marquée comme dans la liste ; une tâche faite est barrée et atténuée. Une tâche dont la fin est passée et qui n'est pas cochée est marquée « en retard ». **[choix Claude]**
- **Chevauchements** : les blocs qui se chevauchent se partagent la largeur, côte à côte (colonnes calculées par groupe de chevauchement). **[choix Claude]**
- **Priorités** : sur la timeline, les priorités du jour sont des blocs comme les autres (marquées comme priorités), ou des puces dans « À placer » si elles n'ont pas d'heure. Sur aujourd'hui, elles apparaissent donc à la fois en cartes en haut et sur la timeline : c'est voulu, la timeline montre toute la journée. **[choix Claude]**
- **Routines et habitudes** (choix d'Evan) : une routine ou une habitude qui a une heure de rappel et qui est prévue ce jour apparaît comme un bloc de 15 min, d'un style différent (fond hachuré / teinte douce). Une routine montre ses habitudes, chacune cochable **aujourd'hui seulement** (sur un autre jour, elles sont affichées sans case : cocher un jour futur fausserait les séries et le bilan). Une habitude d'une routine déjà affichée à la même heure n'est pas répétée (même règle que les rappels). **Elles ne se glissent pas** : leur heure vaut pour tous les jours et se règle dans Habitudes ; un tap ouvre la fiche de l'habitude ou de la routine. **[choix Claude]**
- **Sessions Focus** (choix d'Evan) : les sessions terminées ou en cours de ce jour apparaissent en fine bande sur le bord gauche de la colonne, de `startedAt` à leur fin réelle, avec « Focus 25 min ». Lecture seule. **[choix Claude]**
- **Ce soir** (choix d'Evan) : une deuxième bande sous « À placer », « Ce soir (n) », avec les tâches ouvertes de ce jour marquées `evening`. Elles se glissent sur une heure comme les puces d'« À placer » (et perdent alors la marque). Elles n'ont **ni notification de début ni question de fin** tant qu'elles n'ont pas d'heure. En mode Liste, elles restent dans la section « Soir » comme aujourd'hui. **[choix Claude pour le détail]**
- **À placer** (choix d'Evan) : bande en haut de la timeline, avec les tâches ouvertes de ce jour sans heure et sans marque « Ce soir » (hors tâches récurrentes modèles), en puces. Une puce se glisse sur la timeline ; un tap ouvre la fiche « Placer » (5.3). Vide : la bande disparaît. **[choix Claude]**
- **Toucher un créneau vide** : ouvre la feuille d'ajout de tâche, datée de ce jour, avec l'heure du créneau (arrondie au quart d'heure) déjà remplie. **[choix Claude]**
- **Toucher un bloc de tâche** : ouvre la fiche de la tâche (`TaskSheet`) comme aujourd'hui ; elle a déjà un champ Heure. Les choix de Durée passent de 15 / 30 / 60 / 90 min à 15 / 30 / 45 / 60 / 90 / 120 min, et une durée obtenue en glissant qui n'est pas dans la liste (75 min…) s'affiche comme une puce de plus, sélectionnée. **[choix Claude]**

### 5.3 Glisser

- **Gestes** : Pointer Events, un seul code pour le doigt et la souris.
  - **Souris** : le glisser démarre dès que le pointeur bouge de plus de 4 px sur un bloc.
  - **Doigt** : un **appui long de 300 ms** sur un bloc le « soulève » (léger agrandissement, ombre, vibration si `navigator.vibrate` existe) ; avant ça, le doigt fait défiler la page normalement. Si le doigt bouge de plus de 8 px pendant les 300 ms, c'est un défilement et rien n'est soulevé. **[choix Claude]**
- **Déplacer** : le bloc suit le pointeur, son heure s'affiche en direct, arrondie au quart d'heure. Au lâcher, `time` est enregistrée.
- **Redimensionner** : une poignée en bas du bloc change la durée (`estimateMin`), au quart d'heure.
- **Depuis À placer** : une puce soulevée devient un bloc de sa durée qu'on lâche sur une heure.
- **Hors de la timeline** : lâcher ailleurs annule (le bloc revient à sa place). Lâcher une tâche placée sur la bande « À placer » lui retire son heure. **[choix Claude]**
- **Bord de l'écran** : près du haut ou du bas de la zone visible, la page défile toute seule pendant le glisser. **[choix Claude]**
- **Accessibilité** : le glisser n'est jamais le seul moyen ; l'heure et la durée se règlent aussi dans la fiche de la tâche. Chaque bloc a un nom accessible (« Rapport, 09:00 à 10:00 »).

### 5.4 Notifications

Règles dans `_shared/reminders.ts`, donc identiques dans l'Edge Function et dans l'app.

- **Début de bloc** : **toute tâche ouverte du jour qui a une heure** reçoit un rappel à son heure (étape `b`), **en plus** de ses autres rappels (priorité, échéance). Aujourd'hui, seules les tâches sans autre série reçoivent ce rappel (`simple`) ; les priorités placées à une heure n'en recevaient pas. Si un autre rappel de la même tâche tombe dans les 15 minutes avant, il est remplacé par celui-ci. **[choix Claude]**
- **La question sur le bloc précédent** : au début du bloc B, si une tâche A du même jour, ouverte, a fini (heure + durée) **dans l'heure** qui précède le début de B, au plus tard au début de B, le texte devient « C'est l'heure de B. Et A, c'est fini ? » (situation `blockNext`, quelques variantes). S'il y en a plusieurs, A est celle qui a fini le plus tard. Le statut de A est lu au moment de l'envoi. Sinon le texte est celui de `simple`. **[choix Claude]**
- **Fin de bloc** : à la fin d'une tâche A (heure + durée), si elle est encore ouverte et **qu'aucune tâche ne commence entre sa fin et 15 min après**, un rappel « A devait finir à 10:00. C'est fait ? » (étape `e`, situation `blockEnd`). **[choix Claude]**
- **Où mène le tap** : vers la fiche « Où en est A ? » (5.5) quand la notification parle de A (`/?check=A`), sinon vers la tâche B comme aujourd'hui (`/?task=B`). Le titre de la notification reste le titre de B (début) ou de A (fin). **[choix Claude]**
- Les heures de silence s'appliquent comme aujourd'hui. Les clés de `reminder_log` des étapes `b` et `e` **contiennent l'heure visée** (`task:<id>:<jour>:b@10:15`) : un bloc déplacé, décalé ou replacé est à nouveau annoncé à sa nouvelle heure, et une heure déjà annoncée ne l'est pas deux fois. Comme aujourd'hui, un rappel n'est envoyé que dans les 10 minutes qui suivent son heure, donc glisser un bloc vers une heure passée n'envoie rien. **[choix Claude]**
- **Plusieurs blocs au même moment** : chaque tâche garde sa notification de début, mais la question « Et A, c'est fini ? » n'est posée que dans une seule (celle de la tâche placée en premier dans la journée, puis par ordre de création). Les rappels de routines et d'habitudes restent séparés, comme aujourd'hui. **[choix Claude]**
- Les tâches des données de rappel gagnent `estimateMin` (la colonne `estimate_min` existe déjà ; l'ajouter aux colonnes lues par `send-reminders`, `TASK_COLUMNS` dans `store.ts`). Il faudra **redéployer l'Edge Function** après le oui d'Evan.

### 5.5 La fiche « Où en est cette tâche ? »

Ouverte depuis la notification (`/?check=<id>`) ou en touchant le marqueur « en retard » d'un bloc.

```
Rapport · prévu 09:00–10:00
Pas encore cochée.

[ Finie ]
[ Encore 15 min ]
[ Plus tard aujourd'hui ]
[ Demain ]
```

- **Finie** : coche la tâche.
- **Encore 15 min** : la durée de la tâche augmente de 15 min, et **les tâches suivantes du même jour qui ont une heure et qui ne sont pas faites** sont décalées de 15 min, en chaîne seulement tant qu'elles se chevaucheraient (une tâche séparée par un trou assez grand ne bouge pas). Les routines et habitudes ne bougent pas. Si un décalage ferait passer une tâche après minuit, elle s'arrête à 23:45. **[choix Claude]**
- **Plus tard aujourd'hui** : la tâche perd son heure et retourne dans « À placer ». **[choix Claude]**
- **Demain** : la tâche part à demain, sans heure, comptée comme reportée (comme le bilan). **[choix Claude]**
- Si la tâche est déjà faite, supprimée ou abandonnée quand la fiche s'ouvre, la fiche dit « C'est déjà réglé. » et se ferme. **[choix Claude]**

## 6. Critère de fin

Evan planifie demain le soir et aujourd'hui le matin en glissant ses tâches sur des heures, sur l'iPhone et sur le Mac ; il reçoit au début de chaque bloc « C'est l'heure de B. Et A, c'est fini ? » quand A n'est pas cochée, et la fiche lui permet de décaler la suite en un geste.

## 7. Laissé au constructeur

Découpage en composants et fichiers, calcul des colonnes de chevauchement, détails visuels dans le style Encre (couleurs, ombres, hachures), textes exacts des variantes `blockNext` / `blockEnd` dans le ton du coach actuel, stratégie de tests (logique pure testée à part : positions, arrondis, chevauchements, décalage en chaîne, nouvelles règles de rappel).
