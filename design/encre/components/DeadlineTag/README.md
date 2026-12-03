# DeadlineTag

Échéance d'une tâche, dont la couleur monte avec l'urgence ; le consommateur fournit le texte (« avant 14 h ») et `level`.

- `calm` (surface-200, ink-muted) : plus de 3 h avant l'échéance.
- `soon` (accent-soft, accent-text) : moins de 3 h.
- `now` (aplat accent, on-accent) : moins d'1 h ; préfixe « Maintenant ».
- `late` (accent-soft, danger) : échéance passée ; préfixe « En retard », jamais la couleur seule.
- Les paliers suivent ceux des rappels qui insistent : le tag et la notification disent la même chose au même moment.
