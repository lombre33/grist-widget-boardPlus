# GFS-ETAT : Board+

Mis à jour le 2026-12-23, pour la 0.20.1 (kit 0.52.0).

## Consignes
- 001 · faite · 0.15.0 · « Télécharger » joué dans une copie jetable de GFS (`8c5ca67`, vrai Grist, 700 × 400) : le ZIP porte le `.json` et le PDF, rien n'est écrit dans le document pendant la fabrication (ni élément, ni date, ni présence)
- 002 · faite · 0.18.0 · mesuré par `test/browser/composants.cjs` à 700 × 400, clair français et sombre anglais : au plus un bleu plein par écran, un seul grisé (tirets, aucune transparence, 4,5:1 au moins, la raison en infobulle et au clic), plus aucun bouton `disabled`. Rejoué avec la 0.19.1 dans une copie jetable de GFS (`a3bdc4a3`, 700 × 400, clair français et sombre anglais) : mêmes mesures sur l'accueil, le tableau, l'atelier, « Insérer » et « Faire participer », aucun refus du courtier

### Ce que Board+ garde de différent (002) : au porteur de décider
- **La fenêtre « Faire participer » et ses cartes** : décidé par le porteur le 23/12 : on garde une touche de couleur par sorte (sondage, quiz…), mais moins. Dans la fenêtre, elle ne reste que sur la pastille de la liste, le filet de la carte et les lettres des réponses ; liste, choix, interrupteurs et boutons sont ceux des autres fenêtres. Sur le tableau, « Lancer » prend la couleur de sa carte.
- **Les listes verticales** de « Insérer », « Faire participer » et « Versions » : dix sources ne tiennent pas dans une rangée d'onglets à 700 px. Les réglages d'un élément, eux, ont les onglets du kit.
- **Le studio de l'extension « Design et maquettes »** : la palette de gauche (une icône et son nom dessous), les tuiles à poser, les pastilles de couleur, les rangées de choix exclusifs, les champs de mesure sans bord. C'est l'outil de dessin lui-même.
- **La palette d'outils du tableau** : icônes de 18 px (16 px pour une icône seule ailleurs, au lieu de 14), parce que rien d'autre ne dit l'outil ; 38 px de haut au doigt.
- **Un bouton enfoncé** (`aria-pressed`) : fond `--accent-soft`, le kit n'ayant pas cet état.

## Changements qui touchent GFS
- 2026-12-23 · 0.20.0 · interface seulement (bords ombrés de ce qui défile, « Supprimer » dans la barre de la sélection, barre de présentation qui restait affichée, « Annuler » actif dès la première suppression, bandeau du vote jamais caché). Ni table, ni droit, ni adresse de plus.
- 2026-12-23 · 0.19.0 · interface seulement (accueil, tableau vide, infobulles, téléphone, « Faire participer »). Ni table, ni droit, ni adresse de plus
- 2026-12-23 · 0.18.0 · kit 0.52.0, `kit/css/composants.css` chargée en dernier (son grisé l'emporte) ; `gfs.json` : `design` pèse 96. Ni table, ni droit, ni adresse de plus
- 2026-12-23 · 0.15.0 · `gfs.json` : `suppression.liees` (les six tables de la 001, et `Board_Versions`, arrivée en 0.11.0) ; un essai refuse une table de contenu oubliée
- 2026-12-23 · 0.15.0 · `gfs.json` : `actions.exporter` `{ "tableau": ["json", "pdf"] }` ; `GfsLink.onFabriquer` répond aux deux, en lecture seule. Un tableau vide rend son `.json`, et dit pour le PDF qu'il n'y a rien à exporter
- 2026-12-23 · 0.15.0 · `gfs.json` : poids des extensions justes (`design` 97, `polices` 9, `graphique` 1, en milliers d'octets) ; `graphique` a son dossier, `extensions/graphique/`
- 2026-12-23 · depuis `a7d01b4` (0.10.0, celle de votre catalogue) : 0.11.0 versions nommées, 0.12.0 extension `polices`, 0.13.0 calendrier et organigramme, 0.14.0 PDF joint et photos : recopier `gfs.json`, qui en déclare trois
- 2026-12-23 · 0.17.0 · `gfs.json` : quatrième extension, `pdf` (« Lecture de PDF »), code dans `extensions/pdf/`, bibliothèque `pdfjs` 1.0.0, la même que Publipostage+ ; un point d'entrée `bouton` `pdf`. Un PDF choisi par la personne devient des images sur le tableau ; Board+ ne déclare pas `lire`
- 2026-12-23 · 0.14.0 · `gfs.json` : `actions.joindre` (`pdf`), par `GfsLink.attach`, et `permissions.jeton` en lecture seule (photos des personnes). App seule, le PDF se dépose avec le jeton de Grist
- 2026-12-23 · 0.14.0 · politique : `connect-src` s'ouvre à `https://docs.getgrist.com` et `https://grist.numerique.gouv.fr` (S3 : adresses exactes, les mêmes que Calendar+)
- 2026-12-23 · 0.13.0 · cadre « calendrier » : lit `Calendrier_Events` et `Calendrier_Agendas`, avec le noyau du calendrier du kit. Créer ou déplacer un événement écrit dans la table : dans GFS, sur celle de Calendar+, c'est refusé avec la raison (la demande d'écrire par Calendar+ reste ouverte) ; sur une table de la personne, cela marche
- 2026-12-23 · 0.13.0 · une clé de stockage de plus, `boardplus_mine` (les notes que la personne a écrites pendant une séance privée) ; aucune table ni colonne nouvelle
- 2026-12-23 · 0.12.0 · `gfs.json` : troisième extension, `polices` (« Polices libres »), code dans `extensions/polices/`, un point d'entrée `bouton` `font` ; 23 polices des paquets npm `@fontsource/*` 5.3.0, mêmes fichiers et mêmes empreintes que Publipostage+, lues par `fetch` et vérifiées avant usage. `connect-src` s'ouvre à `https://cdn.jsdelivr.net/npm/@fontsource/` (S3 : adresse exacte)
- 2026-12-23 · 0.12.0 · le PDF rangé dans GFS est vectoriel : textes cherchables, liens ; même appel, mêmes droits
- 2026-12-23 · 0.11.0 · table facultative `Board_Versions` (versions nommées d'un tableau, colonnes `Board`, `BoardKey`, `Name`, `Author`, `CreatedAt`, `Count`, `Data`). **Volontairement absente de `partage.liees`** : une version peut contenir ce qui a été retiré avant le partage
- 2026-12-23 · 0.10.0 · `gfs.json` : deuxième **extension**, `design` (« Design et maquettes »), code dans `extensions/design/`, un point d'entrée `bouton` `tool-studio`, aucune bibliothèque. Sans elle, ses fonctions sont grisées avec la raison ; dans GFS leur clic appelle l'installation, app seule une fenêtre explique. Un tableau qui en contient s'ouvre, se modifie et s'exporte sans elle
- 2026-12-23 · 0.10.0 · `modeles/modeles.json` : douze modèles de plus, avec `"extensions": ["design"]` ; table facultative `Board_Brand`, propre au document et non à un fichier : à ne pas mettre dans `partage.liees`
- 2026-12-23 · 0.9.0 · `gfs.json` : `lit` nomme `Publipostage_*`, `Tuesday_*`, `Calendrier_*`, `FormPlus_*`, `BI_*` (lecture seule) ; `lit: ["*"]` ne couvre que les tables de la personne
- 2026-12-23 · 0.9.0 · `gfs.json` : première extension, `graphique` (ECharts 6.1.0, la version de Grist BI et du kit) ; app seule, la fonction est grisée avec sa raison
- 2026-12-23 · 0.9.0 · `gfs.json` : `actions.fabriquer` de `publipostage` (`png`), pour poser l'image d'une page remplie
- 2026-12-23 · 0.9.0 · **corrigé** : depuis la 0.6.0, Board+ proposait d'écrire dans `Calendrier_Events`, ce que le courtier refuse. C'est maintenant grisé dans GFS, avec la raison et « Ouvrir Calendar+ » ; app seule, l'écriture marche toujours
- 2026-12-23 · 0.8.0 · sujets et cadres qui se replient, cases à cocher, « Ajouter » au clic droit, raccourcis ; tout tient dans `Style` (`fold`, `in`, `tall`, `mind`) et `Text` : ni table, ni colonne, ni droit, ni adresse de plus
- 2026-12-23 · 0.7.0 · à plusieurs : `Board_Live` relue toutes les 0,25 s environ (0,4 s avant) et une écriture au plus toutes les 0,25 s pendant un geste ; seul, rien ne change. `Style` d'un élément porte `_t`, la suite des dernières écritures ; aucune colonne ni table nouvelle
- 2026-12-23 · 0.6.0 · politique de sécurité : `frame-src https:` pour l'aperçu d'un lien, S3 n'est plus tenue (voir « Sécurité »)
- 2026-12-23 · 0.6.0 · Board+ écrit dans `Calendrier_Events` (titre, début, fin, `Agenda`) quand une personne change des notes en événements, et corrige une ligne depuis sa carte ; aucune table nouvelle
- 2026-12-23 · 0.5.0 · `gfs.json` : `permissions.lecteurs` (`youtube`, `vimeo`) ; dans GFS, la vidéo se lit par `lecteur.afficher`, `deplacer`, `masquer`, `fermer`
- 2026-12-23 · 0.4.0 · `actions.importer` : cartes mentales, une entrée par format (`.opml`, `.xmind`, `.mm`, `.mmd`, `.md`) ; un aperçu demande la disposition avant de créer le tableau, y renoncer ne crée rien
- 2026-12-23 · 0.3.0 · `gfs.json` : `partage.liees` compte `Board_Answers` (réponses aux sondages et aux quiz ; table facultative, absente des documents d'avant la 0.3.0)
- 2026-12-23 · 0.3.0 · `modeles/modeles.json` : un huitième modèle, `meeting` (réunion animée)
- 2026-12-23 · `e3289a8` · `gfs.json` : `texte`, `icone`, `modeles`, `ouverture.importer`, `ouverture.rechargement`, `actions.importer` (`.json`), raison d'identité avec le nom
- 2026-12-23 · `e3289a8` · `modeles/modeles.json` et sept vignettes (`node tools/templates.cjs`)
- 2026-12-23 · `8cbe420` · première version : app `board`, type `tableau`, six tables `Board_`, une ligne de `Board_Boards` par fichier

Pour la 0.19.1, sur la 0.17.0, dans une copie jetable de GFS (700 × 400, français clair) : l'extension « Lecture de PDF » ajoutée depuis la fenêtre des apps, le fichier qui attendait s'ouvre seul, trois pages posées avec le `pdfjs` de GFS ; un sondage créé ; modèles, imports, personne de l'annuaire, corbeille, rechargement, vidéo et aperçu d'une page rejoués. Avec un vrai serveur Grist 1.7.19 : le PDF du tableau joint deux fois à la même ligne par `joindre` (mode `ajouter`), rien ailleurs.

Pour la 0.9.0, dans une copie jetable (grist-static, français clair) : les cartes des cinq apps lues par le courtier, l'extension « Graphique » ajoutée depuis la fenêtre des apps puis un graphique dessiné, l'écriture dans un agenda annoncée comme impossible. **Pas rejoué** : l'image d'une page faite par le vrai Publipostage+ (une fausse suite l'a remplacé).

Pour la 0.5.0 : une vidéo collée, lue par le lecteur de GFS à la place de sa vignette, masquée sous un menu, fermée par Échap (page du site remplacée par une fausse : le vrai lecteur n'a pas été joué).

Pour la 0.4.0, seul l'import a été rejoué au même endroit : menu « Importer », aperçu d'un XMind, renoncer, poser. Le reste date de la 0.2.0.

Rejoué dans une copie jetable de GFS (`82f6d4a`, grist-static, 700 × 400, vraie souris ; français clair, et anglais sombre avec `marque=0` pour l'annuaire, le rechargement et la corbeille) : Nouveau, Depuis un modèle, Importer, double-clic de l'explorateur, « Choisir un fichier », annuaire, Dupliquer, corbeille puis restauration, rechargement. Le courtier n'a rien refusé. **Pas rejoué** : les sondages et le modèle `meeting` de la 0.3.0, `ranger` un PDF (il faut un vrai serveur), le partage, les liens vers un fichier d'une autre app.

## Questions pour GFS
- 001, point 3 · `Board_Versions` est dans `suppression.liees` mais pas dans `partage.liees`, exprès : une version nommée peut contenir ce qui a été retiré avant le partage. D'accord ?

## Demandes à GFS
- labo · `run-board-app.mjs` attend sept tables `Board_` ; il y en a huit depuis la 0.11.0 (`Board_Versions`). Ses vérifications « sept tables » et « sept pages » échouent pour cette seule raison. Il pose aussi sa première note au milieu du tableau vide, où se trouvent depuis la 0.19.0 des boutons de départ : viser plus haut (`box.y + 80`). Ainsi réglé, tout le reste passe avec la 0.19.1.
- `actions` · 0.9.0 · Calendar+ : une action « créer des événements » (titre, début, fin, agenda) qu'une autre app puisse demander. D'ici là, dans GFS, des notes ne deviennent pas des événements de Calendar+. Accordée par le porteur le 23/12 : la 003 est attendue.
- kit · 0.51.0 · `js/gfs-link.js` · `context()` laisse de côté `lecteurs` (absent de `FIXED`) : l'app ne peut pas savoir quels sites GFS joue. L'ajouter, avec l'événement `lecteurs`. D'ici là, Board+ se fie à sa propre déclaration.
- kit · 0.52.0 · `css/composants.css` · un état enfoncé (`aria-pressed="true"`) pour `.gf-btn`, et une rangée de choix exclusifs : chaque app qui a une barre d'outils l'écrira sinon de son côté.
- kit · 0.52.0 · `js/dialogs.js` · une confirmation `danger` a le même bouton bleu plein qu'une autre : un rouge dirait que « Supprimer » ne revient pas. Vu sur « Supprimer le tableau ».
- `actions.importer` · une extension a 8 signes au plus (`EXTENSION_RE`), `.excalidraw` en a 10 : la porter à 12, Board+ déclarera alors ce format à part.
- autres apps · déclarer `tableau` parmi les types qu'elles acceptent dans `choose`, pour citer un tableau depuis un document ou un projet.

## Adresses que l'app appelle
Avec l'extension « Graphique » en mode CDN : ECharts 6.1.0 sur `https://cdn.jsdelivr.net`, une seule adresse exacte dans `script-src`, vérifiée par son empreinte ; en « Copie figée », celle de GFS. Aucun appel de données (le script d'API de Grist, `https://docs.getgrist.com/grist-plugin-api.js`, est nommé dans la politique). `https://docs.getgrist.com` et `https://grist.numerique.gouv.fr` : la photo d'une personne (lecture d'une pièce jointe), et app seule le dépôt d'un PDF dans une cellule, avec le jeton que Grist donne. Au clic sur « Aperçu de la page » : le site du lien, dans un cadre `sandbox` vide (ni script, ni formulaire, ni fenêtre), sans référent, sans cookie là où le navigateur connaît `credentialless`. Au clic sur une vidéo, et seulement quand l'app est seule : `https://www.youtube-nocookie.com` et `https://player.vimeo.com`. Dans GFS, c'est GFS qui pose le lecteur.

## Bibliothèques que l'app charge elle-même
ECharts 6.1.0, par l'extension `graphique` seulement, au premier graphique affiché. Des fichiers de police `@fontsource` 5.3.0, par l'extension `polices` seulement. `pdfjs` 1.0.0 (la copie de GFS), par l'extension `pdf` seulement, quand on pose un PDF. Aucune sans ces extensions.

## Sécurité
- S1 · tenue · politique dans `index.html`
- S2 · tenue · `default-src 'none'` ; `frame-src https:` (voir S3)
- S3 · non tenue · `frame-src https:` pour l'aperçu d'un lien (le site dans un cadre `sandbox` vide, au clic seulement), que le porteur a voulu ; il a choisi de laisser la règle en rouge (23/12). `img-src blob:` : les images que la page dessine elle-même. `connect-src` : `'self'`, `https://docs.getgrist.com`, `https://grist.numerique.gouv.fr` et l'adresse des polices
- S4 · tenue · le script de Grist par son adresse entière, la carte d'importation par son empreinte
- S5 · tenue · ECharts 6.1.0 et pdf.js (`pdfjs` 1.0.0), par leurs extensions, version et empreinte données par GFS
- S6 · tenue · rien ne quitte le document ; aucun secret dans le dépôt
- S7 · tenue · Dependabot suit le kit
- S8 · tenue · `violations-start.js` en premier import
- S9 · tenue · `SECURITY.md`

## Impasses
| État | Ce que voit la personne |
|---|---|
| Lien d'une image | carte de lien, et comment coller l'image elle-même |
| Site qui refuse d'être encadré | la phrase, et coller une capture sur la carte |
| Aucune table d'événements, ou aucun agenda | ce qu'il faut créer, et où |
| Fichier vidéo ou son déposé | la phrase : le mettre en ligne et coller son lien |
| Aucun fichier d'une autre app | la phrase, « Choisir un fichier » et « Poser un lien web » |
| Graphique sans l'extension, ou app seule | grisé avec la raison ; dans GFS, « Ajouter l'extension » |
| Rapport ou graphique retiré | la carte le dit |
| Note glissée sur un calendrier où l'on ne peut pas écrire | le jour s'entoure de rouge, la note revient, la raison est dite |
| Note cachée d'une séance privée | sa place et sa couleur ; un double clic dit pourquoi |
| Écrire dans une table de Calendar+, dans GFS | grisé avec la raison, « Ouvrir Calendar+ » |
| Accès refusé, document muet | phrase et « Réessayer » |
| Aucun tableau | « Nouveau tableau », « Importer », les modèles |
| Lecture seule | outils grisés avec la raison, « Réessayer d'écrire » |
| Fichier de la suite, app seule | grisé avec la raison, et « Poser un lien web » |
| Aucune table à insérer | phrase et « Relire » |
| Aucune table de tâches | « Une nouvelle table de tâches » |
| Document sans table des réponses | l'accord demandé au premier lancement |
| Sondage pas lancé, ou terminé | la phrase, et « Lancer » ou « Relancer » |
| Extension « Design et maquettes » éteinte, ou app seule | outils et modèles visibles, grisés, avec la raison ; le clic mène à l'installation, ou dit où trouver l'extension |
| Aucun écran à lire | la phrase, et « Ajouter un écran » |
| Marque jamais enregistrée | les couleurs et polices d'origine, et « Enregistrer », qui demande l'accord |
| Lien vers un écran supprimé | la phrase, la lecture continue |
| Rien à présenter | « Dessiner un cadre » |
| Enregistrement refusé | état rouge, un clic réessaie ; quitter demande confirmation |
| Tableau supprimé par une autre personne | retour à la liste, avec la phrase |
| Fichier ou ligne disparus | carte en tirets, phrase au double-clic |
