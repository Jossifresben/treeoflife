// The unfold scene's island (scenes/Unfold.astro), driven by the walk (walk.ts): show one step.
// Each step is a static layer; the cross-fade between them is a CSS transition (scenes.css), which global.css turns off
// under prefers-reduced-motion, so there the step switches at once. Without JS the server marks the last step current.

/** The step to show: the one asked for, or the last when none is given or it is past the end. */
export function stepOf(step: number | undefined, count: number): number {
  return Math.min(step ?? count - 1, count - 1);
}

export type UnfoldController = { setStep(step?: number): void };

export function mountUnfold(root: HTMLElement): UnfoldController {
  const layers = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  return {
    setStep(step) {
      const n = stepOf(step, layers.length);
      for (const el of layers) el.classList.toggle('is-current', Number(el.dataset.step) === n);
    },
  };
}
