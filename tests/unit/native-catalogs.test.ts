import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadFoodDatabase } from '@/utils/nutritionData';
import { loadExerciseCatalog, getExercises } from '@/utils/sportData';

describe('Catalogues embarqués (Android)', () => {
  it('aliments chargés sans réseau', async () => {
    const foods = await loadFoodDatabase();
    expect(foods.length).toBeGreaterThan(500);
    expect(foods[0]).toHaveProperty('kcal');
  });

  it('exercices chargés sans réseau', async () => {
    await loadExerciseCatalog();
    expect(getExercises().length).toBeGreaterThan(0);
  });

  it('aucun fetch relatif dans src (sans origine sous React Native, et public/ non embarqué)', () => {
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(p) && readFileSync(p, 'utf-8').split('\n').some((l) => !/^\s*(\/\/|\*)/.test(l) && /\bfetch\(\s*['"`]\//.test(l))) hits.push(p);
      }
    };
    walk('src');
    expect(hits).toEqual([]);
  });
});
