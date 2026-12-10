# Mettre Focus en ligne (ta propre copie)

Ce guide crée **ta** copie de Focus : ta base de données Supabase et ton site sur Vercel. Tout est gratuit. Compte environ 30 minutes.

Ce dont tu as besoin : un compte GitHub, ton iPhone et ton PC. Tu vas créer trois comptes gratuits : Supabase, Resend et Vercel.

> 🔐 **Deux clés, deux règles.**
>
> - L'URL du projet et la clé `anon` (ou « publishable ») sont **publiques** : elles finissent dans le navigateur, c'est normal, la base est protégée par des règles (RLS).
> - Le **mot de passe de la base** et la clé `service_role` (ou « secret ») sont **privés** : ne les colle jamais dans le code, dans un chat ou sur GitHub.

---

## 1. Créer le projet Supabase

1. Va sur [supabase.com](https://supabase.com) → **Start your project** → connecte-toi avec **GitHub**.
2. **New project** :
   - Name : `focus`
   - Database password : clique sur **Generate a password** et garde-le dans ton gestionnaire de mots de passe.
   - Region : **West EU (Paris)** ou **Central EU (Frankfurt)**.
   - Plan : **Free**.
3. Attends 1 à 2 minutes que le projet soit prêt.
4. Clique sur **Connect** (en haut) ou va dans **Project Settings → API** et note :
   - **Project URL** (`https://xxxx.supabase.co`)
   - la clé **anon / publishable**
   - le **Reference ID** du projet (les lettres `xxxx` de l'URL).

## 2. Créer les tables (migration)

Dans le terminal, à la racine du projet :

```bash
npx supabase login
```

Ça ouvre le navigateur : accepte. Puis :

```bash
npx supabase link --project-ref TON_REFERENCE_ID
```

Enfin, crée les tables **dans ton projet en ligne** (sans `--remote`, l'outil cherche une base locale qui demande Docker) :

```bash
npx supabase db push --remote
```

Réponds `Y` à la confirmation. Si un mot de passe est demandé, c'est celui de la base (étape 1). Tu dois voir `Applying migration 20261203120000_tasks.sql...` puis `Finished`.

> **À refaire après chaque mise à jour qui ajoute des tables.** Les nouvelles versions de Focus apportent parfois une migration (un fichier dans `supabase/migrations`). Par exemple, la v0.2.0 ajoute les habitudes et les routines. Après avoir récupéré la nouvelle version, relance simplement :
>
> ```bash
> npx supabase db push --remote
> ```
>
> L'outil n'applique que les migrations qui manquent. Si tu oublies, l'app marche sur l'appareil mais les nouveautés ne se synchronisent pas (le badge garde des « modifications en attente »).

## 3. Le code à 6 chiffres dans l'e-mail

Sur iPhone, un lien dans un mail s'ouvre dans Safari, pas dans l'app installée. On ajoute donc un code au mail.

Supabase ne laisse modifier les e-mails qu'avec ton propre service d'envoi (SMTP). On utilise **Resend**, gratuit. Sans nom de domaine à toi, Resend n'envoie qu'à l'adresse de ton compte Resend : pour une app perso, c'est parfait.

### 3a. Créer la clé Resend

1. Va sur [resend.com](https://resend.com) → **Sign up** → **Continue with GitHub**.
2. Note l'e-mail de ton compte Resend (avec GitHub, c'est l'e-mail principal de ton compte GitHub) : **c'est le seul auquel Resend enverra, donc celui avec lequel tu te connecteras à Focus**. Tu peux le changer dans les réglages de Resend.
3. **API Keys → Create API Key** : Name `focus-supabase`, Permission **Sending access**, Domain **All domains** → **Add**.
4. Copie la clé (`re_…`) : elle ne s'affiche qu'une fois. Elle est **privée**.

### 3b. Brancher Resend dans Supabase

**Authentication → Emails → Set up SMTP**, active **Enable custom SMTP** :

| Champ                | Valeur                  |
| -------------------- | ----------------------- |
| Sender email address | `onboarding@resend.dev` |
| Sender name          | `Focus`                 |
| Host                 | `smtp.resend.com`       |
| Port number          | `465`                   |
| Username             | `resend`                |
| Password             | ta clé `re_…`           |

**Save changes**.

### 3c. Un code à 6 chiffres

**Authentication → Sign In / Providers → Email** : **Email OTP Length** = `6` → **Save**. (Les nouveaux projets envoient 8 chiffres ; l'app attend 6 et valide toute seule au 6ᵉ.)

### 3d. Mettre le code dans les deux e-mails

Supabase envoie deux e-mails différents : **Confirm sign up** la toute première fois (ton compte n'existe pas encore), puis **Magic link** les fois suivantes. Modifie **les deux** :

1. **Authentication → Emails**, puis **Confirm sign up** (et ensuite **Magic link**).
2. Subject : `Ton code Focus`
3. Body, onglet **Source** (remplace tout) :

   ```html
   <h2>Ton code Focus</h2>
   <p>Tape ce code dans l'app :</p>
   <p style="font-size:28px;font-weight:600;letter-spacing:4px">{{ .Token }}</p>
   <p>Sur ordinateur, tu peux aussi <a href="{{ .ConfirmationURL }}">cliquer ici</a>.</p>
   <p>Il expire dans une heure. Si tu n'as rien demandé, ignore ce mail.</p>
   ```

4. **Save**.

## 4. Déployer sur Vercel

1. Va sur [vercel.com](https://vercel.com) → **Sign Up** → **Continue with GitHub** → plan **Hobby** (gratuit).
2. **Add New… → Project** → importe `beraultweb/focus`.
3. Framework : **Vite** (détecté tout seul).
4. **Environment Variables** :
   - `VITE_SUPABASE_URL` = ta Project URL
   - `VITE_SUPABASE_ANON_KEY` = ta clé anon / publishable
5. **Deploy**. Note l'adresse obtenue (`https://focus-xxxx.vercel.app`).
6. De retour dans Supabase : **Authentication → URL Configuration → Site URL** = cette adresse → **Save**.

Désormais, chaque PR sur GitHub reçoit un lien d'aperçu Vercel, et chaque fusion dans `main` met le site à jour.

## 5. Garder Supabase éveillé

Supabase met en pause un projet gratuit inutilisé pendant une semaine. Un workflow GitHub (`.github/workflows/keepalive.yml`) l'appelle tous les 3 jours. Il a besoin de deux secrets du dépôt :

```bash
gh secret set SUPABASE_URL
```

```bash
gh secret set SUPABASE_ANON_KEY
```

Chaque commande demande la valeur : colle l'URL, puis la clé anon. Teste :

```bash
gh workflow run keepalive.yml
```

## 6. Installer l'app

**Sur iPhone / iPad**

1. Ouvre l'adresse Vercel dans **Safari**.
2. Bouton **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
3. Ouvre **Focus** depuis l'écran d'accueil (pas depuis Safari).
4. Entre ton e-mail → **Recevoir un code** → tape le code reçu.

**Sur PC ou Mac (Chrome)**

1. Ouvre l'adresse Vercel dans Chrome.
2. Clique sur l'icône **Installer** à droite de la barre d'adresse (ou menu ⋮ → **Caster, enregistrer et partager → Installer la page en tant qu'application**).
3. Connecte-toi avec le même e-mail.

## 7. Fermer les inscriptions

Ton compte existe : personne d'autre ne doit pouvoir en créer.

**Authentication → Sign In / Providers → User Signups** : décoche **Allow new users to sign up** → **Save**.

## 8. Vérifier que tout marche

- [ ] Ajoute une tâche sur le PC : elle apparaît sur l'iPhone en quelques secondes.
- [ ] Mets l'iPhone en **mode avion**, coche la tâche : elle est cochée, et le badge affiche « 1 modification en attente ».
- [ ] Coupe le mode avion : le badge disparaît et la tâche est cochée sur le PC.
- [ ] Ferme et rouvre l'app en mode avion : elle s'ouvre quand même.
- [ ] Attends **plus d'une heure**, puis rouvre l'app en mode avion : elle s'ouvre toujours sur tes tâches (pas sur l'écran de connexion).

## 9. Rappels sur l'iPhone

Les rappels arrivent sur l'iPhone, dans l'app installée sur l'écran d'accueil (iOS 16.4 ou plus). Chaque minute, Supabase regarde ce qui doit partir et envoie la notification. À faire une fois, depuis le dossier du projet (`cd ~/Documents/Claude/App`), après avoir récupéré la v0.3.0.

**1. Créer les nouvelles tables et la tâche planifiée**

```bash
npx supabase db push --remote
```

Tu dois voir `Applying migration 20261206120000_reminders.sql...`, puis `20261206120100_reminders_cron.sql`, puis `Finished`. Si l'outil propose une commande `migration repair`, ne la lance pas : vérifie que tu es bien dans le dossier du projet.

**2. Créer les clés des notifications**

```bash
npm run setup:push
```

Le script demande l'adresse de ton app (celle de Vercel, `https://focus-xxxx.vercel.app`). Il crée les clés et les envoie directement dans les secrets Supabase : tu ne les vois jamais. Il affiche seulement la **clé publique** (`VITE_VAPID_PUBLIC_KEY=…`) : garde ce terminal ouvert, elle sert à l'étape 5.

Il met aussi le **secret du cron** dans ton presse-papiers, sans l'afficher, et attend. Ne colle ce secret nulle part ailleurs qu'à l'étape 3.

**3. Ranger deux valeurs dans le Vault Supabase** (le script attend toujours)

Dans le tableau de bord Supabase : **Integrations → Vault → Secrets → Add new secret** (si tu ne le trouves pas, cherche « Vault » dans la barre de recherche).

1. Name `cron_secret`, Secret : colle (⌘V) → **Add secret**.
2. Retourne dans le terminal, appuie sur **Entrée** : le script vide le presse-papiers.
3. Un deuxième secret : Name `project_url`, Secret : ta Project URL (`https://xxxx.supabase.co`, dans **Project Settings → API**) → **Add secret**.

**4. Déployer les deux fonctions**

```bash
npx supabase functions deploy send-reminders --no-verify-jwt
```

```bash
npx supabase functions deploy push-test
```

Chacune doit finir par `Deployed Functions … send-reminders` (puis `push-test`). La première n'accepte que les appels qui portent le secret du cron.

**5. Donner la clé publique à Vercel**

Sur Vercel, ton projet → **Settings → Environment Variables** → **Add** :

- Key `VITE_VAPID_PUBLIC_KEY`, Value : la clé publique affichée à l'étape 2.
- Coche **Production** et **Preview** → **Save**.

Puis **Deployments** → le plus récent → menu **⋯** → **Redeploy**. Le script l'a déjà écrite dans ton `.env.local` pour le mode local.

**6. Sur l'iPhone**

1. Ouvre **Focus** depuis l'icône de l'écran d'accueil (pas depuis Safari).
2. Sur Aujourd'hui, le coach propose « Active les rappels » → **Activer les rappels** → **Autoriser**.
3. **Réglages** (le bouton à deux traits, en haut) → **Rappels** → **Envoyer une notification de test**. Elle arrive en quelques secondes.
4. Dans les mêmes réglages, règle l'insistance, tes heures et le silence de la nuit.

Si l'iPhone affiche « Refusées » : **Réglages iOS → Notifications → Focus** → autorise.

**7. Vérifier que le cron tourne**

Dans Supabase : **Integrations → Cron → Jobs** → `send-reminders` → **History**. Une ligne par minute, en **succeeded**. Dans **Edge Functions → send-reminders → Invocations**, les appels répondent `200`.

Test complet : crée une priorité avec une échéance dans l'heure. Les rappels arrivent ; touche la notification, l'app s'ouvre sur la tâche ; coche-la, plus rien n'arrive. Pendant tes heures de silence, rien n'arrive.

## 10. Focus : sessions et extension Chrome

À faire une fois, depuis le dossier du projet (`~/Documents/Claude/App`).

**1. Mettre la base à jour** (tables des sessions et des ordinateurs reliés)

```bash
npx supabase db push --remote
```

**2. Déployer les deux fonctions**

`send-reminders` envoie désormais aussi les notifications de fin de session. `focus-status` répond à l'extension Chrome : elle n'a pas de session Supabase, elle se présente avec son code, d'où `--no-verify-jwt`.

```bash
npx supabase functions deploy send-reminders --no-verify-jwt
```

```bash
npx supabase functions deploy focus-status --no-verify-jwt
```

Chacune doit finir par `Deployed Functions …`. Aucun nouveau secret : `focus-status` utilise les variables que Supabase fournit à toutes les fonctions.

**3. Sur l'iPhone et sur l'ordinateur** : suis [focus-iphone.md](focus-iphone.md) puis [focus-chrome.md](focus-chrome.md).

## 11. Bilan du soir

À faire une fois, depuis le dossier du projet (`~/Documents/Claude/App`), **avant** de fusionner la version 0.5.0 (sinon les tâches attendent la nouvelle colonne pour se synchroniser).

**1. Mettre la base à jour** (table des bilans, compteur de reports sur les tâches)

```bash
npx supabase db push --remote
```

**2. Redéployer la fonction des rappels**

`send-reminders` envoie désormais aussi la notification « Bilan du soir », une fois par jour à l'heure du bilan (21 h par défaut, réglable dans **Réglages** → **Rappels** → **Bilan du soir**), sauf si le bilan du jour est déjà validé ou si l'heure tombe dans tes heures de silence.

```bash
npx supabase functions deploy send-reminders --no-verify-jwt
```

Elle doit finir par `Deployed Functions …`. Aucun nouveau secret.

**3. Vérifier** : le soir, touche la notification (ou ouvre l'onglet **Bilan**), décide de chaque tâche non faite, valide, puis prépare demain. Le lendemain matin, si tu n'as pas fait le bilan, un bandeau « Bilan d'hier à terminer » t'attend sur **Aujourd'hui**.

## 12. Savoir si une notification est bien partie

Chaque rappel envoyé garde la réponse du service de notifications (Apple pour l'iPhone) : `ok` (accepté), `gone` (abonnement périmé, supprimé) ou `error 403` (refusé, avec son code). Une seule fois, depuis le dossier du projet :

```bash
npx supabase db push --remote
```

```bash
npx supabase functions deploy send-reminders --no-verify-jwt
```

```bash
npx supabase functions deploy push-test
```

Pour lire les derniers envois (lecture seule) :

```bash
npx supabase db query --remote --read-only "select key, sent_at, push_result from reminder_log order by sent_at desc limit 10"
```

Si `push_result` vaut `ok` mais que rien ne s'affiche, la notification s'est perdue côté iPhone (mode Concentration, réglages de notification de Focus). Sinon, le code d'erreur dit ce qu'Apple a refusé.

## 13. Timeline et coach

À faire une fois, depuis le dossier du projet (`~/Documents/Claude/App`), **avant** de fusionner la version 0.6.0, avec tous tes appareils synchronisés (ouvre l'app une fois sur chacun).

**1. Mettre la base à jour** (la marque « Ce soir » et la première date prévue de chaque tâche)

```bash
npx supabase db push --remote
```

**2. Redéployer la fonction des rappels**

`send-reminders` annonce désormais chaque bloc de la timeline, et envoie les notifications du coach : au plus 1, 2 ou 3 par jour selon l'insistance (**Réglages** → **Rappels**), jamais dans tes heures de silence.

```bash
npx supabase functions deploy send-reminders --no-verify-jwt
```

Elle doit finir par `Deployed Functions …`. Aucun nouveau secret.

**3. Vérifier** : sur **Aujourd'hui**, le bouton « Timeline » montre ta journée heure par heure. Sous le message du coach, la ligne « Maintenant » propose une tâche qui tient avant ton prochain bloc.
