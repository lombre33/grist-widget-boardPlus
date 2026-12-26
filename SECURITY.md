# Politique de sécurité

Pour signaler une faille, en privé : onglet « Security » du dépôt, puis « Report a vulnerability » (signalement privé de GitHub). Merci de ne pas ouvrir de ticket public.

Board+ n'envoie aucune donnée de votre document à un service tiers ; la page n'appelle que son propre site et le script d'API de Grist (`docs.getgrist.com`), et sa politique de sécurité (`index.html`) ferme le reste. Une exception à l'affichage : la carte d'une vidéo ou d'une playlist YouTube demande à YouTube sa miniature (`i.ytimg.com`) et, pour une playlist, son nom (`www.youtube.com/oembed`), sans cookie pour le nom et sans dire quelle page le demande ; YouTube voit donc l'adresse IP de qui ouvre le tableau. Deux autres, toujours après un clic : l'aperçu d'un lien montre le site lui-même, dans un cadre fermé où aucun de ses scripts ne tourne ; et quand quelqu'un clique sur une vidéo posée sur le tableau, le lecteur de YouTube (sans cookie) ou de Vimeo s'ouvre, comme si l'on visitait ce site.

---

# Security policy

To report a vulnerability privately: the « Security » tab of this repository, then « Report a vulnerability » (GitHub private reporting). Please do not open a public issue.

Board+ sends no document data to any third-party service; the page calls only its own site and the Grist plugin API script (`docs.getgrist.com`), and its content security policy (`index.html`) closes everything else. One exception on display: a YouTube video or playlist card asks YouTube for its thumbnail (`i.ytimg.com`) and, for a playlist, its name (`www.youtube.com/oembed`), without cookies for the name and without saying which page asks; YouTube therefore sees the IP address of whoever opens the board. Two others, always after a click: a link preview shows the site itself, in a closed frame where none of its scripts run; and when someone clicks a video on the board, the YouTube (no-cookie) or Vimeo player opens, just as if they visited that site.
