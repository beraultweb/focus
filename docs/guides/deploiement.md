# Mettre Focus en ligne (ta propre copie)

Ce guide crée **ta** copie de Focus : ta base de données Supabase et ton site sur Vercel. Tout est gratuit. Compte environ 30 minutes.

Ce dont tu as besoin : un compte GitHub, un e-mail, ton iPhone et ton PC.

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

## 3. Le code à 6 chiffres dans l'e-mail

Sur iPhone, un lien dans un mail s'ouvre dans Safari, pas dans l'app installée. On ajoute donc un code au mail.

Supabase envoie deux e-mails différents : **Confirm signup** la toute première fois (ton compte n'existe pas encore), puis **Magic link** les fois suivantes. Il faut donc modifier **les deux**, sinon ton premier mail n'aura pas de code.

Pour chacun des deux modèles :

1. **Authentication → Emails → Templates**, puis **Confirm signup** (et ensuite **Magic link**).
2. Sujet : `Ton code Focus`
3. Corps (remplace tout) :

   ```html
   <h2>Ton code Focus</h2>
   <p>Tape ce code dans l'app :</p>
   <p style="font-size:28px;font-weight:600;letter-spacing:4px">{{ .Token }}</p>
   <p>Sur ordinateur, tu peux aussi <a href="{{ .ConfirmationURL }}">cliquer ici</a>.</p>
   <p>Il expire dans une heure. Si tu n'as rien demandé, ignore ce mail.</p>
   ```

4. **Save**.

> Le service d'e-mail gratuit de Supabase envoie peu de mails par heure. Pour une seule personne, ça suffit.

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
