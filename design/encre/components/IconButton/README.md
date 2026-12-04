# IconButton

Bouton rond de 48px avec une icône ; le consommateur fournit `label` (obligatoire, lu par VoiceOver), `icon` et `onClick`.

- `tone="float"` (défaut) : disque surface-100 avec `shadow-float`, pour les coins d'écran (menu, plus, ajouter).
- `tone="ink"` : l'action flottante principale, typiquement « Lancer un focus » en bas à droite de l'écran Aujourd'hui.
- `tone="soft"` : disque surface-200 de 32px pour fermer une feuille ou agir dans une carte.

Cible tactile 44px minimum : ne pas réduire la variante float. Trois boutons flottants maximum par en-tête.
