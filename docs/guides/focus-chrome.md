# Focus sur l'ordinateur : l'extension Chrome

Pendant une session Focus, l'extension bloque tes sites de distraction dans Chrome (YouTube, réseaux sociaux…). Elle suit la session lancée depuis n'importe quel appareil, iPhone compris, en 30 secondes au plus.

À faire une fois par ordinateur, environ 5 minutes. Marche aussi dans Edge, Brave et Arc.

---

## 1. Installer l'extension

1. Télécharge **`focus-extension.zip`** depuis la [dernière version](https://github.com/beraultweb/focus/releases/latest) (section **Assets**).
2. Décompresse-le dans un dossier que tu ne supprimeras pas, par exemple `Documents/focus-extension`.
3. Dans Chrome, ouvre `chrome://extensions`.
4. Active **Mode développeur** (en haut à droite).
5. Clique sur **Charger l'extension non empaquetée** et choisis le dossier décompressé (celui qui contient `manifest.json`).
6. Épingle l'extension : icône puzzle 🧩 → punaise à côté de **Focus**.

## 2. Relier l'ordinateur à ton compte

1. Dans l'app Focus : **Réglages** → **Focus** → **Relier un ordinateur**.
2. Donne un nom (par exemple `MacBook`) → **Créer le code** → **Copier**.
3. Clique sur l'icône **Focus** dans Chrome, colle le code, puis **Relier**.
4. Chrome demande à l'extension de « lire et modifier » les sites : accepte. Elle en a besoin pour lire l'état de ta session et pour remplacer un site bloqué par sa page « Tu es en session ». Elle n'envoie rien d'autre nulle part.
5. Dans l'app, clique sur **J'ai collé le code**. Le code ne s'affiche qu'une fois : s'il est perdu, relie l'ordinateur à nouveau.

C'est prêt : l'extension affiche « Relié ».

## Pendant une session

- Un site bloqué affiche une page « Tu es en session » avec deux choix :
  - **Retour au travail** ferme l'onglet ou revient en arrière.
  - **J'en ai besoin pour bosser** te laisse passer après 10 secondes, pour ce site et jusqu'à la fin de la session.
- La liste des sites se règle dans **Réglages** → **Focus** de l'app. Elle s'applique sur tous tes ordinateurs.
- Pendant une pause (le bouton Pause, ou la pause entre deux sessions), tout est débloqué.

## Délier ou mettre à jour

- **Délier** : dans l'extension, **Délier cet ordinateur**, ou dans l'app, **Réglages** → **Focus** → **Délier**. Le code ne marche plus.
- **Mettre à jour** : télécharge le nouveau zip, remplace le contenu du dossier, puis clique sur ↻ sous **Focus** dans `chrome://extensions`. Pas besoin de relier à nouveau.

## Ce qu'il faut savoir

- **Seul Chrome est bloqué.** Les apps de l'ordinateur (Discord, Steam, Slack…) et les autres navigateurs ne le sont pas. Pour les apps, utilise l'outil gratuit du système : **Temps d'écran** → **Limites d'app** sur Mac, **Microsoft Family Safety** sur Windows.
- Au démarrage, Chrome peut signaler une extension en mode développeur : c'est normal, garde-la.
- Si l'ordinateur est hors ligne, l'extension garde le dernier état connu jusqu'à l'heure de fin prévue.
