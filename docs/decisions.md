# Choix de Board+

Les choix pris en autonomie le 23/12/2026, avec leur raison. Chacun peut être revu.

| Choix | Raison | Ce que ça coûte |
|---|---|---|
| Une ligne par élément (`Board_Elements`) et une fusion à trois, champ par champ | Marche partout où Grist marche, se lit et se corrige dans Grist, le partage par ligne de la suite s'y applique | Deux personnes qui tapent **dans la même note** en même temps : la dernière frappe gagne |
| Pas de Yjs (le cahier le proposait) | Il fallait un document binaire de plus et une table relue en continu ; la fusion par champ couvre l'usage d'un tableau | Pas d'écriture à deux dans un même texte |
| `Board_Live` : une ligne par personne, relue à 400 ms à plusieurs, à 3 s seul | L'API des widgets n'a pas de canal temps réel | Des actions de plus dans l'historique du document quand on est plusieurs |
| Aucune bibliothèque (ni perfect-freehand ni rbush) | Règle de la suite, page plus légère, rien à mettre à jour | Le trait du crayon a une épaisseur constante |
| Tables et colonnes en anglais (`Board_Boards`, pas `Board_Tableaux`) | Règle 15 du guide des apps | Diffère du cahier v1 |
| Images en texte dans `Board_Images`, réduites | Les pièces jointes demandent un jeton et une politique de sécurité plus ouverte | Le document grossit de 1,4 Mo au plus par image |
| `BoardKey` en plus de la référence `Board` | Grist vide les références d'une ligne retirée : sans clé, un tableau restauré depuis la corbeille serait vide (mesuré, Grist 1.7.19) | Une colonne de texte de plus |
| Un style par élément (gras, taille…), pas par mot | Tient dans une note, s'exporte pareil partout | Pas de mot en gras au milieu d'un texte |
| Hors de Grist, la page montre une démonstration | Essayer avant d'installer | Aucun |

Le format Excalidraw est lu et écrit ; son moteur n'est pas utilisé. tldraw est écarté (licence).
