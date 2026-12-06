// The Hermetic lens's window on a path (home page). PathDialog.astro renders each published Hermetic letter entry once,
// into a <template>; this island opens the one for the path the reader clicks, its row in the list or its line in the
// drawing, in a modal <dialog>. It closes on Esc (the browser's own), on its close button and on a click outside it.
// Without JS, or with a modifier key or another button, the link goes to the letter's own page as any link does.
import type { Lens } from '../lib/lenses';

/** What a click asks for: the lens the tree shows, the data-id of the link clicked, and whether it is a plain click. */
export type PathClick = { lens: Lens | undefined; id: string | null; plain: boolean };

/** The entry to open for a click, or null to leave the click to the link: only a plain click, in the Hermetic lens, on a path that has an entry. */
export function entryFor(click: PathClick, entries: ReadonlySet<string>): string | null {
  if (click.lens !== 'western' || !click.plain || !click.id) return null;
  return entries.has(click.id) ? click.id : null;
}

export function mountPathDialog(doc: Document = document): void {
  const dialog = doc.querySelector<HTMLDialogElement>('[data-path-dialog]');
  const root = doc.querySelector<HTMLElement>('[data-tree]:not([data-tree-mount="manual"])');
  if (!dialog || !root || typeof dialog.showModal !== 'function') return;
  const body = dialog.querySelector<HTMLElement>('[data-path-dialog-body]')!;
  const templates = new Map([...doc.querySelectorAll<HTMLTemplateElement>('template[data-path-entry]')]
    .map((t) => [t.dataset.pathEntry!, t]));
  const ids = new Set(templates.keys());
  let opener: HTMLElement | SVGElement | null = null;

  // Delegated on the tree's root: the tree island replaces a link when the lens changes (tree.ts, retarget).
  root.addEventListener('click', (ev) => {
    const link = (ev.target as Element).closest<HTMLElement | SVGElement>('a[data-id]');
    if (!link || ev.defaultPrevented) return;
    const plain = ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;
    const id = entryFor({ lens: root.dataset.lens as Lens | undefined, id: link.getAttribute('data-id'), plain }, ids);
    if (!id) return;
    ev.preventDefault();
    body.replaceChildren(templates.get(id)!.content.cloneNode(true));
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
