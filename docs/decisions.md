# Choix de Board+

Les choix pris en autonomie le 23/12/2026, avec leur raison. Chacun peut être revu.

| Choix | Raison | Ce que ça coûte |
|---|---|---|
| Une ligne par élément (`Board_Elements`) et une fusion à trois, champ par champ | Marche partout où Grist marche, se lit et se corrige dans Grist, le partage par ligne de la suite s'y applique | Deux personnes qui changent le **même champ** (la place, la couleur) au même instant : le dernier gagne. Le texte et le style, eux, se réunissent |
| Pas de Yjs (le cahier le proposait) | Il fallait un document binaire de plus et une table relue en continu ; la fusion par champ, et par passage dans un texte (`js/core/textmerge.js`), couvre l'usage d'un tableau | À trois ou plus au même instant dans la même note, un mot peut, très rarement, apparaître deux fois (28 fois sur 3 000 essais au hasard à trois, 0 à deux) |
| `Board_Live` : une ligne par personne, relue à 250 ms environ à plusieurs, à 3 s seul | L'API des widgets n'a pas de canal temps réel | Des actions de plus dans l'historique du document quand on est plusieurs |
| Chaque écriture d'un texte porte ses tours (`_t` dans `Style`) | Grist garde la dernière écriture sans prévenir : ainsi, qui a été recouvert le voit et remet ses mots | Quelques dizaines de signes par élément modifié |
| Pas de liaison directe entre navigateurs (WebRTC) | Elle passerait à côté des droits de Grist et demanderait un serveur extérieur hors d'un même réseau | Environ un tiers de seconde entre deux écrans, pas l'instant même |
| Aucune bibliothèque (ni perfect-freehand ni rbush) | Règle de la suite, page plus légère, rien à mettre à jour | Le trait du crayon a une épaisseur constante |
| Tables et colonnes en anglais (`Board_Boards`, pas `Board_Tableaux`) | Règle 15 du guide des apps | Diffère du cahier v1 |
| Images en texte dans `Board_Images`, réduites | Les pièces jointes demandent un jeton et une politique de sécurité plus ouverte | Le document grossit de 1,4 Mo au plus par image |
| `BoardKey` en plus de la référence `Board` | Grist vide les références d'une ligne retirée : sans clé, un tableau restauré depuis la corbeille serait vide (mesuré, Grist 1.7.19) | Une colonne de texte de plus |
| Un style par élément (gras, taille…), pas par mot | Tient dans une note, s'exporte pareil partout | Pas de mot en gras au milieu d'un texte |
| Cartes mentales lues et écrites sans bibliothèque (XML, zip et Markdown maison, dans `js/core/`) | Le besoin est étroit ; le navigateur sait déjà décompresser ; la règle « aucune bibliothèque » tient | Ce que nos lecteurs ne connaissent pas est compté et laissé de côté |
| Une carte mentale est faite de formes et de connecteurs ordinaires, pas d'un type à part | Tout le reste (style, vote, tâches, export) marche dessus sans rien de plus ; elle s'exporte depuis n'importe quel dessin relié | Depuis la 0.8.0, l'arbre se range seul tant que personne ne l'a arrangé à la main |
| Zoom de 1 % à 1600 %, et la taille de ce qu'on crée suit le zoom hors de 35 à 280 % | Sinon une note posée de loin fait deux points, et de près elle couvre l'écran | Les épaisseurs et tailles ainsi créées ne sont pas dans la liste des choix de la barre |
| Essais croisés (`test/croise.test.mjs`) : chaque sorte d'élément × chaque opération et chaque format | Demandé par Antoine : une fonction neuve se vérifie avec toutes les précédentes | Une fonction neuve s'ajoute à la liste, sinon elle n'est pas croisée |
| Une vidéo est une carte de lien dont l'adresse mène à YouTube ou Vimeo, pas un type à part | Aucun changement de schéma ; les cartes déjà posées se lisent aussi ; une ancienne version montre le lien | D'autres sites demanderaient d'ouvrir une adresse de plus |
| Rien n'est chargé avant le clic, donc la vignette est neutre | Ni YouTube ni Vimeo ne savent qui ouvre le tableau | Pas d'aperçu de la vidéo |
| Aperçu d'un lien : le site lui-même dans un cadre `sandbox` vide, au clic (choix d'Antoine, 23/12/2026) | Aucun tiers ne reçoit les liens ; aucun script ne tourne | Exception à S3 (`frame-src https:`) ; les sites qui refusent d'être encadrés, ou faits tout en scripts, restent vides : une capture se colle sur la carte |
| Une fiche n'écrit que les champs changés | Deux personnes sur la même ligne ne s'écrasent pas | « Annuler » du tableau ne défait pas une écriture dans une autre table |
| Une image donnée par son lien reste un lien | L'afficher ouvrirait l'app à tous les sites (règle S3) ; collée, l'image est gardée dans le document | Un copier-coller de plus |
| Hors de Grist, la page montre une démonstration | Essayer avant d'installer | Aucun |
| Un sondage ou un quiz est un élément (`activity`) ; lancé ou terminé est un réglage du tableau (`act:<clé>`) | « Annuler » ne relance pas un sondage, et une copie repart sans réponses | Un réglage reste quand l'élément est supprimé (sans effet) |
| Les réponses ont leur table, `Board_Answers`, créée au premier lancement dans les documents d'avant la 0.3.0 | Elles s'exploitent dans Grist, et un ancien document s'ouvre sans rien demander | Une septième table |
| Le temps d'un quiz se compte sur chaque poste, depuis l'instant où il voit le lancement | Les horloges des postes diffèrent, et le direct met une à deux secondes | La fin ne tombe pas à la même seconde pour tous |
| Pas d'anonymat promis | L'historique de Grist garde l'auteur de chaque écriture | La fenêtre le dit à la personne qui prépare le sondage |
| Design et maquettes (V2) sans aucune dépendance, en extension `design` gérée par la suite (`extensions/design/`), indisponible app seule | Demande d'Antoine du 23/12/2026 | App seule, on voit ces fonctions grisées, on ne s'en sert pas |
| Le dessin des pages, piles, composants et éléments d'interface reste dans le socle (`js/core/`, `css/elements.css`) ; seuls les gestes, les volets et la lecture sont dans l'extension | Un tableau s'ouvre, se modifie et s'exporte entier sans elle (contrat de la suite, 2.6) | Le socle porte du code qu'il n'offre pas à créer |
| Le studio prend la place de la barre d'outils, collé au bord ; les réglages sont en onglets à droite | On dessine une page comme dans un outil de design, sans deux barres côte à côte | Notes, crayon et connecteurs passent par l'onglet « Éléments » pendant ce temps |
| La marque (couleurs, polices) appartient à Board+, dans `Board_Brand`, créée avec accord au premier enregistrement | La suite n'a pas de marque commune à lire ; la table se reprendra telle quelle si elle en a une. À confirmer | Une table facultative ; les autres apps ne la voient pas encore |
| Une variable s'écrit `#Table.Colonne`, comme dans Publipostage+ | Une seule écriture à apprendre dans la suite. À confirmer | Un vrai dièse suivi d'une table et d'une colonne qui existent est lu comme une variable |
| Pile, composant, lien d'écran et mise en forme sont dans la colonne `Style` (`pile`, `master`, `use`, `go`…) | Aucune colonne nouvelle : la V1 ouvre un tableau de la V2 et garde ce qu'elle ne connaît pas | Ces réglages se lisent moins bien dans Grist |
| Polices du poste, en neuf familles, pour l'app seule | Rien à télécharger | Le rendu varie un peu d'un poste à l'autre |
| En lecture, un sondage est vivant, le reste est une copie du tableau | On essaie une maquette avec de vraies réponses, sans risquer de la modifier | Une réponse donnée en lecture compte |
| Replier est un état de l'élément (`fold` dans `Style` : `true`, ou les côtés repliés, « w »), partagé par tous ; un bouton par côté ; en lecture seule et en présentation, il ne vaut que pour l'écran de la personne | Aucune colonne nouvelle ; tout le monde voit la même carte | Une version d'avant la 0.8.0 montre tout déplié, et un cadre replié comme un bandeau vide |
| Un cadre replié marque son contenu (`in`) au lieu de le recalculer | Son contenu dépasse du bandeau : la géométrie ne suffit plus | Rien |
| L'arbre se range seul s'il l'était déjà ; un sujet déplacé à la main arrête le rangement (menu « Ranger la carte » pour le reprendre) | On ne défait jamais une disposition choisie | Une carte arrangée à la main peut laisser un vide en se repliant |
| Une case à cocher est du texte, `[ ]` ou `[x]` en début de ligne | S'exporte et se copie partout, sans changement de schéma | Une seule ligne par case |
| Graphiques de Grist BI : une extension de GFS (`graphique`, ECharts 6.1.0) | Règle d'Antoine : une dépendance passe par une extension, à la version des autres apps | Indisponible quand Board+ est seule |
| Un graphique est redessiné ici avec le module du kit, en image, toujours sur fond clair | Même rendu que Grist BI, et l'export PNG, PDF ou SVG le garde | Ni survol ni filtre : pour cela, « Ouvrir » le rapport |
| Les cartes des apps sont relues chaque minute, sauf la table de Publipostage+ | Cette table contient des documents entiers, lourds à relire | Un document renommé se voit à la réouverture du tableau |
| Une réponse de Form+ posée en note n'est pas signée | La note porterait le nom de qui la pose, pas de qui a répondu | Aucun |
| Board+ n'écrit jamais dans les tables d'une autre app de la suite, dans GFS | Le courtier le refuse | Changer un événement demande d'ouvrir Calendar+ |
| PDF écrit par l'app, en traduisant son propre SVG (`js/core/svg-pdf.js`), sans pdfmake | Un seul dessin à tenir pour l'écran exporté et le papier ; règle des dépendances ; un tableau pèse quelques Ko | Une balise nouvelle dans `svg.js` doit être apprise ; d'ici là, la page sort en image, jamais fausse |
| Polices libres : une extension de GFS (`polices`), fichiers @fontsource 5.3.0 chez jsDelivr, empreintes de Publipostage+ | Règle d'Antoine sur les dépendances, mêmes versions | Alphabet latin seulement ; `connect-src` ouvre cette seule adresse |
| Une version est une photographie des éléments en JSON, dans `Board_Versions` | Une ligne par version, relue seulement quand la fenêtre s'ouvre ; restaurer compare élément par élément et ne touche pas le reste | Les commentaires, votes, réponses et réglages du tableau ne reviennent pas en arrière |
| Les versions ne suivent ni la copie ni le partage d'un tableau | Une version peut contenir ce que la personne a retiré avant de partager | Un tableau partagé repart sans son historique |
| « Faire participer » se remplit sur la carte elle-même, à la couleur de sa sorte, avec des idées toutes prêtes | On voit ce qui sera posé ; personne ne part d'une page blanche | Une idée ne remplace jamais ce que la personne a écrit |
| Une liste est du texte (« • », « 1. », « [ ] ») | Se copie, s'exporte et se lit dans Grist sans conversion | Une ligne longue ne se décale pas sous sa puce |
| Le calendrier sur le tableau est une carte dessinée par Board+, avec les calculs du calendrier du kit (`noyau/`) et non ses vues | Les vues du kit ont leurs gestes et leurs tailles : dans un plan que l'on agrandit, elles se disputeraient la souris ; ici le mois s'exporte aussi en PDF et en image | Le mois seulement : la semaine et la liste sont dans Calendar+ |
| Une note posée sur un jour quitte le tableau, sauf si elle est reliée, groupée, votée, commentée ou confiée : elle devient alors la carte de l'événement | Rien de ce qui tient à la note ne se perd | Deux comportements ; « Annuler » défait les deux |
| L'écriture privée cache sur le tableau, pas dans Grist | Aucun serveur : les autres écrans reçoivent la ligne ; une marque de séance dans `Style.veil`, et chacun garde chez soi la liste des siennes, si bien que rien dans les tables ne dit qui a écrit | Lisible dans `Board_Elements` par qui l'ouvre, et dans l'historique du document : le menu le dit |
| L'organigramme est une disposition, pas un objet | Les cartes restent des lignes vivantes, les traits des connecteurs ordinaires | Un changement de responsable demande de le reposer |
| Les pièces jointes passent par le jeton de Grist, vers deux serveurs nommés en entier (`docs.getgrist.com`, `grist.numerique.gouv.fr`) | La règle S3 de la suite interdit une adresse ouverte ; Calendar+ nomme les mêmes | Sur un autre Grist, app seule : les initiales, et « Joindre » grisé avec sa raison. Dans la suite, GFS joint le PDF partout |
| Lire un PDF est une extension (`pdf`), avec le pdf.js que GFS porte déjà pour Publipostage+ | Règle du porteur : aucune bibliothèque dans l'app, la même version que les autres apps | App seule : l'entrée reste visible et dit d'ouvrir la suite. Les pages deviennent des images : leur texte ne se cherche pas |
| Une personne chargée est un nom et une adresse dans `Style.who` | Marche avec n'importe quelle table de personnes, l'annuaire de la suite ou un nom libre | Renommer la personne dans sa table ne change pas la pastille |
| « Télécharger » dans GFS : l'app cachée passe en lecture seule, sans présence | Fabriquer un fichier ne doit ni écrire dans le document ni montrer quelqu'un sur le tableau | Des lignes à rattacher après une restauration ne le sont qu'à la vraie ouverture |
| Boutons, grisés, écrans vides, onglets et titres viennent du kit ; « Présenter » est le seul bleu plein du tableau | Un seul jeu dans la suite, et une seule action mise en avant | « Envoyer » un commentaire est un bouton ordinaire ; « Lancer » prend la couleur de sa carte |
| Les infobulles sont dessinées par l'app (`js/ui/tips.js`) à partir du `title` de chaque bouton | Le navigateur attend une seconde et n'en montre pas la touche : les outils restaient des icônes muettes | Au survol, le `title` quitte le bouton, puis y revient |
| La vignette d'un tableau, à l'accueil, est dessinée sans aucun texte (`js/ui/mini.js`, comme la carte en bas à droite) | Une séance privée ne se trahit pas ; rien n'est gardé dans le document | Une lecture de `Board_Elements` par ouverture de l'accueil, après la liste |
| « Faire participer » : la couleur de la sorte ne reste que sur la pastille, le filet et les lettres (Antoine, 23/12/2026) | Garder une touche de couleur, en accord avec les autres fenêtres | Aucun |

Le format Excalidraw est lu et écrit ; son moteur n'est pas utilisé. tldraw est écarté (licence).

## Mesuré

Tableau de 2 000 éléments (23/12/2026, 0.16.0, `test/perf/`), dans Chromium sans carte graphique : 17 ms par image au milieu, en déplaçant, en zoomant et en glissant tout ; pire image entre 33 et 133 ms. Dans un vrai Grist 1.7.19 en local : tout enregistrer 0,8 s, ouvrir le tableau 0,2 s, déplacer les 2 000 éléments 0,6 s. « Un élément par ligne » tient donc à cette taille.

Firefox 162 (23/12/2026) : écrire, glisser, annuler, zoomer, carte mentale, calendrier, photo, exports PNG, PDF et SVG, sans erreur. Safari et les vrais lecteurs d'écran ne sont pas essayés.

Cartes mentales de vrais outils (23/12/2026) : 21 fichiers trouvés dans des paquets npm publics (4 `.mm`, dont un avec les identifiants et les icônes de FreeMind, 17 `.opml`). Les 19 qui portent une carte valide donnent autant de sujets que de nœuds, icônes comptées ; un fichier sans nœud et un fichier mal formé sont refusés. Aucun `.xmind` fait par XMind n'a pu être trouvé.
