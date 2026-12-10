// Pays proposés à l'inscription : Mauritanie par défaut, puis voisins et diaspora.
// `digits` : longueur du numéro national (sans l'indicatif).
export interface Country {
  code: string;
  dial: string;
  name: { fr: string; ar: string };
  digits: [number, number];
}

export const COUNTRIES: Country[] = [
  { code: 'MR', dial: '+222', name: { fr: 'Mauritanie', ar: 'موريتانيا' }, digits: [8, 8] },
  { code: 'SN', dial: '+221', name: { fr: 'Sénégal', ar: 'السنغال' }, digits: [9, 9] },
  { code: 'ML', dial: '+223', name: { fr: 'Mali', ar: 'مالي' }, digits: [8, 8] },
  { code: 'MA', dial: '+212', name: { fr: 'Maroc', ar: 'المغرب' }, digits: [9, 9] },
  { code: 'DZ', dial: '+213', name: { fr: 'Algérie', ar: 'الجزائر' }, digits: [9, 9] },
  { code: 'TN', dial: '+216', name: { fr: 'Tunisie', ar: 'تونس' }, digits: [8, 8] },
  { code: 'GM', dial: '+220', name: { fr: 'Gambie', ar: 'غامبيا' }, digits: [7, 7] },
  { code: 'CI', dial: '+225', name: { fr: 'Côte d’Ivoire', ar: 'ساحل العاج' }, digits: [10, 10] },
  { code: 'EG', dial: '+20', name: { fr: 'Égypte', ar: 'مصر' }, digits: [10, 10] },
  { code: 'SA', dial: '+966', name: { fr: 'Arabie saoudite', ar: 'السعودية' }, digits: [9, 9] },
  { code: 'AE', dial: '+971', name: { fr: 'Émirats arabes unis', ar: 'الإمارات' }, digits: [9, 9] },
  { code: 'QA', dial: '+974', name: { fr: 'Qatar', ar: 'قطر' }, digits: [8, 8] },
  { code: 'TR', dial: '+90', name: { fr: 'Turquie', ar: 'تركيا' }, digits: [10, 10] },
  { code: 'FR', dial: '+33', name: { fr: 'France', ar: 'فرنسا' }, digits: [9, 9] },
  { code: 'ES', dial: '+34', name: { fr: 'Espagne', ar: 'إسبانيا' }, digits: [9, 9] },
  { code: 'BE', dial: '+32', name: { fr: 'Belgique', ar: 'بلجيكا' }, digits: [9, 9] },
  { code: 'DE', dial: '+49', name: { fr: 'Allemagne', ar: 'ألمانيا' }, digits: [10, 11] },
  { code: 'GB', dial: '+44', name: { fr: 'Royaume-Uni', ar: 'المملكة المتحدة' }, digits: [10, 10] },
  { code: 'US', dial: '+1', name: { fr: 'États-Unis', ar: 'الولايات المتحدة' }, digits: [10, 10] },
  { code: 'CA', dial: '+1', name: { fr: 'Canada', ar: 'كندا' }, digits: [10, 10] },
  { code: 'CN', dial: '+86', name: { fr: 'Chine', ar: 'الصين' }, digits: [11, 11] },
];
