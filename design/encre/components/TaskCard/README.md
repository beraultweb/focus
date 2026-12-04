# TaskCard

Une tâche dans une liste : pastille d'icône, titre, durée, échéance, étapes optionnelles, case ronde ; le consommateur fournit `title`, `onToggle`, `done`, et au besoin `duration`, `deadline`, `deadlineLevel`, `repeat`, `icon`, `tint`, `subtasks`.

- Titre en `body-lg`, durée en `caption`/ink-muted. Faite : barrée, ink-muted.
- `tint="accent"` met en avant la tâche en cours ou la prochaine : une seule par liste.
- La case fait 30px dans une carte de 72px de haut : cocher = 1 tapotement, sans ouvrir la tâche.
- Empilées avec `space-2` sur surface-000, pleine largeur moins les marges `space-4`.

Pas de photo ni d'emoji dans la pastille : une icône au trait.
