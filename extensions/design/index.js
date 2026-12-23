// L'extension « Design et maquettes » : ce que js/ui/design-entry.js charge quand la suite la dit active. Les gestes (gestures.js), les deux volets (studio.js, props.js), la lecture d'une maquette (player.js) et
// « une page par ligne » (fuse.js). Elle importe l'app et le kit, jamais une autre extension ; aucune bibliothèque.
import { BrandStore } from '../../js/grist/brand.js';
import { Gestures } from './gestures.js';
import { FuseWindow } from './fuse.js';
import { Player } from './player.js';
import { Props } from './props.js';
import { Studio } from './studio.js';

const NARROW = 1000; // en dessous, un seul volet à la fois : le tableau doit rester visible
export class DesignTools extends Gestures {
  async start() {
    const { app } = this;
    app.brand = new BrandStore(app.port);
    await this.readBrand();
    app.studio = new Studio(app, this);
    app.props = new Props(app, this);
    app.player = new Player(app, this);
    this.fuseWindow = new FuseWindow(app, this);
    app.root.append(app.studio.node, app.props.node, app.player.node);
  }
  // Sans la marque, les couleurs du tableau suffisent.
  async readBrand() { try { await this.app.brand.load(this.app.model); } catch (error) { /* une table refusée à la lecture n'arrête pas l'app */ } }
  // Une page qui se voyait en entier se voit encore en entier quand un volet s'ouvre ou se ferme.
  #whole() {
    const { app } = this;
    const sheet = this.current();
    const [top, right, bottom, left] = app.pads(true);
    const { rect } = app.camera;
    const p = sheet && app.camera.toScreen(sheet);
    return sheet && p.x >= left - 20 && p.y >= top - 20 && p.x + sheet.w * app.camera.z <= rect.width - right + 20 && p.y + sheet.h * app.camera.z <= rect.height - bottom + 20 ? sheet : null;
  }
  // `run` ouvre, ferme ou replie un volet.
  shift(run) {
    const { app } = this;
    const sheet = this.#whole();
    const before = app.middle;
    run();
    app.drawers();
    if (sheet) { if (!this.#whole()) app.fit([sheet]); return; }
    // Sinon, ce qui était au milieu y reste.
    if (app.sel.size) return;
    const after = app.middle;
    app.camera.pan((after.x - before.x) * app.camera.z, 0);
  }
  openStudio(on, tab = null) {
    const { app } = this;
    this.shift(() => { if (on && innerWidth < NARROW) app.props.toggle(false); app.studio.toggle(on, tab); });
  }
  openProps(on) {
    const { app } = this;
    this.shift(() => { if (on && innerWidth < NARROW) app.studio.toggle(false); app.props.toggle(on); });
  }
  play(key = null) { if (this.app.editing) this.app.editor.stop(); this.app.player.start(key); }
  fuse(key) { this.fuseWindow.open(key); }
  // L'extension vient d'être éteinte.
  close() {
    const { app } = this;
    if (app.mode === 'play') app.player.stop();
    app.studio.toggle(false);
    app.props.toggle(false);
    app.drawers();
  }
}
