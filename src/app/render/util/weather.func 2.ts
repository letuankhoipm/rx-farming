/** Falling shapes: a light rain streak, a long storm streak, a snow flake. */
export type PrecipitationKind = 'rain' | 'storm' | 'snow';

export function precipitationKey(kind: PrecipitationKind): string {
  return `fx_${kind}`;
}
