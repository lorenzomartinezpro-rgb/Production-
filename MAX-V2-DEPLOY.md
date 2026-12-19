# MAX v2 — architecture multi-agents

## Ce qui change

- `POST /api/agents` : orchestre jusqu’à trois rôles (expert, contradicteur, réviseur), puis demande une synthèse à un moteur configuré.
- L’interface utilise ce mode lorsque « Gratuit auto » est sélectionné et que l’API MAX est configurée.
- Les clés des fournisseurs sont lues côté Worker dans les secrets Cloudflare ; elles ne doivent pas être intégrées au dépôt ni à l’interface.
- Les autres modes de moteur continuent d’utiliser `POST /api/chat`.

## Secrets Cloudflare requis

Dans les paramètres du Worker `max-api`, définir au minimum :

- `MAX_PASSWORD` : mot de passe d’accès à l’API MAX, long et aléatoire.
- `GOOGLE_API_KEY` : clé Google AI Studio.
- `GROQ_API_KEY` : clé Groq.
- `ANTHROPIC_API_KEY` : clé Anthropic (facultative, facturation selon le compte).

Variables non secrètes facultatives : `GEMINI_MODEL`, `GROQ_MODEL`, `CLAUDE_MODEL`, `MAX_ORIGIN`.

Ne jamais mettre de clé API dans `wrangler.toml`, `index.html`, un commit Git ou un message.

## Déploiement

1. Déployer le Worker depuis ce dépôt avec Wrangler, en vérifiant que le nom et l’identifiant D1 correspondent au compte Cloudflare.
2. Exécuter les migrations D1 du dossier `migrations` sur la base de production.
3. Ajouter les secrets listés ci-dessus dans les paramètres du Worker.
4. Vérifier `GET /api/health` : il ne doit exposer que des booléens de présence des fournisseurs, jamais les secrets.
5. Dans MAX > Réglages, renseigner l’URL du Worker et `MAX_PASSWORD`.
6. Sélectionner « Gratuit auto » pour activer l’orchestration multi-agents.

## Limites et sécurité

- Le mode multi-agents appelle les fournisseurs configurés ; les appels peuvent consommer des quotas ou être facturés.
- Si un seul fournisseur est configuré, les rôles distincts peuvent être exécutés par le même modèle : cela ne constitue pas une véritable indépendance intellectuelle.
- Les réponses ne sont pas une validation juridique. Les références et sources officielles doivent être ouvertes et vérifiées avant usage professionnel.
- Avant une mise en production avec des données clients, ajouter une authentification robuste, une isolation des conversations par utilisateur, une politique de conservation et une protection anti-abus. Le schéma D1 actuel n’est pas multi-utilisateur.
- `MAX_ORIGIN` doit être limité à l’origine Pages réellement utilisée ; éviter `*` en production.

## Contrôles à effectuer avant fusion

- Vérifier les versions de modèles actives chez chaque fournisseur.
- Tester un appel Gemini, Groq et Anthropic séparément.
- Tester `/api/agents` avec un seul puis plusieurs fournisseurs.
- Vérifier les réponses partielles si un agent échoue.
- Vérifier l’interface mobile et la synchronisation D1.
- Confirmer la politique CORS et la sécurité des données avant d’utiliser des informations identifiantes de clients.