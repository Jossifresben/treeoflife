// The window on a path (home page). PathDialog.astro renders each published letter entry once, into a <template> keyed by
// its lens and letter ("western:aleph", "jewish:aleph"); this island opens the one for the path the reader clicks, its row
// in the list or its line in the drawing, in a modal <dialog>. The Hermetic lens opens its Hermetic entries; the Kabbalah
// and Hasidism lenses both open the Kabbalah entries, from Sefer Yetzirah, since letters have no Hasidism pages. It closes
// on Esc (the browser's own), on its close button and on a click outside it. Without JS, or with a modifier key or another
// button, the link goes to the letter's own page as any link does.
import type { Lens } from '../lib/lenses';

/** What a click asks for: the lens the tree shows, the data-id of the link clicked, and whether it is a plain click. */
export type PathClick = { lens: Lens | undefined; id: string | null; plain: boolean };

/** The lens whose letter entries a tree lens opens: Hermetic its own, Kabbalah and Hasidism the Kabbalah ones. */
const ENTRY_LENS: Record<Lens, Lens> = { western: 'western', jewish: 'jewish', inner: 'jewish' };

/** A letter entry's key, as PathDialog.astro writes it in data-path-entry. */
export const entryKey = (lens: Lens, id: string) => `${lens}:${id}`;

/** The entry to open for a click, as its key, or null to leave the click to the link: only a plain click, in a lens, on a path that has an entry in it. */
export function entryFor(click: PathClick, entries: ReadonlySet<string>): string | null {
  if (!click.lens || !(click.lens in ENTRY_LENS) || !click.plain || !click.id) return null;
  const key = entryKey(ENTRY_LENS[click.lens], click.id);
  return entries.has(key) ? key : null;
}

export function mountPathDialog(doc: Document = document): void {
  const dialog = doc.querySelector<HTMLDialogElement>('[data-path-dialog]');
  const root = doc.querySelector<HTMLElement>('[data-tree]:not([data-tree-mount="manual"])');
  if (!dialog || !root || typeof dialog.showModal !== 'function') return;
  const body = dialog.querySelector<HTMLElement>('[data-path-dialog-body]')!;
  const templates = new Map([...doc.querySelectorAll<HTMLTemplateElement>('template[data-path-entry]')]
    .map((t) => [t.dataset.pathEntry!, t]));
  const keys = new Set(templates.keys());
  let opener: HTMLElement | SVGElement | null = null;

  // Delegated on the tree's root: the tree island replaces a link when the lens changes (tree.ts, retarget).
  root.addEventListener('click', (ev) => {
    const link = (ev.target as Element).closest<HTMLElement | SVGElement>('a[data-id]');
    if (!link || ev.defaultPrevented) return;
    const plain = ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;
    const key = entryFor({ lens: root.dataset.lens as Lens | undefined, id: link.getAttribute('data-id'), plain }, keys);
    if (!key) return;
    ev.preventDefault();
    body.replaceChildren(templates.get(key)!.content.cloneNode(true));
    opener = link;
    dialog.showModal();
  });
  dialog.querySelector('[data-path-dialog-close]')?.addEventListener('click', () => dialog.close());
  // A click on the backdrop lands on the <dialog> itself; one inside it lands on its content.
  dialog.addEventListener('click', (ev) => { if (ev.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    body.replaceChildren();
    opener?.focus();
    opener = null;
  });
}
