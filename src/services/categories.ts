export interface ArticleCategory { id: string; nom: string }
export const DEFAULT_CATEGORIES = ['habits', 'sacs', 'chaussures', 'accessoires'] as const;
export const categoryKey = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase('fr');
export function initialCategories(articles: Array<{categorie?: unknown}>): ArticleCategory[] {
  // Keep exact historical text values; even differently cased existing labels remain intact.
  const names = new Set<string>(DEFAULT_CATEGORIES);
  for (const article of articles) {
    if (typeof article.categorie === 'string' && article.categorie.trim()) names.add(article.categorie);
  }
  return [...names].map(nom => ({id: 'initial:' + nom, nom}));
}
export function validateCategoryName(value: string): string {
  const name = value.trim().normalize('NFC');
  if (!name || name.length > 100) throw new Error('Le nom doit contenir entre 1 et 100 caractères.');
  return name;
}
