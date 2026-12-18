// Le savais-tu ? Un fait par jour, tiré du rapport de recherche. Chaque fait
// a sa source pour que la motivation repose sur des données, pas sur des slogans.

export interface Tip {
  text: string;
  source: string;
}

export const TIPS: Tip[] = [
  {
    text: "En régime, dormir 5 h 30 au lieu de 8 h 30 a fait perdre 55 % de gras en moins et 60 % de muscle en plus, pour le même poids perdu.",
    source: 'Nedeltcheva 2010',
  },
  {
    text: "L'alcool après la séance réduit la fabrication de muscle de 24 à 37 %, même quand on prend des protéines avec.",
    source: 'Parr 2014',
  },
  {
    text: "Avec 2,4 g/kg de protéines, un déficit et un entraînement intense, des jeunes hommes ont gagné 1,2 kg de muscle et perdu 4,8 kg de gras en 4 semaines.",
    source: 'Longland 2016',
  },
  {
    text: "Débutants et personnes en surpoids gagnent 1 à 4 kg de masse maigre en 4 à 12 semaines dans les meilleurs essais, tout en perdant du gras.",
    source: 'Synthèse du rapport',
  },
  {
    text: "Au-delà d'environ 500 kcal de déficit par jour, le gain de muscle s'efface en moyenne. La force, elle, continue de progresser.",
    source: 'Murphy et Koehler 2022',
  },
  {
    text: "Perdre 0,7 % de son poids par semaine a permis de gagner du muscle ; à 1,4 %, le gain a disparu.",
    source: 'Garthe 2011',
  },
  {
    text: "Pas besoin d'aller à l'échec à chaque série : s'arrêter 1 à 3 répétitions avant donne presque la même croissance.",
    source: 'Refalo 2023, Robinson 2024',
  },
  {
    text: "Le cardio à jeun ne fait pas perdre plus de gras que le cardio après un repas.",
    source: 'Schoenfeld 2014',
  },
  {
    text: "La musculation seule, sans régime, fait baisser le gras corporel d'environ 1,5 point et réduit la graisse viscérale.",
    source: 'Wewege 2022',
  },
  {
    text: "Allonger son sommeil a fait baisser l'apport d'environ 270 kcal par jour, sans aucune consigne alimentaire.",
    source: 'Tasali 2022',
  },
  {
    text: "Avec une alimentation ultra-transformée, on mange spontanément environ 500 kcal de plus par jour.",
    source: 'Hall 2019',
  },
  {
    text: "La créatine (3 à 5 g par jour) est, avec la protéine, le seul supplément dont l'effet sur la composition corporelle est solidement établi.",
    source: 'Synthèse du rapport',
  },
  {
    text: "Le cardio modéré ne freine pas la prise de muscle. Le vélo interfère encore moins que la course.",
    source: 'Schumann 2022, Wilson 2012',
  },
  {
    text: "Le timing des protéines compte peu : c'est le total de la journée qui fait la différence.",
    source: 'Schoenfeld 2013',
  },
  {
    text: "On ne perd pas le gras localement : les abdos ne font pas fondre le ventre plus que le reste.",
    source: 'Clemente et Afonso 2022',
  },
  {
    text: "Jusqu'à 3,4 g/kg de protéines par jour, aucun effet néfaste n'a été observé chez des personnes en bonne santé.",
    source: 'Antonio 2015, Devries 2018',
  },
  {
    text: "Se peser régulièrement aide à perdre du poids. La moyenne de la semaine compte, pas le chiffre du jour.",
    source: 'Madigan 2015',
  },
  {
    text: "Un bain froid juste après la séance freine un peu la prise de muscle. Garde-le pour les jours de repos.",
    source: 'Piñero 2024',
  },
  {
    text: "La recomposition se voit au tour de taille et à la force bien avant la balance.",
    source: 'Synthèse du rapport',
  },
];

/** Le même conseil toute la journée, un nouveau le lendemain. */
export function tipOfTheDay(isoDate: string): Tip {
  const days = Math.floor(new Date(`${isoDate}T12:00:00`).getTime() / 86400000);
  return TIPS[((days % TIPS.length) + TIPS.length) % TIPS.length];
}
