# Publier MAX sur Cloudflare Pages

Le dépôt est prêt pour une publication statique depuis sa racine.

## Paramètres du projet Cloudflare Pages

- Fournisseur Git : GitHub
- Dépôt : lorenzomartinezpro-rgb/Production-
- Branche de production : main
- Framework preset : None
- Build command : laisser vide (aucune compilation nécessaire)
- Build output directory : .
- Root directory : / (racine du dépôt)

Puis sélectionner **Save and Deploy**.

Cloudflare fournit alors une adresse en `https://<nom-du-projet>.pages.dev`.

## Important : publication du site ≠ activation de toutes les fonctions

Cette étape publie l'interface web. Le Worker API et la base D1 sont des composants distincts qui ne sont pas encore déployés/configurés. Pour le moment, MAX peut utiliser les clés des fournisseurs saisies dans ses réglages, stockées localement dans le navigateur. Ne pas partager l'appareil ni le profil Safari avec ces clés enregistrées.

## Déploiements automatiques

Une fois le dépôt connecté, Cloudflare Pages redéploie automatiquement le site à chaque push sur la branche `main`.
