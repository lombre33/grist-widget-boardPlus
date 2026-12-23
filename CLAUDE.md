# Board+ : règles du dépôt

App de Grist Factory Suite (guide des apps : dépôt de la suite, `docs/guide-des-apps.md`). Répondre et commenter en français ; code, tables et colonnes en anglais.

- Modules ES, aucun framework, aucune bibliothèque, aucune construction. Règle d'Antoine : limiter au maximum les dépendances ; si une fonction en exige une, en faire une extension gérée par GFS, indisponible (grisée, avec sa raison) quand l'app est seule, à la même version que dans les autres apps de la suite. Le kit commun est le sous-module `kit/` : on ne le modifie pas ici, on n'importe jamais une autre app.
- `js/core/` : pur (ni DOM ni Grist), testé par `node --test`. `js/grist/` : seul endroit qui nomme l'API de Grist. `js/ui/` : le DOM. `js/app.js` relie.
- Un changement d'élément passe par `store` (`run`, ou `begin` … `end` pour un geste) : l'annulation et l'enregistrement suivent.
- Textes : `js/texts.js`, français et anglais ensemble, vouvoiement ; « modèle », jamais « template » ; le nom de la suite par `{nom.gfs}`.
- Jamais d'impasse : ce qui est indisponible reste visible, grisé, avec sa raison ; chaque vide a une phrase et un bouton.
- Rien n'est créé dans le document sans accord ; colonnes inconnues et types inconnus sont gardés ; schéma additif seulement.
- Pas d'innerHTML, d'eval, d'attribut `style`, de console.log. Couleurs en dur : `css/palette.css` seulement. Fichiers de moins de 600 lignes, commentaire de tête.
- Après tout changement de JS ou de CSS : `npm run version-assets` (et monter `version` dans `package.json`, `gfs.json` et les `?v=` pour publier).
- Essais : une nouvelle façon de créer un élément s'ajoute à `BORN`, une nouvelle action à `ACTIONS` (`test/browser/croisements.cjs`), une fonction qui touche tout le tableau à `FEATURES` (`traversees.cjs`), une opération pure à `test/modeles.test.mjs` ; les modèles y entrent seuls. Vérifier le résultat visible, pas seulement qu'un clic passe.
- Avant de pousser : `npm test`, `npm run test:browser`, et `npm run test:grist` si `js/grist/` ou le modèle change ; `npm run test:autres` (Firefox, WebKit) si la souris, le clavier, le plein écran ou le presse-papiers change. Regarder les captures (`SHOTS=1`), à 700 × 400, en clair et en sombre.
- Ce qui touche la suite se dit dans `GFS-ETAT.md` ; on ne pousse jamais dans un autre dépôt.
