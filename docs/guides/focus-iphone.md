# Focus sur iPhone : mode Concentration et Raccourci

Quand tu lances une session dans Focus sur l'iPhone, l'app ouvre un **Raccourci**. Ce Raccourci active un **mode Concentration** jusqu'à la fin de la session et lance ta musique de travail. Quand tu arrêtes la session, il le désactive.

À faire une fois, environ 10 minutes.

---

## 1. Créer le mode Concentration « Focus »

1. **Réglages** → **Concentration** → **+** → **Personnalisé**.
2. Nom : `Focus`. Choisis une icône et une couleur, puis **Suivant**.
3. **Notifications autorisées** :
   - Personnes : ajoute seulement celles qui doivent pouvoir te joindre (famille, travail urgent).
   - Apps : ajoute **Focus** (sinon tu ne recevras pas la fin de session).
4. **Écrans** (facultatif mais efficace) : choisis une page d'accueil qui ne contient **que** tes apps de travail.
5. **Filtres de concentration** (facultatif) : ajoute un filtre **Safari** sur un groupe d'onglets « Travail ». Pendant la session, Safari n'affiche que ce groupe.

## 2. Créer le Raccourci

Le Raccourci reçoit un nombre de minutes : `25` lance 25 minutes, `0` arrête.

1. Ouvre l'app **Raccourcis** → **+** (nouveau raccourci).
2. Renomme-le `Focus` (touche le nom en haut). Le nom doit être le même que dans Focus → **Réglages** → **Focus** → **Nom du Raccourci**.
3. Ajoute ces actions, dans cet ordre (tape leur nom dans la barre de recherche des actions) :
   1. **Obtenir les nombres de l'entrée** → touche « Entrée » et choisis **Entrée du raccourci**.
   2. **Si** → condition : **Nombres** · **est** · `0`.
   3. Dans le **Si** : **Définir Concentration** → **Désactiver** · **Focus**.
   4. Dans le **Sinon** :
      - **Ajuster la date** → **Ajouter** · **Nombres** · **minutes** · à **Date actuelle**.
      - **Définir Concentration** → **Activer** · **Focus** · **Jusqu'à** · **Heure** → choisis **Date ajustée**.
      - **Lire la musique** → choisis ta playlist de travail (facultatif).
   5. Laisse **Fin si** à la fin.
4. Touche **ⓘ** en bas → active **Recevoir l'entrée de** et choisis **Texte**. Puis **OK**.

Pour tester : dans Focus, lance une session de 25 minutes. La première fois, iOS demande d'autoriser Focus à ouvrir Raccourcis : accepte. Le mode Concentration s'allume et la musique part. L'app Raccourcis s'ouvre un instant : reviens dans Focus.

## 3. Couper la musique à la fin (facultatif)

1. **Raccourcis** → **Automatisation** → **+** → **Concentration**.
2. Choisis **Focus** → **Lorsque désactivé** → **Exécuter immédiatement**.
3. Action : **Lire/mettre en pause** → **Mettre en pause**.

## Ce qu'il faut savoir

- **Les pauses ne rallongent pas le mode Concentration.** Si tu fais une pause de 5 minutes, il s'éteint 5 minutes avant la fin de la session. La notification de fin arrive quand même à l'heure.
- **Arrêter depuis l'ordinateur ne l'éteint pas.** Le Raccourci ne tourne que sur l'iPhone : si tu arrêtes la session sur le PC, le mode Concentration reste allumé jusqu'à l'heure prévue. Éteins-le depuis le Centre de contrôle.
- Sur le PC ou le Mac, aucun Raccourci ne s'ouvre : c'est l'extension Chrome qui bloque les sites ([focus-chrome.md](focus-chrome.md)).
