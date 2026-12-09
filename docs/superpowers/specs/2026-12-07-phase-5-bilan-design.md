# Focus — phase 5 : bilan, projets, semaine — design

> Date : 2026-12-07 · Besoin : Evan · Rédaction : Claude
> Complète la spec générale [2026-12-03-app-focus-design.md](2026-12-03-app-focus-design.md) (§5.3 `day_reviews`, §5.5 Bilan, §5.7 coach, §6 phase 5), qui reste l'autorité sauf là où ce document la remplace explicitement (projets et semaine, ajoutés par Evan ; onglet Boîte renommé, §4.2). S'appuie sur les phases 3 (notifications) et 4 (sessions focus). Les éléments marqués **[choix Claude]** sont des décisions laissées au constructeur ; Evan peut les contester.

## 1. Intention

Evan procrastine. Ce qui le fait avancer : savoir exactement quoi faire, et ne rien laisser glisser. La phase 5 ferme la boucle de la journée et de la semaine :

- **le soir**, il voit ce qu'il a accompli, décide du sort de chaque tâche non faite, et prépare demain ;
- **ses projets** (exemple d'Evan : « Agence IA ») sont des listes de tout ce qu'il y a à faire, **écrites à l'avance** pour ne pas procrastiner ; il veut voir ce qui est fait, ce qui reste et le temps investi ;
- **la semaine**, il regarde son bilan complet et prépare la suivante en choisissant dans ses projets.

Le coach IA, la vue timeline et le partage en lecture (options de la spec §6) ne font **pas** partie de cette phase (décidé par Evan).

**Fini quand** : Evan fait son bilan du soir et planifie demain dans l'app ; ses projets lui montrent ce qui est fait, ce qui reste et son temps de focus ; le dimanche, il voit sa semaine et prépare la suivante à partir de ses projets.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Bilan du soir complet : %, priorités, focus, habitudes, chaque tâche non faite décidée (spec §5.5).
- « Planifier demain » juste après (spec §5.5).
- Une notification à l'heure du bilan (`review_time`, réglage déjà présent depuis la phase 3).
- Projets : liste ordonnée de tâches, datées ou non, avec avancement et temps de focus (demande d'Evan).
- Les prochaines tâches des projets proposées au moment de planifier demain (décidé par Evan : « un mix des deux »).
- Bilan de la semaine et préparation de la semaine suivante (décidé par Evan : « soir et semaine », « aussi préparer »).

**Non-objectifs**

- Coach IA, vue timeline, partage en lecture : plus tard, une phase chacune.
- Mesurer le temps hors sessions Focus : le temps investi = minutes de focus.
- Statistiques au mois ou à l'année.
- Sous-projets, étiquettes, dépendances entre tâches.

**Anti-objectifs** (spec §2, toujours valables)

- Une tâche non faite qui glisse **en silence** : chaque soir et chaque fin de semaine, tout ce qui reste demande une décision.
- Une notification de bilan qu'on apprend à ignorer : **une seule** par soir, qui n'insiste pas.
- Un bilan qui culpabilise : le coach constate et propose, il ne fait pas la morale.
- Plus de 2–3 tapotements pour décider d'une tâche ou la prévoir pour demain.

## 3. Contraintes

Celles de la spec générale (§3) et des phases précédentes : français, tutoiement, pas d'emoji dans les textes ; local-first (Dexie + outbox), toute table synchronisée a les colonnes communes et le trigger « la dernière modification gagne » ; règle des 3 priorités (app + trigger) ; offres gratuites seulement ; tests (Vitest, PGlite pour les migrations).

## 4. Approches

### 4.1 Découpage (choisi par Evan)

- **A. Trois étapes, une PR chacune, testée par Evan avant la suivante : soir → projets → semaine.** Retenue : le bilan du soir sert tout de suite, les projets se branchent dessus, la semaine utilise les deux.
- B. Tout d'un bloc : écartée, rien à tester avant la fin et une erreur du bilan du soir se recopierait dans la semaine.
- « Projets d'abord » : écartée, le bilan du soir est l'usage quotidien et c'est là que les projets proposent leurs tâches.

Chaque étape a son plan (`docs/superpowers/plans/`), écrit quand la précédente est validée par Evan. Ce document les couvre toutes les trois ; les détails des étapes 2 et 3 peuvent être ajustés après l'usage de l'étape 1.

### 4.2 Projets : calendrier ou liste ordonnée (choisi par Evan : les deux)

Une tâche de projet peut être datée tout de suite (elle apparaît sur Aujourd'hui le bon jour) ou rester dans la liste ordonnée « à planifier », d'où le bilan du soir et la préparation de la semaine la font sortir.

### 4.3 Où vivent les projets **[choix Claude, validé par Evan]**

L'onglet **Boîte** devient **Projets** : la boîte de réception en haut, renommée « À trier », puis les projets. On garde 5 onglets.

---

## 5. Étape 1 — Le bilan du soir

### 5.1 Quel jour le bilan montre

- **Pour le bilan, la journée finit à 4 h du matin** (décidé par Evan) : entre minuit et 3 h 59, le « jour du bilan » est encore la veille, et « demain » dans « Planifier demain » est le jour qui vient de commencer. Seul le bilan suit cette règle : l'écran Aujourd'hui et le reste de l'app changent de jour à minuit comme avant.

- L'onglet **Bilan** montre le bilan du **jour du bilan** (le jour en cours, à 4 h près), à toute heure (les chiffres sont vivants jusqu'à la validation). **[choix Claude]**
- Si **hier** n'a pas de bilan validé et qu'il y a des tâches ouvertes datées d'avant aujourd'hui, l'onglet ouvre d'abord le **bilan d'hier** (« Bilan d'hier »), puis propose celui du jour une fois validé. Les jours plus anciens sans bilan restent sans bilan : leurs tâches non faites sont reprises par le bilan d'hier (§5.3).
- Sur **Aujourd'hui**, le bloc actuel « Pas encore fait » est remplacé par un bandeau en haut : « Bilan d'hier à terminer · N tâches à décider », qui ouvre l'onglet Bilan sur hier. Il s'affiche tant qu'il reste des tâches ouvertes datées d'avant aujourd'hui (règle actuelle de `listOverdueTasks` : les occurrences de tâches récurrentes manquées n'en font pas partie).

### 5.2 Le haut du bilan

```
Bilan · lundi 7 décembre
████████░░  72 %
Priorités 2/3 · Focus 1 h 15 · Habitudes 4/5
Coach : « … »
```

- % du jour : la règle existante (`dayProgress`, spec §5.5).
- Priorités : faites / priorités du jour non abandonnées.
- Focus : minutes de focus du jour (`focusMinutesOn`, phase 4), au format « 1 h 15 » / « 40 min ».
- Habitudes : faites / prévues ce jour.
- Coach : une phrase selon le %, du catalogue partagé (nouvelles situations `reviewHigh` ≥ 80 %, `reviewMid`, `reviewLow` < 40 %, `reviewEmpty` quand rien n'était prévu ; 3 variantes chacune, sans emoji, ton bienveillant). **[choix Claude pour les seuils]**

### 5.3 Décider les tâches non faites

> **Remplacé le 2026-12-09** (avec le §5.4) par [un bilan sur un seul écran](2026-12-09-bilan-simple-design.md) : les tâches non finies passent au jour suivant par défaut, un seul bouton « C'est prêt ».

- « À décider (N) » liste les tâches **ouvertes datées du jour du bilan ou avant** (même filtre que `listOverdueTasks`, étendu au jour du bilan), avec `ReviewItem` (Encre) :
  - **Reporter** : la tâche passe au lendemain du jour du bilan, **jamais avant aujourd'hui** (le bilan d'hier fait le matin reporte à aujourd'hui).
  - **Replanifier** : une petite feuille avec « Demain », un champ date, et « À trier » (boîte ; à l'étape 2, une tâche de projet retourne dans la liste « à planifier » de son projet).
  - **Abandonner** : statut `dropped` (existant).
- Une décision s'applique tout de suite (la tâche quitte la liste). Si le jour d'arrivée a déjà 3 priorités, la tâche perd son étoile (règle existante de `moveTask`).
- **Compteur de reports** : chaque Reporter / Replanifier vers une date plus tardive incrémente `tasks.postponed_count` (nouvelle colonne, `int not null default 0`). Il ne sert qu'à l'étape 3 (« reportées plusieurs fois ») mais est enregistré dès maintenant pour avoir l'historique.
- **« Valider le bilan »** est grisé tant que N > 0, avec « Encore N à décider ». Valider enregistre le bilan (§5.6).
- **Un bilan validé n'est jamais rouvert ni réécrit.** Une tâche ajoutée à un jour après sa validation, ou arrivée en retard par la synchro, est reprise par le **bilan du jour en cours** : sa liste « À décider » contient toutes les tâches ouvertes datées de ce jour ou avant. Le bandeau d'Aujourd'hui et l'onglet ouvrent donc le bilan d'hier seulement s'il n'est pas validé, sinon celui du jour. **[choix Claude]**

### 5.4 Planifier demain

Après la validation, le même écran passe à « Demain · mardi 8 » (« demain » = lendemain du jour du bilan ; pour le bilan d'hier fait le matin, c'est aujourd'hui) :

- **Priorités** : les 3 emplacements ; toucher l'étoile d'une tâche de demain la rend prioritaire (`setPriority`, limite de 3 et message du coach existants).
- **Tâches de demain**, dont celles reportées ce soir ; bouton **Ajouter** (`QuickAdd` daté de demain).
- **Depuis À trier** : les tâches de la boîte, chacune avec un bouton « Demain ». **[choix Claude]** (à l'étape 2 s'ajoute « Prochaines de tes projets », §6.4.)
- **Échéances** de demain (tâches dont `deadline_at` tombe ce jour-là) et **habitudes** prévues demain (noms), en lecture.
- **« C'est prêt »** enregistre `planned_at` et affiche un écran de fin avec une phrase du coach (situation `reviewPlanned`). Planifier demain est facultatif : on peut quitter l'écran après la validation.

### 5.5 La notification du soir

- À `review_time` (21 h par défaut), **une** notification par jour si le bilan du jour n'est pas validé : situation `reviewEvening` du coach, `url: '/?review=1'` (ouvre l'onglet Bilan). Même mécanisme que les rappels (cron, `reminder_log`, clé `review::<date>:evening`, rattrapage 10 min, heures de silence respectées).
- Pas d'insistance, pas de rappel du lendemain : le bandeau « Bilan d'hier à terminer » s'en charge.

### 5.6 Données

- Table synchronisée **`day_reviews`** (spec §5.3) : `date`, `validated_at`, `planned_at` (nullable), `summary jsonb` (instantané à la validation : `{ percent, done, total, priorities: {done, total}, focusMin, habits: {done, total} }`). Unique (`user_id`, `date`). **`id` déterministe** (UUID v5 de l'id utilisateur et de la date, dans un espace de noms fixe, comme la ligne de réglages) : deux appareils qui valident le même jour hors ligne écrivent la même ligne.
- `tasks.postponed_count` (§5.3).
- Dexie : nouvelle version avec `dayReviews` ; mapping dans le registre de synchro.

---

## 6. Étape 2 — Les projets

### 6.1 Données

- Table synchronisée **`projects`** : `name`, `target_date` (date, nullable), `position`, `status` (`active` | `done` | `archived`).
- `tasks.project_id` (nullable, référence `projects`), `tasks.project_position` (ordre dans le projet).
- Une tâche de projet **sans date** est « à planifier » dans son projet ; elle **n'est pas** dans « À trier ». « À trier » = sans date **et** sans projet.
- Une tâche récurrente peut appartenir à un projet ; ses occurrences héritent du projet. Le modèle et ses occurrences **ne comptent pas** dans « Prochaines », « restantes » ni l'avancement (une occurrence quotidienne ferait baisser la barre chaque jour) ; ils sont listés à part sur la page du projet (« Récurrentes »), et le temps de focus passé sur leurs occurrences compte bien pour le projet. **[choix Claude]**
- **Terminer ou archiver un projet qui a encore des tâches ouvertes** ouvre une question : les remettre dans « À trier » ou les abandonner. Rien ne disparaît sans décision. **[choix Claude]**

### 6.2 L'onglet Projets

```
À trier (4)                                  >
Projets
  Agence IA      ████░░░░  40 %  · 12 restantes · avant le 31 janv.
  Mémoire        ███████░  70 %  · 5 restantes
[+ Nouveau projet]
```

- Avancement = faites / (faites + ouvertes) ; les abandonnées ne comptent pas.
- Les projets terminés ou archivés sont repliés en bas.

### 6.3 La page d'un projet

- En-tête : nom, date cible, barre d'avancement, **temps de focus investi** (total).
- **Prochaines** : tâches ouvertes non datées, dans l'ordre ; on peut les réordonner (boutons monter / descendre ou glisser, au choix du constructeur) et en ajouter à la fin (`QuickAdd` sans date, dans le projet).
- **Prévues** : tâches ouvertes datées, par date.
- **Fait** : tâches faites, de la plus récente à la plus ancienne, avec leur date.
- Modifier le nom et la date cible, terminer, archiver.
- La fiche d'une tâche gagne un champ **Projet**.
- **Temps de focus d'un projet** : pour chaque session, ses minutes de focus sont partagées à parts égales entre ses tâches ; la part d'une tâche va à son projet. **[choix Claude]**

### 6.4 Dans le bilan du soir

- « Planifier demain » gagne **Prochaines de tes projets** : pour chaque projet actif, ses 2 premières tâches à planifier, chacune avec un bouton « Demain ». **[choix Claude : 2]**
- Le coach signale un projet actif qui a des tâches ouvertes mais **aucune datée dans les 7 prochains jours** : « Agence IA : rien de prévu cette semaine. On met quelque chose demain ? » ; et, s'il a une date cible, « 12 tâches restantes, 18 jours » (situations `projectIdle`, `projectTarget`).

---

## 7. Étape 3 — La semaine

### 7.1 Semaine et moment

- Une semaine va du **lundi au dimanche** ; le bilan de la semaine se fait le **dimanche soir**, à la suite du bilan du jour. **[choix Claude ; le jour peut devenir un réglage si Evan le demande]**
- L'onglet Bilan donne accès à **« Ta semaine »** à tout moment, avec des flèches pour les semaines passées.

### 7.2 Ta semaine

```
Ta semaine · 1 → 7 décembre
L  M  M  J  V  S  D
▆  █  ▃  ▇  █  ▂  ·      % de chaque jour (✓ = bilan validé)
Priorités 15/21 · Focus 8 h 40 · Habitudes 82 %
Agence IA   +6 faites · 3 h 20 de focus · 55 %
Mémoire     +2 faites · 1 h 10 · 80 %
Reportées plusieurs fois : « Appeler la banque » (3 fois)
```

- Les chiffres se calculent **sur les données** (tâches, habitudes, sessions), pas sur les résumés enregistrés : un jour sans bilan a quand même son %. Les résumés de `day_reviews` servent d'archive ; le ✓ indique un bilan validé. **[choix Claude]**
- Par projet : tâches faites dans la semaine, focus de la semaine, avancement actuel. (L'avancement « 40 % → 55 % » du croquis de la conversation est remplacé par « +N faites » : l'avancement passé ne peut pas être reconstitué de façon fiable, faute de date d'abandon.)
- « Reportées plusieurs fois » : tâches ouvertes dont `postponed_count` ≥ 3. **[choix Claude]**

### 7.3 Préparer la semaine

```
Préparer la semaine · 8 → 14 décembre
Agence IA
  ☑ Finir le site          [L M M J V S D]
  ☐ Démarcher 10 agences
Échéances de la semaine : Dossier CAF (mardi)
[ C'est prêt ]
```

- Pour chaque projet actif : ses tâches à planifier dans l'ordre ; cocher = « cette semaine » ; toucher un jour = la dater tout de suite.
- Nouvelle colonne `tasks.week_of` (date du lundi) : une tâche cochée sans jour a `week_of` = lundi de la semaine préparée.
- La liste **« Cette semaine »** (tâches ouvertes non datées avec `week_of` = semaine en cours) : proposée **en premier** dans « Planifier demain », et visible sur Aujourd'hui dans une section repliable comme « À venir ». **[choix Claude]**
- Les échéances de la semaine sont rappelées en lecture.

### 7.4 Fin de semaine : rien ne glisse

- La liste « Cette semaine » contient les tâches ouvertes non datées dont `week_of` est la semaine en cours **ou une semaine passée** : une tâche ne sort jamais de la liste toute seule le lundi.
- Si le bilan de la semaine n'a pas été fait le dimanche, il est proposé en rattrapage (« Semaine dernière à terminer », comme le bilan d'hier) jusqu'à ce qu'il le soit ; « Préparer la semaine » prépare alors la semaine **déjà commencée**. Un bilan de semaine validé est enregistré par une ligne `week_reviews` (`week_of`, `validated_at`, id déterministe comme `day_reviews`). **[choix Claude]**

Au bilan de la semaine, les tâches de « Cette semaine » de la semaine finie, encore ouvertes et non datées, demandent une décision : **Garder** (passent à la semaine suivante), **Remettre** dans la liste du projet (`week_of` vidé), **Abandonner**. On ne passe à « Préparer la semaine » qu'une fois tout décidé.

---

## 8. Laissé au constructeur

Composants et découpage du code, textes exacts du coach (dans le ton Encre), détails de la feuille « Replanifier », manière de réordonner les tâches d'un projet, mise en page exacte des écrans dans le style Encre (les croquis ci-dessus donnent le contenu, pas le rendu), noms d'index, stratégie de tests, découpage en tâches de chaque plan.
