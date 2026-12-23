// Une suite de théâtre : le cadre parent de l'app est remplacé par un objet qui répond au contrat (contexte, stockage, installation). `window.gfsPlay.extensions([...])` en allume ou en éteint ; `answers` répond à un appel à la place d'un vide.
module.exports = function host({ lang, extensions, reader }) {
  const port = new MessageChannel().port1;
  const send = data => setTimeout(() => window.dispatchEvent(new MessageEvent('message', { source: port, data: { gfs: 0, ...data } })));
  window.gfsPlay = { calls: [], told: {}, answers: {}, extensions: list => send({ type: 'evenement', nom: 'extensions', data: { extensions: list } }) };
  port.postMessage = message => {
    window.gfsPlay.calls.push(message.nom);
    window.gfsPlay.told[message.nom] = message.args;
    // `answers[nom]` : la réponse d'un essai, ou une promesse ; `{ code, message }` est un refus de GFS.
    const own = message.type === 'appel' && message.id !== undefined && window.gfsPlay.answers[message.nom];
    if (own) Promise.resolve(own(message.args)).then(data => send(data.code ? { type: 'erreur', id: message.id, ...data } : { type: 'reponse', id: message.id, data }));
    else if (message.type === 'appel' && message.id !== undefined) send({ type: 'reponse', id: message.id, data: message.nom === 'contexte' ? { langue: lang, extensions, stockage: {}, lectureSeule: reader } : null });
  };
  Object.defineProperty(window, 'parent', { configurable: true, get: () => port });
};
