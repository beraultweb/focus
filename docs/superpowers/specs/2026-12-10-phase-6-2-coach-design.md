# Phase 6.2 — Un coach qui secoue

> Date : 2026-12-10 · Besoin : Evan · Rédaction : Claude
> Phase 6 = 6.1 (la timeline, livrée) puis 6.2 (ce coach). Pas d'IA, pas d'API, rien de payant.

## 1. Intention

Evan veut un coach qui le **bouge** : qui lui dit franchement quand une tâche traîne, quand il lâche une routine, quoi attaquer maintenant, et qui le félicite quand c'est bien. Le coach actuel parle juste, mais poliment (« exigeant mais bienveillant, jamais culpabilisant », phase 3), et il se tait dans beaucoup de situations : aucune priorité choisie, rien de coché à midi, une tâche repoussée encore et encore, une routine abandonnée.

Le coach reste **à règles** : des situations reconnues à partir des données de l'app, et pour chacune quelques phrases écrites à la main.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Un ton **cash, sans gros mots**, partout : les ~130 phrases actuelles sont réécrites, les nouvelles suivent le même ton.
- Le ton **monte d'un cran** quand la situation dure (une tâche qui traîne depuis 3 semaines est secouée plus fort qu'une qui traîne depuis 1 semaine).
- De nouvelles situations, sur l'écran Aujourd'hui et, pour les plus importantes, en notification (§5).
- « Quoi faire maintenant » : une suggestion qui tient compte du temps libre et de la durée des tâches.

**Non-objectifs**

- Pas d'IA, pas d'appel à un service extérieur, pas d'apprentissage des habitudes d'Evan.
- Pas de nouvel écran, pas de nouveau réglage de ton (le réglage « Insistance » existant suffit, §6).
- Pas de planification automatique : le coach suggère, il ne déplace rien.

**Anti-objectifs**

- **Le bruit.** Au plus 2 notifications « coach » de plus par jour (réglage « Normale »), jamais pendant les heures calmes. Au-delà, Evan finirait par les ignorer.
- **L'insulte ou le mépris.** Cash veut dire direct, pas humiliant : pas de gros mots, pas d'attaque sur la personne (« t'es nul »), on parle de ce qui est fait ou pas fait.
- **Le harcèlement sur ce qui peut attendre.** Une tâche dont l'échéance est à plus de 2 jours n'est pas « en retard ». Une tâche « Un jour » mise de côté exprès n'est signalée qu'une fois par semaine.

## 3. Contraintes

- Les règles vivent dans le moteur partagé `supabase/functions/_shared/` (coach.ts, reminders.ts et un nouveau module), écrit une fois et utilisé par l'app (écran Aujourd'hui) et par la fonction `send-reminders` (notifications, cron chaque minute). C'est déjà ainsi que fonctionnent les rappels.
- Une app web installée sur iPhone ne peut pas programmer de notifications locales : toute notification part du serveur.
- Les clés `reminder_log` garantissent qu'une notification ne part qu'une fois ; elles servent aussi à compter le plafond du jour.
- Fuseau horaire, heures calmes et réglages d'heures (`morningTime`, `afternoonTime`, `lateAfternoonTime`, `quietStart`, `quietEnd`) sont ceux de `settings`.
- Français, tutoiement, pas d'emoji (règle Encre).

## 4. Approches

1. **Retenue : étendre le moteur partagé.** Les nouvelles situations sont des règles pures dans `_shared`, testées une fois, appelées par l'app pour le message de l'écran et par le serveur pour les notifications. Le serveur lit déjà tâches, habitudes, routines et coches ; il lui faut seulement lire un peu plus loin dans le passé (§7).
2. Écartée : tout calculer dans l'app et programmer les notifications sur l'iPhone. Impossible pour une app web installée sur iPhone.
3. Écartée : une fonction serveur séparée, lancée une fois le matin. Elle referait heures calmes, fuseau, journal et envoi ; deux endroits où les règles pourraient se contredire.

Evan a validé l'approche 1.

## 5. Les situations

Le ton a deux niveaux : **niveau 1** (ferme et direct) et **niveau 2** (cash, plus appuyé). Chaque situation a au moins 3 phrases par niveau. Exemples de ton validés par Evan :

- « 9 jours que « Rapport » traîne. Arrête de tourner autour : tu la fais maintenant. »
- « Deux jours sans ta routine du matin. Tu lâches déjà ? Reprends aujourd'hui. »
- « 3 priorités sur 3. Là, tu assures. »

### 5.1 La tâche qui traîne (écran + notification)

Une tâche **traîne** quand elle est ouverte, pas supprimée, ni modèle ni occurrence d'une tâche récurrente (`templateId` nul : une occurrence ratée relève plutôt de l'habitude, et son âge n'aurait pas de sens), avec un jour prévu (`date` non nulle, aujourd'hui ou avant), et :

- **planifiée depuis 7 jours ou plus** (voir ci-dessous), ou
- repoussée **3 fois ou plus** (`postponedCount`).

**Depuis quand elle est planifiée** (choix d'Evan) : on compte à partir du premier jour où la tâche a reçu une date, pas de sa création. Une tâche restée 3 semaines dans « À trier » puis planifiée aujourd'hui ne traîne pas aujourd'hui. Il faut donc retenir ce jour : une nouvelle colonne `tasks.planned_on` (date, nulle si pas de date), et la même chose dans Dexie.

- Elle prend la **première date prévue** de la tâche : celle qu'elle reçoit à la création, ou en passant de « pas de date » à une date. Une tâche planifiée le 1er pour le 10 compte à partir du 10, pas du 1er, sinon elle « traînerait » le jour même où elle arrive. Changer de date ensuite ne la touche pas, sauf pour l'avancer (on garde la plus ancienne des deux). _(Précision ajoutée en écrivant le plan.)_
- Elle redevient nulle si la tâche repart sans date (« Un jour ») : la remettre de côté exprès remet le compteur à zéro. _(Mon choix.)_
- La migration remplit les tâches existantes qui ont une date : leur date si elle est aujourd'hui ou plus tard, sinon la plus ancienne entre leur date et leur jour de création. _(Mon choix : une tâche ancienne qui traîne vraiment est signalée tout de suite, une tâche à venir ne l'est pas.)_

Une tâche dont l'échéance (`deadlineAt`) est à **plus de 2 jours** ne traîne pas. Une échéance à 2 jours ou moins la fait passer en tête.

Si plusieurs tâches traînent, la **pire** est : d'abord celle dont l'échéance est la plus proche, puis celle repoussée le plus de fois, puis la plus ancienne.

Niveau 1 de 7 à 13 jours (ou 3 à 4 reports), niveau 2 à partir de 14 jours (ou 5 reports).

- **Écran** : message de la pire tâche (ordre §5.9). Toucher le message ouvre la tâche.
- **Notification** : une par jour au plus, à `morningTime`, pour la pire tâche. Toucher ouvre la tâche.

### 5.2 Les tâches « Un jour » qui dorment (notification + écran, une fois par semaine)

Une tâche sans jour prévu (`date` nulle, pas récurrente, ouverte : « À trier » ou dans un projet) **dort** quand elle a été créée il y a 14 jours ou plus. Une fois par semaine, le **lundi, 30 min après `morningTime`** (pour ne pas tomber à la même minute que la tâche qui traîne), le coach signale la plus vieille : « Ça fait 3 semaines qu'elle dort dans À trier. Planifie-la ou supprime-la. » Le même message est sur l'écran ce lundi-là. _(Le lundi est mon choix : début de semaine, juste après le bilan du dimanche.)_

### 5.3 Habitude ou routine ratée (notification + écran)

Une habitude est **ratée** un jour où elle était prévue (`days`) et n'a pas été cochée. Les jours non prévus ne comptent pas. Une routine est ratée un jour où aucune de ses habitudes prévues n'a été cochée.

- À partir de **2 jours prévus ratés d'affilée** (hier et le jour prévu d'avant) : niveau 1 ; 4 ou plus : niveau 2.
- La règle ne s'applique qu'**un jour où l'habitude est prévue** : on ne peut reprendre qu'un jour prévu. Un jour non prévu, ni notification ni message. _(Mon choix.)_
- **Notification** : si l'habitude (ou la routine) a déjà une heure de rappel, c'est ce rappel du jour qui prend le texte « ratée », sans notification en plus ; il ne compte pas dans le plafond (§6), puisque c'est une notification qui partait déjà. Sinon, une notification à `afternoonTime`, une par jour au plus pour l'ensemble des habitudes ratées (la routine d'abord, puis l'habitude ratée depuis le plus longtemps). _(Mon choix : réutiliser le rappel existant évite d'en envoyer deux.)_
- **Écran** : tant que ce n'est pas coché aujourd'hui.

### 5.4 Aucune priorité choisie (écran)

À partir de `morningTime` + 2 h (10 h par défaut), s'il n'y a aucune priorité aujourd'hui alors qu'il y a des tâches : « 10 h et pas une seule priorité. Choisis tes 3, maintenant. »

### 5.5 Rien de coché à midi (écran)

À partir de 12 h, s'il y a des tâches aujourd'hui et qu'aucune n'est cochée.

### 5.6 Quoi faire maintenant (écran, sa propre ligne)

La suggestion n'entre pas en concurrence avec le message du coach (§5.9) : elle a **sa propre ligne**, juste sous le message, « Maintenant : Banque (15 min) — tu as 40 min avant 14 h ». Sinon l'ordre de §5.9 la cacherait presque tout l'après-midi. _(Mon choix.)_

Pendant la journée (entre la fin des heures calmes et `quietStart`), le coach regarde :

- le **temps libre** : jusqu'au début du prochain bloc de la timeline aujourd'hui, ou jusqu'à `quietStart` s'il n'y en a pas ;
- les **tâches ouvertes d'aujourd'hui sans heure** (« À placer »), plus les tâches qui traînent (§5.1) même prévues un jour passé, et leur durée (`estimateMin`, 30 min si vide).

Il propose une tâche, dans cet ordre :

1. une tâche qui traîne (§5.1) et qui rentre dans le temps libre ;
2. sinon une priorité ouverte qui rentre ;
3. sinon la plus longue tâche qui rentre (« commence par la plus longue tant que tu as le temps »).

S'il y a moins de 15 min de libre, ou rien qui rentre, pas de suggestion. Exemple : « Tu as 40 min avant 14 h. Fais Banque (15 min), pas Rapport. » Toucher la suggestion ouvre la tâche.

### 5.7 Reprise après une journée ratée (écran)

Le matin (avant `afternoonTime`), si hier au moins une tâche était prévue et que moins de 40 % ont été faites : un message de reprise, direct mais tourné vers aujourd'hui (« Hier, c'était pas ça. Aujourd'hui tu repars : une priorité, tout de suite. »).

### 5.8 Bravo (écran, et notification pour les paliers)

- **Priorités** : toutes les priorités du jour faites (existe déjà, réécrit).
- **Paliers de série** : une habitude qui atteint 7, 30 ou 100 jours de série aujourd'hui. Écran seulement, le jour même (choix d'Evan : il vient de cocher dans l'app, une notification ferait doublon).

### 5.9 Un seul message sur l'écran : l'ordre

Le message d'Aujourd'hui reste unique. La première situation vraie l'emporte :

1. Échéance dans moins de 3 h (existe).
2. Tâche qui traîne (§5.1).
3. Habitude ou routine ratée (§5.3).
4. Aucune priorité choisie (§5.4).
5. Priorité pas faite l'après-midi (existe).
6. Rien de coché à midi (§5.5).
7. Série en jeu en fin d'après-midi (existe).
8. Palier de série atteint aujourd'hui (§5.8).
9. Tâches « Un jour » qui dorment, le lundi (§5.2).
10. Reprise après une journée ratée (§5.7).
11. Matin (existe).
12. Bravo priorités (existe).

« Quoi faire maintenant » (§5.6) est à part, sur sa propre ligne.

## 6. Les notifications du coach

- **Nouvelles notifications** : tâche qui traîne (§5.1), habitude/routine ratée sans heure de rappel (§5.3), tâches qui dorment le lundi (§5.2).
- **Plafond par jour** selon le réglage « Insistance » existant : Douce 1, Normale 2, Coup de pied 3. _(Mon choix.)_
- **Le choix se fait le matin**, à `morningTime` : le coach regarde toutes les candidates du jour et en retient au plus le plafond, dans cet ordre : tâche qui traîne, habitude ratée, tâches qui dorment. Chacune part ensuite à son heure (§5). Une retenue qui n'a plus lieu d'être à son heure (l'habitude a été cochée entre-temps) ne part pas, et sa place n'est pas donnée à une autre. _(Mon choix : simple, prévisible, et jamais plus que le plafond.)_
- Le plafond ne compte que ces notifications « coach » : les rappels d'échéance, de priorité, d'habitude à heure fixe, de blocs, de Focus et de bilan gardent leurs règles actuelles.
- Jamais pendant les heures calmes ; une notification prévue dans les heures calmes est perdue pour ce jour.
- L'insistance « Douce » garde aussi le ton au **niveau 1**, dans les notifications comme sur l'écran ; « Normale » et « Coup de pied » montent au niveau 2. _(Mon choix.)_

## 7. Ce que le serveur doit lire en plus

Aujourd'hui `send-reminders` charge les tâches d'hier à demain, les échéances proches, les modèles récurrents et les coches depuis hier. Il faut en plus :

- les tâches **ouvertes** avec un jour prévu antérieur, avec `planned_on` (nouvelle colonne, §5.1) et `postponed_count` (colonne existante, à ajouter aux colonnes lues et à `RTask`) ;
- le `created_at` des habitudes (pour ne pas compter de jours ratés avant leur création, comme `streakOf`) ;
- les tâches ouvertes **sans jour** créées il y a 14 jours ou plus (le lundi seulement) ;
- les coches d'habitudes sur assez de jours pour trouver 2 à 4 jours prévus ratés (15 jours : une habitude prévue une fois par semaine et ratée 2 fois remonte à 14 jours) ;
- le journal `reminder_log` du jour pour compter le plafond ; la notification hebdomadaire a une clé avec la semaine (`coach:sleepy:<lundi>`).

## 8. La réécriture du catalogue

Toutes les phrases de `CATALOG` (coach.ts) sont réécrites dans le ton cash, sans gros mots. Les moments de relance (échéances, priorités, après échéance, bilan bas, projet à l'arrêt, blocs) deviennent plus directs. Les moments calmes (pause Focus, bravo, bilan haut, demain planifié) restent chaleureux, mais plus vivants. Le texte en en-tête de coach.ts (« demanding but kind, never guilt ») est remplacé par la nouvelle règle de ton. Les tests qui épinglent des phrases sont mis à jour.

## 9. Fin

La phase est finie quand :

- les phrases sont réécrites et les nouvelles situations ont leurs phrases aux deux niveaux ;
- l'écran Aujourd'hui montre le bon message selon l'ordre §5.9, y compris « quoi faire maintenant » ;
- les notifications « coach » partent au bon moment, avec le plafond, et jamais deux fois ;
- tout est testé (règles pures en priorité), puis déployé (`send-reminders`) avec l'accord d'Evan.

## 10. Laissé au constructeur

- Le découpage des fichiers dans `_shared` et la forme exacte des données passées par l'app à `coachOfMoment`.
- Les phrases elles-mêmes, dans le ton validé et sous les règles de §2.
- Comment l'app trouve les coches passées et les tâches anciennes (Dexie), tant que c'est la même règle que le serveur.
