// The walk's map, stepping by era (spec 2026-12-06 chapter 5 §2): the places of the era the text has reached are lit,
// earlier ones stay as dimmed dots, later ones are not yet drawn. With no step, the scene's final state: every place lit.
export type PlaceState = 'past' | 'now' | 'later';
export type MapController = { setStep(step?: number): void; shown(): void };

export function placeState(era: number, step: number | undefined): PlaceState {
  if (step === undefined) return 'now';
  return era < step ? 'past' : era === step ? 'now' : 'later';
}

/** The map in the walk's pane: each place and each era of the strip gets data-state for the step; the era reached is
 * aria-current. No step clears them all, back to the final state the page has without JS. */
export function mountMap(root: HTMLElement): MapController {
  const marked = [...root.querySelectorAll<HTMLElement>('.map-places li[data-era], .map-eras li[data-era]')];
  // On a phone the strip is one scrolling line: bring the era reached to its middle, without moving the page. A hidden
  // map measures nothing, so this waits for shown() when the step was set behind an image.
  const center = () => {
    const strip = root.querySelector<HTMLElement>('.map-eras');
    const current = strip?.querySelector<HTMLElement>('[aria-current]');
    if (strip && current && strip.scrollWidth > strip.clientWidth) {
      const offset = current.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollLeft += offset - (strip.clientWidth - current.offsetWidth) / 2;
    }
  };
  return {
    setStep(step) {
      for (const el of marked) {
        const era = Number(el.dataset.era);
        if (step === undefined) delete el.dataset.state;
        else el.dataset.state = placeState(era, step);
        if (el.closest('.map-eras')) {
          if (step === era) el.setAttribute('aria-current', 'step');
          else el.removeAttribute('aria-current');
        }
      }
      center();
    },
    shown: center,
  };
}
