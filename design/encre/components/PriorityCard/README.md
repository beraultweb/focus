# PriorityCard

Une des 3 priorités du jour : numéro, titre, échéance, case ; le consommateur fournit `rank` (1 à 3), `title`, `deadline`, `deadlineLevel`, `done`, `onToggle`, ou `empty` + `onPick` pour un emplacement libre.

- Toujours en haut de l'écran Aujourd'hui, sous DayProgress, sous le titre de bloc « Priorités » (`title`). Écart `space-3`, plus aéré que les tâches.
- Le numéro en Fraunces accent-text est le seul repère orange permanent de l'écran ; il passe en ink-muted quand la priorité est faite.
- Toujours afficher 3 emplacements : les vides en pointillés (« Choisir une priorité ») rappellent la règle sans bloquer.
- Pas d'icône ni de durée ici : le titre et l'échéance suffisent.
