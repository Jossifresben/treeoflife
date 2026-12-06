// The tarot card's window (TarotCard.astro): a plain click on the thumbnail opens the card in its modal <dialog>; the
// dialog closes on Esc (the browser's own), on its close button and on a click outside it. A click with a modifier key
// or another button is left to the link, which goes to the image file.

/** Whether a click is the reader's plain click, the one the window takes. */
export const plainClick = (ev: Pick<MouseEvent, 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>): boolean =>
  ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;

export function mountCards(doc: Document = document): void {
  for (const box of doc.querySelectorAll<HTMLElement>('[data-tarot-card]')) {
    const link = box.querySelector<HTMLAnchorElement>('[data-card-open]');
    const dialog = box.querySelector<HTMLDialogElement>('dialog');
    if (!link || !dialog || typeof dialog.showModal !== 'function') continue;
    link.addEventListener('click', (ev) => {
      if (!plainClick(ev)) return;
      ev.preventDefault();
      dialog.showModal();
    });
    dialog.querySelector('[data-card-close]')?.addEventListener('click', () => dialog.close());
    // A click on the backdrop lands on the <dialog> itself; one inside it lands on its content.
    dialog.addEventListener('click', (ev) => { if (ev.target === dialog) dialog.close(); });
  }
}
