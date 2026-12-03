# MUSICO.IA — Studio musical autonome

Studio indépendant de SSPACE Social. La génération musicale réelle est connectée à l'API ElevenLabs Music.

## Démarrage local
Node.js 20+ :
```bash
npm install
cp .env.example .env
# Définir ELEVENLABS_API_KEY dans .env
npm start
```
Ouvrir http://localhost:3000.

## Configuration Render
Dans le service Render `musico-ia-studio`, ouvrir **Environment** et ajouter :
- `ELEVENLABS_API_KEY` : clé API Music ElevenLabs (secret)
- `ELEVENLABS_MUSIC_MODEL` : facultatif, défaut `music_v2_5`

Enregistrer et redéployer. La clé reste exclusivement côté serveur; elle n'est jamais envoyée au navigateur.

## Génération
- Formulaire titre, description, paroles, style, voix, durée (3 à 600 secondes).
- Envoi du prompt à `POST https://api.elevenlabs.io/v1/music`.
- Récupération du MP3, sauvegarde dans `public/generated`, lecteur et téléchargement.
- États API : queued, generating, completed ou failed.
- Endpoint `/api/config` pour vérifier que le moteur est configuré; `/health` pour la santé du serveur.

## Important pour la production
Les tâches sont actuellement en mémoire et les MP3 sont écrits sur le disque local du service. Le disque éphémère d'un hébergeur peut être réinitialisé lors d'un redéploiement ou redémarrage. Avant ouverture publique multi-utilisateurs, migrer les tâches vers une base persistante et les MP3 vers un stockage objet persistant, puis ajouter authentification, quotas et protection anti-abus.

## Documentation fournisseur
- Compose Music API : https://elevenlabs.io/docs/api-reference/music/compose
- Music quickstart : https://elevenlabs.io/docs/eleven-api/guides/cookbooks/music

L'API Music nécessite une clé ElevenLabs avec accès Music (abonnement payant selon la documentation du fournisseur).
