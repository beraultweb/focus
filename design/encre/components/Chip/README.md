# Chip

Pilule de suggestion ou de choix rapide avec icône optionnelle ; le consommateur fournit le libellé, `icon`, `selected` et `onClick`.

- Usages dans l'app : raccourcis de date dans l'ajout rapide (Aujourd'hui, Ce soir, Demain, Un jour), filtres de la boîte de réception, suggestions du coach.
- Non sélectionnée : surface-100 + `shadow-card`. Sélectionnée : fond ink, texte on-ink (`aria-pressed`).
- En rangée défilante horizontale, écart `space-2` ; laisser la dernière déborder pour signaler le défilement.
- Libellés courts, en minuscules sauf la première lettre.

Pas d'emoji comme icône : utiliser les icônes au trait du bundle.
