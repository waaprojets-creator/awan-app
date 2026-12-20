import { Rect, G, Line, Path, Circle, Text as SvgText } from 'react-native-svg';

// ─── SVG aliased wrappers (avoid implicit any on SVG elements) ────────────────
export const SvgRect = Rect as any;
export const SvgG = G as any;
export const SvgLine = Line as any;
export const SvgPath = Path as any;
export const SvgCircle = Circle as any;
export const SvgTextEl = SvgText as any;
