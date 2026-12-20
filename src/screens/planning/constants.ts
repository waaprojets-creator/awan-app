import { Calendar, Columns, Grid3X3, Target, Layers, TrendingUp } from 'lucide-react-native';

export const STABS = [
  { id: 0, label: 'SEMAINE', Icon: Columns },
  { id: 1, label: 'MOIS', Icon: Grid3X3 },
  { id: 2, label: 'ANNÉE', Icon: Calendar },
  { id: 4, label: 'PLANIFIER', Icon: Target },
  { id: 5, label: 'CHRONOLOGIE', Icon: Layers },
  { id: 6, label: 'ANALYSE', Icon: TrendingUp },
];

export function minToTime(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}
