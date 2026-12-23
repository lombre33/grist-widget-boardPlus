# GFS-ETAT : Board+

Mis à jour le 2026-12-23, version 0.1.0 (première version, kit 0.51.0).

## Consignes
Aucune reçue. Guide des apps lu avant de coder.

## Changements qui touchent GFS
- Nouvelle app `board` : manifeste `gfs.json`, un type de fichier `tableau` (« Tableau blanc »), une ligne de `Board_Boards` par fichier.
- Appels du kit utilisés : `opening`/`onOpen` (fichier, nouveau, modèle par `id` : `retro`, `kanban`, `mindmap`, `flow`, `swot`, `timeline`, `empathy`), `onClose`, `onStay`, `onDuplicate`, `identity`, `onLanguage`, `onBar`, `hideBar` (présentation), `choose`, `openFile`, `choosePerson`, `deposit` (PDF).
- Corbeille : `suppression: { ligne: true }` sans appel. Les éléments restent en place ; Grist vide leur référence `Board`, et Board+ les rattache par `BoardKey` à la première ouverture après la restauration (joué dans un vrai Grist 1.7.19).
- **Pas encore essayé dans GFS** : tout a été joué dans Grist seul et dans une démonstration.

## Demandes à GFS
- catalogue · 0.1.0 · `gfs.json` · ajouter Board+ au catalogue, à l'adresse `https://lombre33.github.io/grist-widget-boardPlus/`, une fois la page publiée.
- corbeille · « Supprimer définitivement » laisse les lignes liées (`partage.liees`) dans le document : les retirer avec le fichier, ou prévenir l'app.
- autres apps · déclarer `tableau` parmi les types qu'elles acceptent dans `choose`, pour citer un tableau depuis un document ou un projet.

## Adresses que l'app appelle
Sa propre adresse, et `https://docs.getgrist.com/grist-plugin-api.js`. Aucune autre.

## Bibliothèques que l'app charge elle-même
Aucune.

## Sécurité
- S1 à S4 : politique dans `index.html`, tout fermé par défaut, `connect-src 'self'`, aucun script ni style en ligne hors la carte d'importation citée par son empreinte ; contrôlé par `test/hygiene.test.mjs`, aucune violation dans un vrai Grist.
- S5 : un seul script extérieur, celui de Grist. S6 : aucun secret dans le dépôt. S7 : Dependabot suit le kit. S8 : relais des violations en premier import. S9 : `SECURITY.md`.
- Un lien posé sur le tableau ne s'ouvre qu'en `http(s):` ou `mailto:`, par un geste ; une image importée n'est gardée que si c'est une donnée PNG, JPEG, WebP ou GIF.

## Impasses
| État | Ce que voit la personne |
|---|---|
| Accès refusé, document muet | phrase et « Réessayer » |
| Aucun tableau | « Nouveau tableau », « Importer », les modèles |
| Lecture seule | outils grisés avec la raison, « Réessayer d'écrire » |
| Fichier de la suite, app seule | grisé avec la raison, et « Poser un lien web » |
| Aucune table à insérer | phrase et « Relire » |
| Aucune table de tâches | « Une nouvelle table de tâches » |
| Rien à présenter | « Dessiner un cadre » |
| Enregistrement refusé | état rouge, un clic réessaie ; quitter demande confirmation |
| Tableau supprimé par une autre personne | retour à la liste, avec la phrase |
| Fichier ou ligne disparus | carte en tirets, phrase au double-clic |
