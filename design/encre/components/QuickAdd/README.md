# QuickAdd

Champ d'ajout de tâche en une ligne : taper, (étoile pour prioritaire), Entrée ; le consommateur fournit `onAdd({ title, priority })` et au besoin `placeholder`, `allowPriority`, `autoFocus`.

- Objectif : une tâche créée en 2 tapotements maximum. Ouvrir la feuille d'ajout avec `autoFocus` pour que le clavier sorte directement.
- L'étoile active passe en aplat accent ; refuser une 4e priorité du jour côté app avec un message du coach, pas en désactivant l'étoile sans explication.
- Le texte saisi est en 16px pour éviter le zoom automatique de Safari iOS.
- Placer sous le champ une rangée de Chip pour la date (Aujourd'hui, Ce soir, Demain, Un jour → boîte de réception).
