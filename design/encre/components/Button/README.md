# Button

Bouton en pilule, en cinq poids ; le consommateur fournit le libellé (children), `onClick`, et au besoin `variant`, `size`, `icon`, `block`.

- `primary` (fond ink, texte on-ink) : l'action principale d'un écran ou d'une feuille. Une seule par vue (« Lancer un focus », « Valider le bilan »).
- `secondary` (surface-100, contour ink 1,5px) : l'alternative à côté d'un primary.
- `accent` (fond accent, texte on-accent) : création uniquement (ajouter une tâche). Jamais à côté d'un autre élément accent.
- `ghost` : actions tertiaires (Plus tard, Annuler).
- `danger` : texte danger, pour Abandonner ou Supprimer ; toujours un verbe explicite.
- `size="lg"` + `block` pour le bouton du bas des feuilles (bilan, planification de demain, onboarding).

À éviter : texte blanc sur l'accent, deux primary dans une vue, Button pour naviguer entre onglets (utiliser TabBar).
