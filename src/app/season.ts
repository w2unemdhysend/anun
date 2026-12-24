/** From the first of December until the Old New Year. */
export const winter = (d = new Date()): boolean => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14);
