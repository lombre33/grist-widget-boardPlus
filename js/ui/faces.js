// Les visages : la photo d'une personne quand la table des personnes en porte une, ses initiales sinon. Une photo est lue une fois, réduite, et gardée en mémoire seulement.
import { h } from '../../kit/js/dom.js';
import { guessAll, kindOf } from '../core/cards.js';
import { initials } from '../core/palette.js';
import { firstOf } from '../grist/attachments.js';

const SIZE = 128;
// Un carré au milieu de l'image, en `data:` : la seule forme que la politique de la page et les exports acceptent.
async function square(blob) {
  const image = await createImageBitmap(blob);
  const side = Math.min(image.width, image.height);
  const canvas = h('canvas', { width: SIZE, height: SIZE });
  canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return canvas.toDataURL('image/png');
}
export class Faces {
  constructor(app) { this.app = app; this.photos = new Map(); this.people = new Map(); this.reading = new Set(); }
  // La photo d'une pièce jointe : null tant qu'elle n'est pas lue, ou si elle ne se lit pas. À l'arrivée, ce qui la montre se redessine une fois pour toutes les photos.
  photo(id) {
    if (!id) return null;
    if (!this.photos.has(id)) {
      this.photos.set(id, null);
      const read = this.app.port.files.read(id).then(blob => blob && square(blob)).then(data => { if (data) { this.photos.set(id, data); this.again(); } }).catch(() => {}).finally(() => this.reading.delete(read));
      this.reading.add(read);
    }
    return this.photos.get(id);
  }
  again() { this.later ??= setTimeout(() => { this.later = null; const { app } = this; app.redrawCards(); for (const el of app.store.list()) if (el.style.who && el.key !== app.editor.key) app.renderer.draw(el.key); app.emit('peers'); }, 80); }
  // Les personnes du document et leur photo, par adresse et par nom. Rien n'est lu si aucune table de personnes n'a de colonne de photos.
  async learn() {
    const { cards } = this.app;
    for (const table of [...cards.tables.values()].filter(x => kindOf(x, cards.tuesday) === 'person').slice(0, 3)) {
      const cols = guessAll(table, 'person');
      if (!cols.photo) continue;
      try {
        for (const row of await cards.read(table.id)) {
          const id = firstOf(row[cols.photo]);
          const name = [row[cols.first], row[cols.title]].filter(Boolean).join(' ');
          if (id) for (const key of [row[cols.email], name]) if (typeof key === 'string' && key) this.people.set(key.toLowerCase(), id);
        }
      } catch (error) { /* sans droit de lire cette table, les initiales */ }
    }
    if (this.people.size) this.again();
  }
  of({ name = '', email = '' } = {}) { return this.photo(this.people.get(String(email).toLowerCase()) ?? this.people.get(String(name).toLowerCase())); }
  // Avant un fichier fabriqué sans écran : les photos des cartes, lues ou refusées.
  async ready(list) { for (const el of list) if (el.type === 'card') this.app.renderer.cardContent(el); await Promise.all(this.reading); }
  // Ce que porte un rond : la photo ou les initiales.
  inside(person) { const data = this.of(person); return data ? h('img', { src: data, alt: '', draggable: 'false' }) : initials(person.name); }
}
