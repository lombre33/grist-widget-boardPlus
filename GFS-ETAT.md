# GFS-ETAT : Board+

Mis à jour le 2026-12-26, pour la 0.30.0 (kit 0.53.0).

## Consignes
- 001 · faite · 0.15.0 · « Télécharger » joué dans une copie jetable de GFS (`8c5ca67`, vrai Grist, 700 × 400) : le ZIP porte le `.json` et le PDF, rien n'est écrit dans le document pendant la fabrication (ni élément, ni date, ni présence)
- 002 · faite · 0.18.0 · mesuré par `test/browser/composants.cjs` à 700 × 400, clair français et sombre anglais : au plus un bleu plein par écran, un seul grisé (tirets, aucune transparence, 4,5:1 au moins, la raison en infobulle et au clic), plus aucun bouton `disabled`. Rejoué avec la 0.19.1 dans une copie jetable de GFS (`a3bdc4a3`, 700 × 400, clair français et sombre anglais) : mêmes mesures sur l'accueil, le tableau, l'atelier, « Insérer » et « Faire participer », aucun refus du courtier
- 003 · lue · aucun code attendu ; `Board_Versions` reste hors de `partage.liees`. **À revoir** : essayé avec deux comptes, elle reste alors lisible par tout le document (« Demandes à GFS », première ligne)
- 004 · faite · 0.21.0 · message envoyé au porteur le 23/12 ; relevé dans « Dépendances : pourquoi celle-là »
- 005 · faite · 0.21.0 · joué dans une copie jetable de GFS (`1d7af218`, grist-static, 700 × 400, français clair) avec une doublure de Calendar+ (la réception de votre sonde O, qui écrit dans `Calendrier_Events`) : Calendar+ installé depuis la fenêtre des apps, la question des tables, trois événements demandés, deux créés et changés en cartes reliées, un refusé (`GFS_ACCES`) resté en note avec sa raison ; et, avec votre manifeste actuel de Calendar+, le `GFS_REFUSE` dit à la personne. À rejouer avec la vraie Calendar+ après sa 028
- 006 · faite · 0.25.0 · voir « Fenêtres et liens » ; rien changé dans le code

### Ce que Board+ garde de différent (002) : au porteur de décider
- **La fenêtre « Faire participer » et ses cartes** : décidé par le porteur le 23/12 : on garde une touche de couleur par sorte (sondage, quiz…), mais moins. Dans la fenêtre, elle ne reste que sur la pastille de la liste, le filet de la carte et les lettres des réponses ; liste, choix, interrupteurs et boutons sont ceux des autres fenêtres. Sur le tableau, « Lancer » prend la couleur de sa carte.
- **Les listes verticales** de « Insérer », « Faire participer » et « Versions » : dix sources ne tiennent pas dans une rangée d'onglets à 700 px. Les réglages d'un élément, eux, ont les onglets du kit.
- **Le studio de l'extension « Design et maquettes »** : la palette de gauche (une icône et son nom dessous), les tuiles à poser, les pastilles de couleur, les rangées de choix exclusifs, les champs de mesure sans bord. C'est l'outil de dessin lui-même.
- **La palette d'outils du tableau** : icônes de 18 px (16 px pour une icône seule ailleurs, au lieu de 14), parce que rien d'autre ne dit l'outil ; 38 px de haut au doigt.
- **Un bouton enfoncé** (`aria-pressed`) : fond `--accent-soft`, le kit n'ayant pas cet état.

## Changements qui touchent GFS
- 2026-12-26 · 0.30.0 · miniatures des vidéos YouTube et lecture des playlists : `img-src` s'ouvre à `https://i.ytimg.com/vi/`, `connect-src` à `https://www.youtube.com/oembed` (S3 : adresses exactes), demande du porteur. Si GFS sert l'app avec sa propre politique, y ajouter ces deux adresses ; sans elles, la vignette reste neutre. Dans GFS, une playlist se lit par `lecteur.afficher` avec sa première vidéo. Ni table, ni droit de plus. Pas joué dans une copie de GFS
- 2026-12-23 · 0.29.1 · cartes mentales : cases à cocher et branches repliées gardées à l'import et à l'export. Ni table, ni droit, ni adresse de plus
- 2026-12-23 · 0.29.0 · mise en forme de quelques mots, étiquettes et icônes, liens entre éléments, connecteurs coudés, citations, préparation d'une présentation, calendrier en semaines et en chronologie : interface et `Style` seulement (une citation est dans le texte du commentaire). Ni table, ni droit, ni adresse de plus. Pas joué dans une copie de GFS
- 2026-12-23 · 0.29.0 · une table de Grist et un kanban vivants sur un tableau : lisent et écrivent les tables de la personne, avec les droits déjà déclarés, au geste seulement (case corrigée, ligne ajoutée, carte glissée). La table d'une autre app se montre sans s'écrire (cadenas et raison). Ni table, ni droit, ni adresse de plus. Joué dans un vrai Grist 1.7.19 (`test/grist/tables.cjs`), pas dans une copie de GFS
- 2026-12-23 · 0.28.0 · `actions.importer` : six entrées de plus, `drawio` (`.drawio`, `.dio`), `visio` (`.vsdx`, `.vdx`), `svg` (`.svg`), `tableur` (`.csv`, `.xlsx`), `bpmn` (`.bpmn`), `canevas` (`.canvas`) ; la première s'appelle « Board+, Excalidraw ou Lucid ». GFS n'envoie qu'un fichier à la fois : un SVG de Lucid et son CSV se déposent ensemble dans Board+. À recopier par GFS
- 2026-12-23 · 0.27.0 · **app seule** : droits par tableau, par des règles d'accès que Board+ pose sur ses tables avec l'accord d'un propriétaire (notes « Board+ : droits · »), et, s'il le garde coché, la structure réservée aux propriétaires. Dans GFS, l'entrée du menu est grisée et rien n'est écrit : le partage de la suite décide. Un document réglé ainsi app seule puis ouvert dans GFS : « Activer le partage » laisse ces tables de côté tant que ces règles ne sont pas retirées ; Board+ le dit. Colonnes facultatives : `CreatedBy`, `Readers`, `Writers` (`Board_Boards`), `BoardReaders`, `BoardWriters` (tables liées), `Access` (`Board_Live`)
- 2026-12-23 · 0.26.0 · droits : l'app appelle `GfsLink.origins()` à l'accueil (« Lecture seule » sur un tableau, renommer et supprimer grisés). La lecture seule d'un tableau s'arrête quand on le quitte ; un droit rendu ou retiré se voit en une vingtaine de secondes ; un accès perdu ne se dit plus « supprimé ». La fenêtre « Versions » prévient quand sa table n'est pas protégée. Ni table, ni droit, ni adresse de plus. Joué avec deux comptes dans un vrai Grist 1.7.19, règles posées par votre `planSharing` (`2d9bc53`) : `test/grist/droits.cjs`. **Pas joué** : la fenêtre « Partager… » elle-même, `origins()` dans la vraie suite, les groupes et les espaces
- 2026-12-23 · 0.25.0 · fenêtre « Insérer » : pour afficher la liste des fichiers des autres apps, Board+ lit seulement leurs colonnes de nom, de type et de date, par l'API du serveur (`/sql`, une lecture, avec le jeton en lecture seule déjà déclaré), au lieu de charger le contenu de tous les documents par le courtier. Seulement des tables que `lit` nomme, et seulement sur les serveurs que `connect-src` nomme ; sinon, ou si Grist refuse, `fetchTable` comme avant. `gfs.json` : la raison de `permissions.jeton` le dit. **Dites-nous si vous préférez que cela passe par le courtier** (il faudrait pouvoir lire quelques colonnes d'une table)
- 2026-12-23 · 0.24.0 · une page entière de Grist BI, vivante et filtrable, sur un tableau : lit `BI_Dashboard_Config` et les tables que le rapport nomme, avec les droits déjà déclarés. L'image d'une page de Publipostage+ garde son origine (`Style.page`) et se refait par `GfsLink.fabriquer` (`png`), au clic seulement. `gfs.json` : poids `design` 97, `graphique` 4. Ni table, ni droit, ni adresse de plus. Rejoué dans un vrai Grist 1.7.19 (sans l'extension) et dans une fausse suite (avec) ; **pas rejoué** dans une copie de GFS
- 2026-12-23 · 0.23.0 · cacher un élément (œil) : interface et `Style` seulement. Ni table, ni droit, ni adresse de plus
- 2026-12-23 · 0.21.0 · kit 0.53.0 ; `gfs.json` : `actions.demander` (`calendrier`, `evenement.creer`) : **recopier `gfs.json`**, sans quoi la demande est refusée. Dans GFS, des notes choisies, une note lâchée sur un jour du cadre « calendrier » et « Ajouter un événement » passent par `GfsLink.demander`. Toujours une heure de début et une de fin, jamais de journée entière ; un titre de plus de 200 signes part coupé, son texte entier dans `note`. Après `GFS_ECHEC` ou `GFS_INACTIF`, Board+ relit `Calendrier_Events` et reconnaît par leur titre les événements arrivés. App seule, rien ne change. Ni table, ni droit, ni adresse de plus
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
Aucune.

## Demandes à GFS
- **partage · `Board_Versions` · avant le reste** : hors de `partage.liees` (consigne 003, point 2), elle ne reçoit aucune règle. Mesuré : une personne à qui un tableau est fermé lit par l'API toutes ses versions, contenu compris. L'ajouter telle quelle à `liees` montrerait l'historique aux invités, ce que la 003 voulait éviter. Il faut une troisième conduite, par exemple `{ "table": "Board_Versions", "colonne": "Board", "pour": "admin" }` : lue et écrite par les administrateurs du tableau et les propriétaires seulement. Board+ la déclarera dès que le contrat l'accepte. D'ici là, sa fenêtre « Versions » prévient la personne.
- partage · une table liée créée après l'activation (`Board_Answers`, dans un document d'avant la 0.3.0) reste sans règle, donc lisible de tout le document, jusqu'à ce qu'un propriétaire complète le partage. Mesuré au niveau de Grist. Proposer de compléter dès qu'une table déclarée dans `partage.liees` apparaît sans ses colonnes d'aide.
- corbeille · Grist vide la Référence `Board` des lignes liées quand la ligne du tableau part. Après une restauration, qui n'est pas propriétaire voit donc un tableau vide, jusqu'à ce qu'un propriétaire l'ouvre (Board+ rattache alors les lignes par `BoardKey`). Mesuré avec vos règles. Remettre la Référence à la restauration, d'après `suppression.liees` (`colonne`, `fichier`) et `partage.liees`.
- partage · qui écrit dans un tableau peut écrire un vote, une réponse ou un commentaire au nom d'un autre : `Voter`, `Name` et `Author` sont du texte que l'app remplit (lu dans le code et les règles, pas attaqué). Une règle « sa propre ligne seulement » demande une adresse écrite par Grist, comme `GFS_Author` sur les fichiers : la poser aussi sur les tables liées qui le déclarent. Sans urgence : Board+ ne présente pas ses votes comme infalsifiables.
- **`apercu` · 0.22.0 · voir une autre app en direct sur un tableau** (demande du porteur, 23/12 : « un aperçu dynamique des apps dans Board+, par exemple voir PP+ », puis Grist BI, Form+, Tuesday et Calendar+ au moins). Board+ ne peut pas le faire seule : un cadre qu'elle poserait dans le sien a l'origine « null » et n'est pas la source que le courtier attend. Même idée que `lecteur.afficher` (5.2, point 11) : GFS pose la vraie app par-dessus celle de Board+, à l'endroit de la carte. Proposition, à corriger librement :
  1. `apercu.afficher { id, app, fichier, type, rect, zone, echelle, page? }`, puis `apercu.deplacer { id, rect, zone, echelle }`, `apercu.masquer { id, masque }`, `apercu.fermer { id }`. `rect` et `zone` comme pour le lecteur ; `echelle` : le zoom du tableau, le cadre gardant sa largeur naturelle et GFS le réduisant (sans quoi l'app se remet en page à chaque cran de zoom).
  2. Un événement `apercu { id, etat, raison? }` : `chargement`, `pret`, `ferme`, `refuse` (app non installée, fichier introuvable, accès refusé). Board+ montre sa carte habituelle tant que ce n'est pas `pret`, et la raison d'un refus.
  3. **Lecture seule d'abord** : l'app montrée a sa propre session du courtier, avec ses droits à elle (pas ceux de Board+), sans aucune écriture. Elle reçoit au contexte `apercu: true` et montre son contenu sans barres ni panneaux. On filtre, on défile, on change de page ; pour modifier, on ouvre le fichier.
  4. **Un ou deux aperçus vivants à la fois**, démarrés au clic, jamais tout seuls à l'ouverture d'un tableau. Ils se ferment quand Board+ est cachée ou remplacée. Board+ masque l'aperçu pendant un déplacement, un zoom, un menu ou une fenêtre, comme pour une vidéo.
  5. Déclaration : chez Board+, `actions.apercu: ["publipostage", "bi", "form", "tuesday", "calendrier"]` ; chez l'app montrée, une clé qui dit qu'elle sait s'afficher ainsi. Tant qu'une app ne le dit pas, le bouton est grisé dans Board+ avec la raison.
  6. Une clé au contexte, `apercus` (les apps qui savent se montrer ici), et son événement, pour griser juste.
  Deux questions : combien de cadres vivants GFS accepte-t-il sans gêner Grist, à mesurer sur Publipostage+, la plus lourde ? La touche Échap dans l'aperçu peut-elle rendre la main à Board+ ?
  Ordre proposé : Publipostage+ d'abord (la seule que Board+ ne sait pas redessiner), puis Form+, Tuesday et Calendar+. **Grist BI peut attendre** : Board+ prépare de son côté une page de rapport entière et interactive avec le module graphique du kit, sans rien demander à GFS.
- `fabriquer` · 0.22.0 · sans urgence · un champ `page` (un entier) pour demander l'image d'une page précise. Aujourd'hui Publipostage+ refuse un `png` dès que le document a plusieurs pages (`manyPages`, lu dans son code) : Board+ ne peut donc poser que les documents d'une page.
- labo · `run-board-app.mjs` pose sa première note au milieu du tableau vide, où se trouvent depuis la 0.19.0 des boutons de départ : viser plus haut (`box.y + 80`).
- `demander` · 0.21.0 · deux actions de plus chez Calendar+, sans urgence : changer la date d'un événement (le glisser d'un jour à l'autre dans le cadre « calendrier ») et corriger ses champs depuis sa carte. D'ici là, les deux restent grisés dans GFS avec la raison.
- `lecteur.afficher` · 0.30.0 · sans urgence · un champ `liste` (le numéro d'une playlist YouTube), pour lire toute la playlist (`embed/videoseries?list=…`) et non sa première vidéo seulement.
- kit · 0.51.0 · `js/gfs-link.js` · `context()` laisse de côté `lecteurs` (absent de `FIXED`) : l'app ne peut pas savoir quels sites GFS joue. L'ajouter, avec l'événement `lecteurs`. D'ici là, Board+ se fie à sa propre déclaration.
- kit · 0.52.0 · `css/composants.css` · un état enfoncé (`aria-pressed="true"`) pour `.gf-btn`, et une rangée de choix exclusifs : chaque app qui a une barre d'outils l'écrira sinon de son côté.
- kit · 0.52.0 · `js/dialogs.js` · une confirmation `danger` a le même bouton bleu plein qu'une autre : un rouge dirait que « Supprimer » ne revient pas. Vu sur « Supprimer le tableau ».
- `actions.importer` · une extension a 8 signes au plus (`EXTENSION_RE`), `.excalidraw` en a 10 : la porter à 12, Board+ déclarera alors ce format à part.
- autres apps · déclarer `tableau` parmi les types qu'elles acceptent dans `choose`, pour citer un tableau depuis un document ou un projet.

## Adresses que l'app appelle
Avec l'extension « Graphique » en mode CDN : ECharts 6.1.0 sur `https://cdn.jsdelivr.net`, une seule adresse exacte dans `script-src`, vérifiée par son empreinte ; en « Copie figée », celle de GFS. Aucun appel de données (le script d'API de Grist, `https://docs.getgrist.com/grist-plugin-api.js`, est nommé dans la politique). `https://docs.getgrist.com` et `https://grist.numerique.gouv.fr` : la photo d'une personne (lecture d'une pièce jointe), et app seule le dépôt d'un PDF dans une cellule, avec le jeton que Grist donne. Au clic sur « Aperçu de la page » : le site du lien, dans un cadre `sandbox` vide (ni script, ni formulaire, ni fenêtre), sans référent, sans cookie là où le navigateur connaît `credentialless`. Au clic sur une vidéo, et seulement quand l'app est seule : `https://www.youtube-nocookie.com` et `https://player.vimeo.com`. Dans GFS, c'est GFS qui pose le lecteur. À l'affichage d'une carte de vidéo YouTube : sa miniature, `https://i.ytimg.com/vi/`, et pour une playlist son nom et sa première vidéo, `https://www.youtube.com/oembed`, sans référent.

## Bibliothèques que l'app charge elle-même
ECharts 6.1.0, par l'extension `graphique` seulement, au premier graphique affiché. Des fichiers de police `@fontsource` 5.3.0, par l'extension `polices` seulement. `pdfjs` 1.0.0 (la copie de GFS), par l'extension `pdf` seulement, quand on pose un PDF. Aucune sans ces extensions.

## Dépendances : pourquoi celle-là
Vérifié le 23/12/2026 dans le registre npm (version, date, licence, paquet non abandonné) et sur osv.dev (aucun avis de sécurité sur ces versions). L'état des dépôts sources n'a pas été relu. Board+ seule n'en charge aucune.

| Bibliothèque | Ce qu'elle fait | Sans elle ? | Version, dernière publication | Règle 19 |
|---|---|---|---|---|
| ECharts (Apache-2.0), extension `graphique` | dessine les graphiques d'un rapport de Grist BI posés sur un tableau | non : il faut le même moteur que Grist BI pour obtenir le même dessin ; les graphiques propres à Board+ (sondages) sont faits sans | 6.1.0, 19/05/2026 : la dernière, la même que GFS et Grist BI | dans la règle |
| `@fontsource/*`, 23 polices (OFL-1.1, Roboto Slab en Apache-2.0), extension `polices` | les polices libres à l'écran et dans le PDF | oui pour les polices du système, qui restent le choix sans l'extension ; un PDF identique partout demande les fichiers | 5.3.0 ; la dernière est la 5.3.1 (06/12/2026), et la 5.3.2 (12/12/2026) pour Inter | **hors règle (c)** : un correctif de retard, comme Publipostage+ ; (a) et (b) tenues. La graisse normale des 23 polices est le même fichier, octet pour octet, dans la dernière version : rien ne changerait à l'écran. Retenu le 23/12 côté Board+, que le porteur peut changer : garder la 5.3.0 et monter le même jour que Publipostage+ ; Board+ attend la consigne de GFS qui donnera la date et la version |
| pdf.js, le `pdfjs` 1.0.0 de GFS (`pdfjs-dist` 6.5.438, Apache-2.0), extension `pdf` | lit un PDF pour en poser les pages | non : aucun navigateur ne donne les pages d'un PDF à une page web | 6.5.438, 01/11/2026 : la dernière, la copie de GFS | dans la règle |

## Fenêtres et liens
Tout s'ouvre au clic de la personne, avec `noopener,noreferrer`. **Aucune fenêtre ouverte ne parle avec Board+** : ouvrir l'adresse à sa place suffira.

| Où | Ce que voit la personne | L'adresse | Comment |
|---|---|---|---|
| Carte d'un lien, lien posé sur un élément | le site dans un nouvel onglet | venue du tableau (écrite ou collée par une personne) ; `http`, `https` ou `mailto` seulement | `window.open`, `js/ui/windows.js` |
| Vidéo, « Voir sur YouTube » ou « Voir sur Vimeo » | la vidéo sur son site | composée par l'app à partir du numéro de la vidéo, sur `www.youtube.com` ou `vimeo.com` | `window.open`, `js/ui/contextbar.js` |
| Vidéo qui ne peut pas se lire sur place (carte tournée, lecteur absent) | la même page | la même | `window.open`, `js/ui/video.js` |
| Fiche d'une personne | son adresse de courriel | `mailto:`, venue des données du document | lien `target="_blank"`, `js/ui/windows.js` |
| Fiche d'une ligne, colonne qui porte une adresse web | le site | venue des données du document ; `http`, `https` ou `mailto` seulement | lien `target="_blank"`, `js/ui/record.js` |

Aucun `tel:`. À ne pas perdre avec le droit : les téléchargements (PNG, JPG, PDF, SVG, JSON, carte mentale), faits par un lien `download` vers un `blob:` de la page, sans fenêtre ; l'aperçu d'un site, dans un cadre fermé. Les PDF et les SVG exportés portent des liens, que leur lecteur ouvre, hors de l'app.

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
| Page de rapport sans l'extension « Graphique » | chiffres et tableaux vivants ; à la place de chaque graphique, la raison, et « Ajouter l'extension » |
| Page de Publipostage+ dont la ligne a changé | « À mettre à jour » sur l'image ; app seule, grisé avec la raison |
| Calendar+ refuse des événements, ou ne sait pas encore les recevoir | « 2 créés, 1 refusé », la raison, les refusées restent des notes prêtes à repartir, « Ouvrir Calendar+ » |
| Calendar+ met longtemps à répondre | la fenêtre se ferme, le résultat s'annonce |
| Note glissée sur un calendrier où l'on ne peut pas écrire | le jour s'entoure de rouge, la note revient, la raison est dite |
| Note cachée d'une séance privée | sa place et sa couleur ; un double clic dit pourquoi |
| Corriger ou déplacer un événement de Calendar+, dans GFS | grisé avec la raison, « Ouvrir Calendar+ » |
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
