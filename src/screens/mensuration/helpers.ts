import { Polyline, Circle } from 'react-native-svg';

export function median([a, b, c]: [number, number, number]): number {
  return [a, b, c].sort((x, y) => x - y)[1]!;
}
export const SvgPolyline = Polyline as any;
export const SvgCircle = Circle as any;
