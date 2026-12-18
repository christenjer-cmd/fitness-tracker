import type { Food, FoodCategory } from '../types/coach';

// Valeurs moyennes pour 100 g (ou 100 ml), arrondies, d'après les tables
// CIQUAL (Anses) et USDA. Une étiquette précise reste préférable : elle se
// saisit comme aliment personnalisé.

type Row = [
  id: string,
  name: string,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  portion?: [label: string, grams: number],
];

function rows(category: FoodCategory, list: Row[], unit: 'g' | 'ml' = 'g'): Food[] {
  return list.map(([id, name, kcal, protein, carbs, fat, portion]) => ({
    id,
    name,
    category,
    kcal,
    protein,
    carbs,
    fat,
    unit,
    portion: portion ? { label: portion[0], grams: portion[1] } : undefined,
  }));
}

export const FOODS: Food[] = [
  ...rows('proteines', [
    ['poulet-cuit', 'Blanc de poulet (cuit)', 165, 31, 0, 3.6, ['1 filet', 150]],
    ['dinde-cuite', 'Blanc de dinde (cuit)', 140, 29, 0, 2, ['1 escalope', 130]],
    ['boeuf-hache-5', 'Bœuf haché 5 % MG (cru)', 125, 21, 0, 5, ['1 steak', 125]],
    ['steak-boeuf', 'Steak de bœuf (cuit)', 180, 30, 0, 6.5, ['1 steak', 150]],
    ['porc-filet', 'Filet de porc (cuit)', 165, 29, 0, 5, ['1 portion', 150]],
    ['saumon-cuit', 'Saumon (cuit)', 210, 23, 0, 13, ['1 pavé', 125]],
    ['thon-naturel', 'Thon au naturel (égoutté)', 116, 26, 0, 1, ['1 boîte', 112]],
    ['cabillaud', 'Cabillaud (cuit)', 105, 23, 0, 1, ['1 filet', 150]],
    ['crevettes', 'Crevettes (cuites)', 99, 24, 0.2, 0.3, ['1 portion', 100]],
    ['oeuf', 'Œuf entier', 143, 12.6, 0.7, 9.5, ['1 œuf', 50]],
    ['blanc-oeuf', "Blanc d'œuf", 52, 11, 0.7, 0.2, ['1 blanc', 33]],
    ['jambon', 'Jambon blanc dégraissé', 110, 20, 1, 3, ['1 tranche', 40]],
    ['viande-sechee', 'Viande séchée des Grisons', 180, 38, 1, 3, ['1 portion', 30]],
    ['tofu', 'Tofu ferme', 145, 16, 2, 8, ['1 bloc', 200]],
    ['whey', 'Whey (protéine en poudre)', 380, 78, 6, 5, ['1 dose', 30]],
    ['barre-proteinee', 'Barre protéinée', 360, 33, 38, 12, ['1 barre', 60]],
  ]),
  ...rows('laitiers', [
    ['sere-maigre', 'Séré maigre', 67, 12, 4, 0.2, ['1 pot', 250]],
    ['skyr', 'Skyr nature', 63, 11, 4, 0.2, ['1 pot', 150]],
    ['yaourt-grec-0', 'Yaourt grec 0 %', 59, 10, 3.6, 0.4, ['1 pot', 170]],
    ['yaourt-grec', 'Yaourt grec entier', 97, 9, 4, 5, ['1 pot', 150]],
    ['yaourt-nature', 'Yaourt nature', 61, 3.5, 4.7, 3.3, ['1 pot', 180]],
    ['cottage', 'Cottage cheese', 98, 11, 3.4, 4.3, ['1 pot', 200]],
    ['fromage-blanc-0', 'Fromage blanc 0 %', 46, 7.5, 4, 0.2, ['1 portion', 200]],
    ['lait-demi', 'Lait demi-écrémé', 47, 3.4, 4.8, 1.6, ['1 verre', 250]],
    ['mozzarella', 'Mozzarella', 250, 18, 2, 19, ['1 boule', 125]],
    ['gruyere', 'Gruyère', 413, 30, 0, 32, ['1 portion', 30]],
    ['emmental', 'Emmental', 380, 28, 0, 30, ['1 portion', 30]],
  ]),
  ...rows('feculents', [
    ['riz-cuit', 'Riz blanc (cuit)', 130, 2.7, 28, 0.3, ['1 assiette', 180]],
    ['riz-complet-cuit', 'Riz complet (cuit)', 120, 2.7, 25, 1, ['1 assiette', 180]],
    ['pates-cuites', 'Pâtes (cuites)', 158, 5.8, 31, 0.9, ['1 assiette', 200]],
    ['pdt-cuites', 'Pommes de terre (cuites)', 80, 2, 17, 0.1, ['1 portion', 250]],
    ['patate-douce', 'Patate douce (cuite)', 90, 2, 21, 0.1, ['1 portion', 200]],
    ['quinoa-cuit', 'Quinoa (cuit)', 120, 4.4, 21, 1.9, ['1 portion', 180]],
    ['flocons-avoine', "Flocons d'avoine", 370, 13, 60, 7, ['1 bol', 50]],
    ['muesli', 'Muesli sans sucre ajouté', 360, 10, 62, 6, ['1 bol', 60]],
    ['pain-complet', 'Pain complet', 245, 9, 44, 2.5, ['1 tranche', 40]],
    ['pain-blanc', 'Pain blanc, baguette', 270, 9, 55, 1.5, ['1 morceau', 60]],
    ['galette-riz', 'Galette de riz', 387, 8, 81, 3, ['1 galette', 9]],
    ['tortilla', 'Wrap, tortilla de blé', 300, 8, 50, 7, ['1 wrap', 60]],
    ['lentilles-cuites', 'Lentilles (cuites)', 116, 9, 20, 0.4, ['1 portion', 200]],
    ['pois-chiches', 'Pois chiches (conserve, égouttés)', 140, 7.5, 21, 2.5, ['1 portion', 150]],
    ['haricots-rouges', 'Haricots rouges (cuits)', 127, 8.7, 22.8, 0.5, ['1 portion', 150]],
    ['edamame', 'Edamame', 121, 12, 9, 5, ['1 portion', 100]],
  ]),
  ...rows('legumes', [
    ['brocoli', 'Brocoli (cuit)', 35, 2.4, 7, 0.4, ['1 portion', 200]],
    ['haricots-verts', 'Haricots verts (cuits)', 30, 1.9, 5, 0.2, ['1 portion', 200]],
    ['epinards', 'Épinards (cuits)', 23, 2.9, 3.6, 0.4, ['1 portion', 200]],
    ['courgette', 'Courgette (cuite)', 17, 1.2, 3, 0.3, ['1 portion', 200]],
    ['carotte', 'Carottes', 41, 0.9, 10, 0.2, ['1 portion', 120]],
    ['poivron', 'Poivron', 31, 1, 6, 0.3, ['1 poivron', 150]],
    ['tomate', 'Tomate', 18, 0.9, 3.9, 0.2, ['1 tomate', 120]],
    ['concombre', 'Concombre', 15, 0.7, 3.6, 0.1, ['1/2 concombre', 150]],
    ['salade', 'Salade verte', 15, 1.4, 2.9, 0.2, ['1 bol', 80]],
    ['legumes-poeles', 'Légumes poêlés (surgelés, nature)', 50, 2.5, 8, 0.5, ['1 portion', 200]],
  ]),
  ...rows('fruits', [
    ['banane', 'Banane', 89, 1.1, 23, 0.3, ['1 banane', 120]],
    ['pomme', 'Pomme', 52, 0.3, 14, 0.2, ['1 pomme', 150]],
    ['orange', 'Orange', 47, 0.9, 12, 0.1, ['1 orange', 150]],
    ['fruits-rouges', 'Fruits rouges', 45, 1, 10, 0.3, ['1 barquette', 125]],
    ['raisin', 'Raisin', 69, 0.7, 18, 0.2, ['1 grappe', 125]],
    ['kiwi', 'Kiwi', 61, 1.1, 15, 0.5, ['1 kiwi', 75]],
  ]),
  ...rows('gras', [
    ['huile-olive', "Huile d'olive", 884, 0, 0, 100, ['1 c. à soupe', 13]],
    ['beurre', 'Beurre', 717, 0.9, 0.1, 81, ['1 noisette', 10]],
    ['beurre-cacahuete', 'Beurre de cacahuète', 588, 25, 20, 50, ['1 c. à soupe', 15]],
    ['amandes', 'Amandes', 600, 21, 8, 52, ['1 poignée', 30]],
    ['noix', 'Noix', 654, 15, 7, 65, ['1 poignée', 30]],
    ['avocat', 'Avocat', 160, 2, 2, 15, ['1/2 avocat', 75]],
    ['chocolat-noir', 'Chocolat noir 70 %', 580, 8, 36, 42, ['2 carrés', 20]],
    ['houmous', 'Houmous', 240, 7, 13, 17, ['1 portion', 50]],
  ]),
  ...rows('plats', [
    ['pizza', 'Pizza (moyenne)', 250, 11, 30, 10, ['1 pizza', 350]],
    ['burger', 'Burger (fast-food)', 250, 13, 25, 11, ['1 burger', 200]],
    ['kebab', 'Kebab', 230, 12, 22, 10, ['1 kebab', 350]],
    ['frites', 'Frites', 300, 3.4, 38, 15, ['1 portion', 150]],
    ['croissant', 'Croissant', 406, 8, 45, 21, ['1 croissant', 60]],
    ['sushi', 'Sushis, makis', 150, 6, 28, 1.5, ['8 pièces', 200]],
    ['sucre', 'Sucre', 400, 0, 100, 0, ['1 morceau', 5]],
    ['miel', 'Miel', 304, 0.3, 82, 0, ['1 c. à café', 7]],
    ['confiture', 'Confiture', 250, 0.4, 60, 0.1, ['1 c. à soupe', 20]],
  ]),
  ...rows(
    'boissons',
    [
      ['biere', 'Bière blonde', 43, 0.5, 3.6, 0, ['1 canette 33 cl', 330]],
      ['vin', 'Vin', 85, 0.1, 2.6, 0, ['1 verre', 150]],
      ['soda', 'Soda sucré', 42, 0, 10.6, 0, ['1 canette 33 cl', 330]],
      ['jus-orange', "Jus d'orange", 45, 0.7, 10, 0.2, ['1 verre', 200]],
      ['lait-avoine', "Boisson à l'avoine", 45, 1, 7, 1.5, ['1 verre', 250]],
    ],
    'ml'
  ),
];

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  proteines: 'Protéines',
  laitiers: 'Laitiers',
  feculents: 'Féculents',
  legumes: 'Légumes',
  fruits: 'Fruits',
  gras: 'Gras et oléagineux',
  plats: 'Plats et sucré',
  boissons: 'Boissons',
};

/**
 * Compléments rapides pour boucler les protéines du jour : les aliments du
 * catalogue qui donnent le plus de protéines pour le moins de calories.
 */
export const PROTEIN_BOOSTERS = [
  'sere-maigre',
  'skyr',
  'yaourt-grec-0',
  'whey',
  'thon-naturel',
  'poulet-cuit',
  'cottage',
  'blanc-oeuf',
  'crevettes',
];
