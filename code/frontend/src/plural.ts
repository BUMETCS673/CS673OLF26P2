// "1 card", "3 cards"
export const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
