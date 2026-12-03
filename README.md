# MUSICO.IA — Studio musical autonome

Application indépendante de SSPACE Social.

## Démarrage local
Node.js 20+ :
```bash
npm install
npm start
```
Ouvrir http://localhost:3000. Vérification serveur : /health.

## Déploiement Render
Créer un Blueprint Render et connecter ce dépôt sur la branche `feature/studio-musical-autonome`. Render détecte le Dockerfile et le fichier render.yaml.

## Fonctionnalités
- Formulaire : titre, description, paroles, style, voix, durée.
- API de création et historique en mémoire.
- Suivi prévu : mélodie, voix, mixage/mastering.
- Endpoint de santé /health.

## Limite actuelle
Le moteur audio n'est pas encore raccordé. Les demandes restent en attente du fournisseur audio; aucun MP3 réel n'est généré. Les tâches sont en mémoire et disparaissent au redémarrage. Avant la production, ajouter un fournisseur audio, un worker, une base persistante et un stockage audio. Ne jamais exposer les clés API dans le navigateur.