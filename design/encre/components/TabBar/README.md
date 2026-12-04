# TabBar

Navigation flottante en bas d'écran, 3 à 5 destinations ; le consommateur fournit `items` (`id`, `label`, `icon`, `dot` optionnel), `active` et `onChange`.

- Pour l'app : Aujourd'hui, Boîte, Habitudes, Focus, Bilan.
- Flotte à `space-4` du bas (plus la zone de sécurité iOS : `env(safe-area-inset-bottom)`), `shadow-float`, `radius-lg` ; le contenu défile dessous.
- Onglet actif : emplacement surface-200, libellé ink. Inactifs : ink-subtle.
- `dot` (accent) signale le bilan du soir disponible ; un seul à la fois.
