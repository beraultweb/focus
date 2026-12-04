# FocusTimer

Minuteur plein écran d'une session focus ; le consommateur fournit `total` et `remaining` (secondes), `running`, `task`, et au besoin `phase`, `sub`, `onToggle`, `onStop`.

- Toujours sur `focus-bg` (sombre dans les deux thèmes) avec `on-focus` : l'écran tranche avec le reste et ne distrait pas.
- Chiffres en style `timer` (tabulaires) ; anneau accent qui se vide ; la tâche en cours dessous, en `body-lg`.
- `phase` : « Focus · 2 / 4 » ou « Pause » ; `sub` : état du blocage (« Mode Concentration activé », « Extension Chrome active »).
- Deux contrôles seulement : arrêter et pause/reprendre (bouton principal accent). Pas de liste de tâches, pas de notifications pendant la session.
- Choisir la durée avant, avec SegmentedControl (25 / 5, 50 / 10, 90 / 15).
