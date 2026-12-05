export type Mode = 'production' | 'preview';

export function mode(): Mode {
  return process.env.TOL_MODE === 'preview' ? 'preview' : 'production';
}
