# StreakGrid

Historique d'une habitude en grille (colonnes = semaines, lignes = lundi à dimanche) ; le consommateur fournit `days` du plus ancien au plus récent (`done`, `missed`, `skip`, ou `{ state, today: true }`), un `label` et `legend`.

- Sur la fiche d'une habitude, sous le titre et la série actuelle ; 10 à 26 semaines selon la largeur.
- Fait = ink, manqué = surface-200, non prévu = contour `line`, aujourd'hui = anneau accent.
- Pas de dégradé d'intensité : une habitude est faite ou non.
