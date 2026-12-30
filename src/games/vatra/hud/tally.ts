/** Harm a second, measured on whoever stands still for it. After a pause it begins anew. */
export class Tally {
  private sum = 0;
  private from = 0;
  private last = -Infinity;

  add(n: number, time: number): void {
    if (time - this.last > 3) [this.sum, this.from] = [0, time];
    this.sum += n;
    this.last = time;
  }
  /** null once nobody has struck for a while. */
  at(time: number): { dps: number; sum: number } | null {
    if (time - this.last > 4) return null;
    return { dps: Math.round(this.sum / Math.max(1, this.last - this.from)), sum: Math.round(this.sum) };
  }
  clear(): void {
    this.last = -Infinity;
  }
}
