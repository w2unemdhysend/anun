let count = 0;

/** A name for one mask on the page. No two drawings share theirs: the same picture can be shown twice, at two moments. */
export const maskId = (): string => `way${++count}`;
