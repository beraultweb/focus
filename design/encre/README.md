Encre est le système visuel de l'app perso de tâches, habitudes, coach et focus : presque tout en noir et blanc, des cartes douces sur un fond blanc cassé, un serif éditorial pour les grands moments, un sans-serif lisible pour le reste, et un seul orange réservé à ce qui exige d'agir. Interface en français, pensée d'abord pour iPhone (PWA ajoutée à l'écran d'accueil), en clair et en sombre.

## Principes

- **L'orange veut dire « maintenant ».** Tout l'écran se construit en `ink`, `ink-muted` et les trois surfaces. `accent` ne sert qu'à ce qui demande une action : numéros des priorités, échéance proche, progression, séries, minuteur. Si tout est orange, plus rien n'insiste.
- **Deux tapotements maximum.** Cocher = 1 tapotement sur la case ronde, sans ouvrir la tâche. Ajouter = bouton + puis QuickAdd avec clavier déjà ouvert. Cibles tactiles de 44px minimum.
- **Exigeant, jamais culpabilisant.** Le retard se dit avec un mot (« En retard ») et une proposition, pas avec du rouge partout.
- **Doux, pas plat.** Cartes sur `surface-000` avec `shadow-card` et grands arrondis. Pas de bordure sauf pour un état (case, sélection, emplacement vide).
- **Serif pour les moments, sans-serif pour agir.** `display`, `title`, `numeral`, `timer` (Fraunces) : au plus un ou deux par écran. Tout ce qui se touche est en DM Sans.

## Contenu et ton

- Français, tutoiement, phrases courtes. Majuscule en début de phrase seulement (« Lancer un focus », « Planifier demain ») ; MAJUSCULES uniquement via le style `label`.
- Heures à la française : « 14 h », « avant 14 h », « 13 h 30 ». Durées : « 25 min », « 1 h 15 ». Compteurs : « 2 / 3 ». Pourcentages : « 42 % » (espace avant %).
- Vocabulaire fixe : Priorités, Boîte de réception (onglet « Boîte »), Habitudes, Routine du matin, Série, Focus, Bilan, Reporter, Replanifier, Abandonner.
- Coach : constater, proposer un petit pas, demander des comptes sans reproche. « Il reste 1 h. 25 minutes suffisent pour un premier jet. » Jamais « Tu as encore procrastiné ».
- Notifications : même vocabulaire et même palier que le DeadlineTag affiché au même moment (doux → direct → très direct → échéance).
- Pas d'emoji dans l'interface. Icônes : celles du bundle (`Encre.Icon`), au trait 1,8px, bouts arrondis.

## Couleur

- Fond de page : `surface-000`. Cartes, feuilles, barre d'onglets : `surface-100`. Remplissages doux, rails vides, onglet actif : `surface-200`. Filets et emplacements vides : `line`.
- Texte : `ink` principal, `ink-muted` secondaire, `ink-subtle` pour placeholders et onglets inactifs sur `surface-100` seulement.
- Accent : en aplat avec `on-accent` (noir, jamais blanc) ; `accent-soft` comme fond teinté ; `accent-text` quand l'orange est du texte. En clair, pas d'accent en trait ou icône directement sur `surface-000`.
- `danger` : en retard, abandon, erreurs ; toujours avec un mot.
- Focus : `focus-bg` + `on-focus`, sombre dans les deux thèmes.
- Thèmes : `light` (Clair) et `dark` (Sombre). Suivre le réglage du système (`prefers-color-scheme`) en posant `data-theme` sur `<html>`, avec un choix manuel dans les réglages. Tous les couples texte/fond cités dans les notes des tokens passent 4,5:1 dans les deux thèmes.

## Typographie

- `display` 44/48 : nom du jour, titre du bilan. Un par écran.
- `headline` 32/38 : titres de feuilles, onboarding, guide d'installation sur iPhone.
- `title` 24/30 : titres de bloc (Priorités, Bilan), pourcentage du jour, états vides.
- `numeral` 28 : numéros des priorités, gros chiffres des statistiques. `timer` 88 : minuteur du focus, chiffres tabulaires.
- `body-lg` 17/24 gras : titres de tâches et d'habitudes. `body` 15/22 : texte, coach, puces. `caption` 13/18 : durées, échéances, dates.
- `label` 12/16, majuscules espacées : pastilles de section, badges. `tab` 11/14 : barre d'onglets.
- Les champs de saisie sont en 16px minimum (sinon Safari iOS zoome).
- Polices hébergées par Google : Fraunces et DM Sans, chargées par `components/bundle.css`. Pour la PWA hors ligne, les mettre en cache dans le service worker ou les auto-héberger.

## Espace, arrondis, élévation

- Base 4px : `space-1` 4 … `space-7` 48. Marge d'écran et padding de carte `space-4` ; entre cartes `space-2` ; entre priorités `space-3` ; entre sections `space-5`.
- `radius-xs` 4 (grille de série), `radius-sm` 12, `radius-md` 20 (tâches, habitudes, coach), `radius-lg` 28 (priorités, feuilles, barre d'onglets, minuteur), `radius-pill` pour tout ce qui se presse.
- `shadow-card` pour les cartes, `shadow-float` pour ce qui flotte. En sombre, les ombres deviennent un filet clair.
- Respecter les zones de sécurité iOS : `env(safe-area-inset-top)` en haut, `env(safe-area-inset-bottom)` sous la barre d'onglets.

## États et mouvement

- Focus clavier : contour `ink` plein 2px, décalé de 2px, sur chaque contrôle (sur `focus-bg` : `on-focus`).
- Pressé : échelle 0,98. Désactivé : opacité 40 %.
- Coché : case pleine `ink` avec coche `on-ink` ; tâche barrée en `ink-muted`.
- Animations courtes (150 à 300 ms) ; respecter `prefers-reduced-motion`.

## Composants

Sur `window.Encre` (React 18) : Button, IconButton, Badge, Chip, SegmentedControl, QuickAdd, SectionHeader, DayProgress, PriorityCard, DeadlineTag, TaskCard, HabitRow, StreakGrid, CoachMessage, FocusTimer, ReviewItem, TabBar. TodayScreen montre l'écran Aujourd'hui assemblé.

Correspondance avec l'app :
- Aujourd'hui : DayProgress, PriorityCard ×3, CoachMessage, SectionHeader + TaskCard, HabitRow, TabBar.
- Ajout rapide : feuille avec QuickAdd + Chip de date.
- Boîte de réception : TaskCard sans date, Chip de filtre.
- Habitudes : HabitRow, fiche avec StreakGrid.
- Focus : SegmentedControl (25 / 5, 50 / 10, 90 / 15), puis FocusTimer plein écran.
- Bilan du soir : DayProgress, ReviewItem par tâche non faite, Button lg « Planifier demain », puis PriorityCard vides à remplir.
- Réglages : SegmentedControl d'insistance (Doux / Normal / Coup de pied).
