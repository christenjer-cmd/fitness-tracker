// Recherche d'un produit par code-barres dans Open Food Facts, base ouverte et
// collaborative. Seul le code-barres part sur le réseau, rien d'autre.

import type { Food } from '../types/coach';

export interface ScannedProduct {
  code: string;
  name: string;
  brand?: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  unit: 'g' | 'ml';
  portion?: { label: string; grams: number };
  /** Calories absentes de la fiche : il faudra compléter depuis l'étiquette. */
  incomplete: boolean;
}

export function isBarcode(code: string): boolean {
  return /^\d{8,14}$/.test(code);
}

const FIELDS = [
  'code',
  'product_name',
  'product_name_fr',
  'generic_name_fr',
  'brands',
  'nutriments',
  'serving_quantity',
  'quantity',
].join(',');

function number(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Transforme la fiche brute d'Open Food Facts en valeurs pour 100 g. */
export function parseProduct(code: string, product: Record<string, unknown>): ScannedProduct {
  const n = (product.nutriments ?? {}) as Record<string, unknown>;
  const kj = number(n['energy-kj_100g']) ?? number(n['energy_100g']);
  const kcal = number(n['energy-kcal_100g']) ?? (kj !== undefined ? kj / 4.184 : undefined);
  const quantity = String(product.quantity ?? '');
  const liquid = /\d\s*(ml|cl|dl|l)\b/i.test(quantity);
  const serving = number(product.serving_quantity);
  const name =
    [product.product_name_fr, product.product_name, product.generic_name_fr]
      .map((v) => (typeof v === 'string' ? v.trim() : ''))
      .find((v) => v.length > 0) ?? `Produit ${code}`;
  const brand = typeof product.brands === 'string' ? product.brands.split(',')[0].trim() || undefined : undefined;

  return {
    code,
    name,
    brand,
    kcal: Math.round(kcal ?? 0),
    protein: round1(number(n.proteins_100g) ?? 0),
    carbs: round1(number(n.carbohydrates_100g) ?? 0),
    fat: round1(number(n.fat_100g) ?? 0),
    unit: liquid ? 'ml' : 'g',
    portion: serving && serving > 0 && serving < 2000 ? { label: '1 portion', grams: Math.round(serving) } : undefined,
    incomplete: kcal === undefined,
  };
}

/** Renvoie null quand le produit n'existe pas dans la base ; lève une erreur hors ligne. */
export async function fetchProduct(code: string, signal?: AbortSignal): Promise<ScannedProduct | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`;
  const response = await fetch(url, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Open Food Facts a répondu ${response.status}`);
  const data = (await response.json()) as { status?: number; product?: Record<string, unknown> };
  if (data.status !== 1 || !data.product) return null;
  return parseProduct(code, data.product);
}

/** Aliment personnalisé prêt à enregistrer, rattaché à son code-barres. */
export function productToFood(p: ScannedProduct): Omit<Food, 'id' | 'isCustom'> {
  // Rangement approximatif : il sert seulement aux filtres du catalogue.
  const proteinShare = p.kcal > 0 ? (p.protein * 4) / p.kcal : 0;
  const category: Food['category'] =
    p.unit === 'ml' ? 'boissons' : proteinShare >= 0.4 ? 'proteines' : 'plats';
  return {
    name: p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.name} (${p.brand})` : p.name,
    category,
    kcal: p.kcal,
    protein: p.protein,
    carbs: p.carbs,
    fat: p.fat,
    unit: p.unit,
    portion: p.portion,
    barcode: p.code,
    brand: p.brand,
  };
}
