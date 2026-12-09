# Focus — le bilan de la semaine sur un seul écran — design court

> Date : 2026-12-09 · Besoin : Evan · Rédaction : Claude
> Remplace les §7.3 et §7.4 de la [spec phase 5](2026-12-07-phase-5-bilan-design.md), dans l'esprit du [bilan du soir simplifié](2026-12-09-bilan-simple-design.md). Les §7.1 et §7.2 (semaine du lundi au dimanche, contenu de « Ta semaine ») restent. Approche B choisie par Evan le 2026-12-09 (« B, vas-y ») ; le reste est le choix de Claude.

## Pourquoi

Le dimanche soir, Evan veut voir sa semaine et préparer la suivante sans refaire ce qu'il a rejeté le soir : décider chaque tâche une par une avant de pouvoir avancer, sur plusieurs écrans.

## Approches

- **A. Comme la spec** : « Ta semaine », puis une décision par tâche non faite (Garder, Remettre, Abandonner), puis « Préparer la semaine ». Complet mais long. Écartée.
- **B. Un seul écran, un seul bouton** (choisie) : le résumé en haut, la semaine à préparer en dessous, les tâches pas finies déjà dedans, « C'est prêt ».

## Ce qui est construit

**Accès.** L'onglet Bilan a un choix **Jour | Semaine**. Le bilan de la semaine est **dû** le dimanche (pour la semaine qui finit) et, s'il n'a pas été fait, du lundi au samedi suivants (rattrapage de la semaine dernière, une seule semaine en arrière). Quand il est dû, l'écran du jour une fois prêt montre un bouton « Préparer la semaine » (le dimanche) ou « Terminer la semaine dernière ». **[choix Claude]**

**Ta semaine · 7 → 13 décembre** (flèches pour les semaines passées) :

- 7 barres L M M J V S D : le % de chaque jour, calculé sur les données, et une coche quand le bilan du jour est validé ;
- Priorités 15/21 · Focus 8 h 40 · Habitudes 82 % ;
- une ligne par projet actif ou actif dans la semaine : « Agence IA · +6 faites · 3 h 20 de focus · 55 % » ;
- « Reportées plusieurs fois (n) », replié : tâches ouvertes reportées 3 fois ou plus.

**Préparer** (seulement sur la semaine due, tant qu'elle n'est pas validée). La semaine préparée est celle qui suit la semaine revue : « Semaine prochaine · 14 → 20 décembre », ou « Cette semaine · … » en rattrapage.

- **Pas finies** : tâches de « Cette semaine » encore ouvertes et sans jour. Elles sont déjà dans la semaine préparée ; ✕ les abandonne, « Retirer » les remet dans leur projet (ou À trier).
- **Par projet actif** : ses 5 prochaines tâches, à cocher pour la semaine ; cocher la met dans « Cette semaine » de la semaine préparée, décocher l'en retire.
- **Échéances**, replié : tâches ouvertes avec une échéance dans la semaine préparée, en lecture.
- **C'est prêt** : les pas finies passent à la semaine préparée, le bilan de la semaine est enregistré, l'écran dit « Ta semaine est prête. ».

**Cette semaine.** Une tâche ouverte, sans jour, dont la semaine (`week_of`, le lundi) est la semaine en cours ou une semaine passée. Elle ne sort jamais de la liste toute seule.

- Sur Aujourd'hui : section repliée « Cette semaine (n) », avant « Demain ».
- Dans le bilan du soir : section « Cette semaine », ouverte, en premier, avec un bouton « Demain » par tâche ; ces tâches ne sont plus répétées dans « Prochaines de tes projets ». Le dimanche soir, la semaine qui compte est celle du lendemain.

## Données

- `tasks.week_of date` (null par défaut).
- Table synchronisée `week_reviews` (`week_of`, `validated_at`), une par utilisateur et par semaine, id déterministe comme `day_reviews`.
- Pas de nouvelle fonction serveur ni de notification : la notification du soir reste celle du jour. **[choix Claude]**

## Laissé au constructeur

Mise en page Encre exacte, textes d'aide, découpage du code et des tests.
