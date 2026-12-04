# HabitRow

Une habitude du jour avec sa série et ses 7 derniers jours ; le consommateur fournit `title`, `streak` (jours), `week` (7 valeurs : 1 fait, 0 manqué, null non prévu), `done`, `onToggle`, et au besoin `icon`, `time`.

- Dans la section Habitudes de l'écran Aujourd'hui, ou groupées sous une SectionHeader de routine.
- La série en accent-text, précédée d'un point accent ; à zéro, elle passe en ink-muted (« Pas de série ») sans reproche.
- Les 7 points : ink = fait, surface-200 = manqué, cercle `line` = jour non prévu.
- L'historique complet s'ouvre en StreakGrid.
