# Focus — phase 4 : sessions focus — design

> Date : 2026-12-06 · Besoin : Evan · Rédaction : Claude
> Complète la spec générale [2026-12-03-app-focus-design.md](2026-12-03-app-focus-design.md) (§5.5 Focus, §5.8, §6 phase 4), qui reste l'autorité sauf là où ce document la remplace explicitement (liste noire au lieu de liste blanche, §5.4). S'appuie sur la phase 3 ([2026-12-05-phase-3-rappels-design.md](2026-12-05-phase-3-rappels-design.md)) pour l'envoi des notifications. Les éléments marqués **[choix Claude]** sont des décisions laissées au constructeur ; Evan peut les contester.

## 1. Intention

Ce qui fait décrocher Evan quand il travaille : **les notifications et les messages** sur son iPhone, et **le navigateur** (Safari, Chrome) où il part sur d'autres sites. Il travaille surtout sur son téléphone, parfois sur l'ordinateur dans Chrome. Il a besoin du navigateur pour travailler : on ne peut pas simplement le couper.

La phase 4 lui donne un bouton « Lancer un focus » : un minuteur sur une tâche, un coach qui le motive pendant la session, ses notifications coupées sur l'iPhone, ses sites de distraction bloqués dans Chrome, sa playlist qui démarre toute seule, et une pause qui ne peut pas s'éterniser.

**Fini quand** (spec §6, adapté aux limites d'iOS en §3) : une session lancée depuis l'iPhone active le mode Concentration (notifications coupées) et bloque les sites de distraction dans Chrome sur l'ordinateur ; le temps de focus du jour s'affiche dans l'app.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Session focus sur une ou plusieurs tâches du jour, durées 25/5, 50/10, 90/15 (spec §5.5) **ou personnalisées** (demande d'Evan).
- Session enregistrée et synchronisée : elle reprend si l'app est fermée, les autres appareils et l'extension la voient (spec §5.8).
- Message du coach **sur le minuteur**, qui change pendant la session (demande d'Evan).
- iPhone : l'app lance un Raccourci qui active un mode Concentration et **lance une playlist Apple Music** (demande d'Evan).
- Chrome (Mac, Windows) : extension qui bloque une **liste noire** de sites, avec une **sortie freinée** (décidé par Evan, §5.4).
- **Pause de 5 minutes au plus**, puis reprise et reblocage automatiques (décidé par Evan).
- Notifications serveur : fin de session, fin de pause, fin de la pause entre deux sessions.
- « Qu'as-tu accompli ? » à la fin (spec §5.8). Temps de focus du jour affiché.

**Non-objectifs**

- **Pas de vrai blocage d'apps ni de sites sur iPhone** : impossible pour une web app gratuite (il faudrait une app native et le Screen Time API, donc un compte développeur Apple payant). Sur iPhone, la session rend la distraction plus difficile (§5.6), elle ne l'empêche pas.
- **Pas de boutons de musique dans l'app** : Evan utilise Apple Music, que seule une app au compte développeur payant peut piloter. La musique passe par le Raccourci et l'écran verrouillé (décidé par Evan).
- Pas de blocage des applications de bureau (spec §5.8 : un bloqueur gratuit est suggéré dans le guide). Pas de blocage dans Safari sur Mac.
- Pas de bilan du soir ni de statistiques au-delà des minutes du jour (phase 5).
- Pas de publication sur le Chrome Web Store (payant) : extension installée « non empaquetée » (spec §5.8).

**Anti-objectifs** (échec même si « ça marche »)

- **Chrome qui reste bloqué après la session** (hors ligne, jeton perdu, serveur injoignable, extension endormie). Le blocage doit toujours expirer à l'heure de fin connue.
- Une pause qui permet de « s'échapper » plus de 5 minutes.
- Une sortie freinée qui ne freine pas (bouton actif tout de suite) ou qui bloque vraiment un site dont Evan a besoin.
- Un secret dans le code, le chat ou GitHub ; un jeton d'extension stocké en clair côté serveur.
- Quoi que ce soit de payant.

## 3. Contraintes

- iOS 16.4+, app installée sur l'écran d'accueil (comme la phase 3).
- Le **mode Concentration** d'iOS coupe les notifications et les messages (sauf apps et personnes autorisées) et peut afficher une page d'écran d'accueil dédiée et un filtre Safari (groupe d'onglets). Il **n'empêche pas d'ouvrir une app**. Ses réglages (apps et personnes autorisées) se font dans Réglages iOS, pas depuis l'app.
- Une web app iPhone ne peut lancer un Raccourci que par l'URL `shortcuts://run-shortcut?name=…&input=text&text=…`, qui fait passer l'écran par l'app Raccourcis.
- Extension Chrome Manifest V3 : le service worker s'endort après ~30 s d'inactivité ; `chrome.alarms` permet un réveil toutes les 30 s (Chrome 120+) et à une heure précise. Le blocage passe par `declarativeNetRequest` (règles dynamiques).
- Offre gratuite Supabase : la fonction `send-reminders` tourne déjà chaque minute (~45 000 invocations / mois). Une extension qui interroge toutes les 30 s ajoute au plus ~86 000 invocations / mois si l'ordinateur reste allumé en permanence ; total sous la limite de 500 000.
- Local-first (spec) : l'app écrit en local puis synchronise ; le serveur ne voit une session qu'une fois synchronisée.

## 4. Approches considérées (lien entre la session et Chrome)

1. **L'extension interroge le serveur toutes les 30 s (choisie).** Elle est reliée une fois au compte par un code généré dans Réglages et appelle une Edge Function `focus-status`. Marche quand la session est lancée depuis l'iPhone sans Focus ouvert sur l'ordinateur. Le blocage démarre jusqu'à 30 s après le lancement ; la fin est exacte car l'extension connaît l'heure de fin.
2. **Connexion directe à Supabase (Realtime) dans l'extension.** Rejetée : Chrome endort l'extension et coupe la connexion ; demanderait une vraie connexion au compte dans l'extension. Fragile et complexe.
3. **L'extension lit l'onglet Focus ouvert dans Chrome.** Rejetée : une session lancée sur l'iPhone ne bloquerait rien, alors que c'est le cas principal d'Evan.

## 5. Ce qui est décidé

### 5.1 Déroulé d'une session

```
Choisir tâche(s) + durée ──▶ Lancer
   │  écrit focus_sessions (local, puis synchro)
   │  iPhone/iPad : ouvre le Raccourci (mode Concentration + playlist)
   ▼
FOCUS ──(Pause, 5 min max)──▶ PAUSE ──(Reprendre, ou 5 min écoulées)──▶ FOCUS
   │                                       notification « C'est reparti »
   │ (heure de fin atteinte)  notification « Session terminée »
   ▼
« Qu'as-tu accompli ? »  (cocher les tâches, note libre) ──▶ PAUSE ENTRE SESSIONS (5/10/15 min, libre)
   │                                                            │ notification « Pause finie »
   ▼                                                            ▼
Arrêter à tout moment ──▶ fin (stopped)            « Encore une session ? » / Terminer
```

- **Une seule session à la fois** : en lancer une arrête celle en cours (`stopped`). **[choix Claude]**
- **Pause pendant le focus** : le minuteur s'arrête et le blocage Chrome est levé. Elle dure **au plus 5 minutes** ; ensuite la session repart toute seule (minuteur et blocage), même si aucun appareil n'est ouvert, et une notification prévient Evan. Plusieurs pauses sont permises, chacune de 5 minutes au plus. **[choix Claude : nombre de pauses non limité]**
- **Pause entre deux sessions** (5, 10, 15 min ou la durée personnalisée) : libre, sans blocage. À sa fin, une notification et l'écran proposent « Encore une session ? » (mêmes tâches, même durée) ou « Terminer ».
- **« Qu'as-tu accompli ? »** s'affiche dès que le temps de focus est écoulé, à la prochaine ouverture de l'app si elle était fermée, même si la pause entre sessions est déjà finie. Il liste les tâches de la session à cocher et une note libre ; « Valider » enregistre et passe à la pause entre sessions (ou à la fin si elle est déjà écoulée). On peut le passer.
- **Arrêter** : la session finit tout de suite (`stopped`) ; le temps déjà fait compte. Sur iPhone, l'app relance le Raccourci avec l'entrée `0`, qui coupe le mode Concentration. **[choix Claude]**

### 5.2 Données

Nouvelle table synchronisée **`focus_sessions`** (mêmes colonnes communes et même mécanique de synchro que `tasks` : `id`, `user_id`, `created_at`, `updated_at`, `client_updated_at`, `deleted_at`, trigger `lww`, RLS « mes lignes »). Elle remplace la description de la spec §4 :

| Colonne        | Type               | Sens                                                                               |
| -------------- | ------------------ | ---------------------------------------------------------------------------------- |
| `task_ids`     | `uuid[]`           | tâches de la session (au moins une)                                                |
| `planned_min`  | `int`              | durée du focus, 5 à 180                                                            |
| `break_min`    | `int`              | durée de la pause entre sessions, 0 à 30                                           |
| `started_at`   | `timestamptz`      | lancement                                                                          |
| `ends_at`      | `timestamptz`      | fin prévue du focus, **décalée à chaque reprise** de la durée de la pause          |
| `paused_at`    | `timestamptz null` | début de la pause en cours, sinon null                                             |
| `focus_s`      | `int`              | secondes de focus réellement faites, figées à l'arrêt ou à la fin (pour les stats) |
| `status`       | `text`             | `running` · `paused` · `done` · `stopped`                                          |
| `outcome_note` | `text null`        | réponse libre à « Qu'as-tu accompli ? »                                            |

**L'état réel se calcule à partir des heures**, jamais d'un minuteur : une fonction pure partagée `focusState(session, now)` (dans `supabase/functions/_shared/focus.ts`, utilisée par l'app, `focus-status` et `send-reminders`) renvoie la phase (`focus` · `paused` · `break` · `over`), l'heure de fin de la phase en cours et les secondes restantes. Une pause dont les 5 minutes sont écoulées est traitée comme une reprise : focus jusqu'à `ends_at + 5 min`. C'est ce qui garantit la reprise automatique sans appareil ouvert. Quand l'app voit ce cas, elle normalise la ligne (`status = running`, `paused_at = null`, `ends_at` décalé). **[choix Claude]**

`settings` gagne quatre colonnes (synchronisées, sans valeur secrète) :

- `custom_focus_min int` (défaut 40) et `custom_break_min int` (défaut 8) : la dernière durée personnalisée, retenue pour la fois suivante. **[choix Claude : valeurs par défaut]**

- `blocked_sites text[]`, pré-remplie : `youtube.com, instagram.com, tiktok.com, x.com, twitter.com, reddit.com, facebook.com, netflix.com, twitch.tv`. Elle remplace `chrome_whitelist` de la spec (décision d'Evan : liste noire).
- `ios_shortcut_name text`, défaut `Focus` (question de la spec §8 tranchée : défaut modifiable). **[choix Claude]**

Nouvelle table **`extension_tokens`** (`id`, `user_id`, `token_hash` unique, `label`, `created_at`, `last_seen_at`), **une ligne par ordinateur relié** : Evan utilise Chrome sur un Mac et sur un PC Windows (spec §1), et les deux doivent pouvoir bloquer en même temps. Elle n'est **pas synchronisée** : l'app l'écrit et la lit en ligne, comme `push_subscriptions`. Garder l'empreinte hors de la ligne `settings` évite qu'un appareil à la copie périmée l'efface en enregistrant un réglage (la synchro de `settings` garde la ligne entière la plus récente). Le jeton lui-même n'est jamais stocké, seule son empreinte SHA-256. **[choix Claude]**

`focus_presets` de la spec n'est pas créé : trois durées fixes plus une personnalisée suffisent. **[choix Claude]**

### 5.3 Écran Focus (onglet existant, aujourd'hui « Arrive bientôt »)

```
 Pas de session                    Pendant le focus (plein écran)
 ─────────────                     ─────────────────────────────
 Sur quoi tu te concentres ?             Rapport de stage
 [★ Rapport] [ Banque ] [ Sport ]          ╭───────╮
 [ 25/5 | 50/10 | 90/15 | Perso ]           │ 18:42 │   ← FocusTimer (Encre)
        [ Lancer ]                         ╰───────╯
 Aujourd'hui : 50 min de focus     « La moitié est faite. Continue. »
                                         [ Pause ]  [ Arrêter ]
```

- **Durée** : `SegmentedControl` 25/5, 50/10, 90/15 et **Perso** (demande d'Evan). « Perso » affiche deux champs, focus (5 à 180 min) et pause (0 à 30 min), pré-remplis avec la dernière durée personnalisée, qui est retenue dans `settings`. Une pause de 0 passe directement à « Encore une session ? ». La durée choisie la dernière fois est présélectionnée. **[choix Claude : bornes et mémorisation]**
- **Choix des tâches** : les tâches ouvertes du jour, priorités d'abord et présélectionnée la première priorité non faite ; sélection multiple ; au moins une. **[choix Claude]**
- **Pendant** : composant `FocusTimer` d'Encre ; titre de la première tâche (« + 1 » s'il y en a plusieurs) ; message du coach dessous. En pause : minuteur figé et « Reprise dans 4:12 ». Pendant la pause entre sessions : même écran, ton calme, « Pause · 07:30 ».
- **Temps de focus du jour** : somme du focus réellement fait (pauses exclues) des sessions commencées aujourd'hui (heure locale), y compris la session en cours. C'est la « stat » du critère de fin ; le bilan complet arrive en phase 5.
- **Sur Aujourd'hui** : un bouton « Lancer un focus » (spec §5.5) qui ouvre l'onglet Focus avec la première priorité non faite présélectionnée ; quand une session tourne, il devient « Focus · 18 min » et y ramène. **[choix Claude : emplacement dans l'en-tête ou sous les priorités, au constructeur]**
- Sur les autres appareils (Mac, PC), la session en cours s'affiche et se pilote pareil (pause, arrêter), sans Raccourci.

### 5.4 Chrome : liste noire avec sortie freinée (décidé par Evan)

- Pendant la **phase focus** seulement, l'extension redirige tout domaine de `blocked_sites` (et ses sous-domaines) vers sa page de blocage. Rien n'est bloqué en pause, en pause entre sessions, ni hors session.
- **Page de blocage** :

  ```
  Tu es en session : « Rapport de stage », encore 18 min.
  [ Retour au travail ]   [ J'en ai besoin pour bosser (10 s) ]
  ```

  « Retour au travail » revient à la page précédente (ou ferme l'onglet s'il n'y en a pas). « J'en ai besoin pour bosser » n'est actif qu'après **10 secondes** passées sur la page ; il autorise ce domaine **jusqu'à la fin de la session**, puis ouvre l'adresse demandée. Les autorisations sont gardées dans l'extension (par ordinateur et par session), pas sur le serveur. **[choix Claude]**

- **Lien avec le compte** : Réglages > Focus > « Relier un ordinateur » génère un code (jeton aléatoire de 32 octets, plus l'adresse du projet, en une seule chaîne à copier), affiché **une seule fois**, et ajoute une ligne à `extension_tokens` avec un nom (« Mac », « PC »…). La liste des ordinateurs reliés s'affiche avec « Délier » pour chacun (la ligne est supprimée, cet ordinateur cesse de bloquer). Le code se colle une fois dans la petite fenêtre de l'extension, qui demande alors l'accès au domaine du projet (le zip de release ne peut pas le connaître d'avance).
- **Edge Function `focus-status`** (sans JWT Supabase, authentifiée par le jeton dans l'en-tête `Authorization`) : retrouve l'utilisateur par l'empreinte dans `extension_tokens` (clé service, met à jour `last_seen_at`), lit sa session en cours et ses `blocked_sites`, renvoie `{ phase, phaseEndsAt, sessionId, taskTitle, blockedSites }`. Rien d'autre.
- **Extension** (`extension/`, Manifest V3, permissions minimales : `declarativeNetRequest`, `alarms`, `storage`, accès au seul domaine Supabase du projet, demandé au collage du code) : interroge `focus-status` toutes les 30 s et au démarrage de Chrome ; programme aussi une alarme à `phaseEndsAt` pour lever ou poser le blocage à l'heure exacte.
- **Garde-fou de l'anti-objectif n°1** : les règles de blocage ne sont posées que jusqu'à `phaseEndsAt` ; si le serveur est injoignable, si le jeton est refusé ou si l'heure est dépassée, l'extension **lève** le blocage. Elle ne bloque jamais « par défaut ».
- **Installation** : le zip de l'extension est joint à la release GitHub v0.4.0 ; le guide explique « Mode développeur » > « Charger l'extension non empaquetée » dans Chrome, puis le collage du code.

### 5.5 Notifications (serveur de rappels de la phase 3)

`send-reminders`, qui tourne déjà chaque minute, envoie aussi, pour la session en cours de chaque utilisateur, à partir de `focusState` :

- **fin de focus** : « Session terminée. Qu'as-tu accompli ? » ;
- **fin de pause de 5 min** : « C'est reparti : Rapport de stage, encore 12 min. » ;
- **fin de la pause entre sessions** : « Pause finie. Encore une session ? ».

Un tap ouvre l'écran Focus. Dédoublonnage par `reminder_log` (clé du type `focus:<id>:<événement>:<heure>`), même mécanique que la phase 3 ; il faut une colonne `focus_session_id` ou une clé suffisante. Ces notifications **ignorent les heures de silence** : Evan a lancé la session lui-même. **[choix Claude]** Pour qu'elles s'affichent, Focus doit être autorisé dans le mode Concentration (le guide le dit).

### 5.6 iPhone : Raccourci et mode Concentration

- Au lancement, sur iPhone et iPad seulement, l'app ouvre `shortcuts://run-shortcut?name=<ios_shortcut_name>&input=text&text=<minutes>`. Le Raccourci, construit par Evan en suivant le guide :
  1. si l'entrée vaut `0` : désactive le mode Concentration « Focus » et s'arrête ;
  2. sinon : active le mode Concentration « Focus » **jusqu'à** maintenant + N minutes ;
  3. lance sa playlist de travail (action Apple Music « Lire de la musique ») ;
  4. termine (Evan revient à l'app par le retour en haut à gauche ou le sélecteur d'apps).
- **Guide** `docs/guides/focus-iphone.md`, pas à pas, en français, avec captures si possible :
  - créer le mode Concentration « Focus » : notifications autorisées pour Focus (l'app) et les personnes qu'Evan choisit ; page d'écran d'accueil avec seulement ses apps de travail ; filtre Safari sur un groupe d'onglets de travail ;
  - créer le Raccourci (étapes ci-dessus) avec le nom choisi dans Réglages ;
  - option : automatisation « Quand le mode Focus se désactive → mettre la musique en pause », réglée sur « Exécuter immédiatement ».
- Limites assumées : une session arrêtée depuis le Mac ou le PC laisse le mode Concentration actif sur l'iPhone jusqu'à l'heure prévue (Evan peut le couper depuis le Centre de contrôle ; le guide le dit) **[choix Claude]** ; les pauses ne prolongent pas le mode Concentration (il s'arrête à l'heure prévue au lancement, quelques minutes avant la fin si Evan a fait des pauses) ; lancer ou arrêter fait passer brièvement par l'app Raccourcis.

### 5.7 Coach

Nouvelles situations dans le catalogue partagé (`_shared/coach.ts`), plusieurs variantes chacune, ton Encre, tutoiement, tirées sans répétition immédiate comme aujourd'hui :

- sur le minuteur : **début** (premières minutes), **mi-parcours**, **5 dernières minutes**, **en pause** (« Reprise dans quelques minutes, garde le fil ») ;
- notifications : **fin de focus**, **reprise automatique**, **fin de la pause entre sessions** ;
- **« Qu'as-tu accompli ? »** (spec §5.8).

### 5.8 Réglages

Nouvelle section « Focus » dans Réglages :

- **Sites bloqués** : la liste, chaque site retirable, un champ pour en ajouter (le constructeur normalise : `https://www.youtube.com/watch…` → `youtube.com`).
- **Nom du Raccourci** (défaut « Focus ») et lien vers le guide iPhone.
- **Extension Chrome** : liste des ordinateurs reliés avec « Délier » pour chacun, « Relier un ordinateur » (demande un nom, affiche le code une fois, bouton Copier), et lien vers le guide d'installation.

## 6. Laissé au constructeur

Aussi : à quel moment `focus_s` et le statut `done` s'écrivent (à la fin, ou paresseusement à la prochaine ouverture) ; la pause entre sessions commence à `ends_at` ; cocher une tâche dans « Qu'as-tu accompli ? » la marque faite comme partout ailleurs.

Structure fine du code (écrans, composants, hooks), forme exacte de `focusState` et des événements, schéma détaillé (index, contrainte « une session ouverte »), nom des clés de `reminder_log`, outillage de construction de l'extension (TypeScript compilé par Vite ou JS simple) et du zip de release, textes du coach, place du bouton « Lancer un focus » sur Aujourd'hui, découpage en PR, stratégie de tests (au minimum : `focusState` et ses cas de pause, la construction des règles de l'extension à partir de la réponse de `focus-status`, l'expiration du blocage, `focus-status` avec jeton valide et refusé).

## 7. Questions ouvertes

Aucune pour Evan à ce stade. À vérifier sur l'iPhone pendant la construction : le retour à l'app installée après le Raccourci, et l'affichage des notifications Focus pendant le mode Concentration.
