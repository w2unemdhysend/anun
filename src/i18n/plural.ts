/** Ukrainian plural: 1 карта, 2 карти, 5 карт. */
export const plural = (n: number, one: string, few: string, many: string): string => {
  const d = Math.abs(n) % 10;
  const h = Math.abs(n) % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
};

/** English plural: 1 card, 5 cards. */
export const pluralEn = (n: number, one: string, many: string): string => (n === 1 ? one : many);
