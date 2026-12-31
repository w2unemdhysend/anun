/** What is left of a shader when its switches are set: enough of a preprocessor for the shaders of the game. Comments go as well. */
export function resolved(src: string, defines: Record<string, number>): string {
  const on = { ...defines };
  const truth = (s: string): boolean => {
    const js = s.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a: string, b: string) => String((a ?? b) in on)).replace(/\b[A-Za-z_]\w*\b/g, (w) => (w === 'true' || w === 'false' ? w : String(on[w] ?? 0)));
    return !!new Function(`return ${js}`)();
  };
  /** For each `#if` that is open: whether this branch counts, and whether one of its branches has counted already. */
  const open: { now: boolean; had: boolean }[] = [];
  const out: string[] = [];
  for (const line of src.replace(/\/\*[^]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').split('\n')) {
    const m = /^\s*#(ifdef|ifndef|if|elif|else|endif|define)\b\s*(.*?)\s*$/.exec(line);
    const live = open.every((q) => q.now);
    if (!m || (m[1] === 'define' && !live)) {
      if (live && !m) out.push(line);
      continue;
    }
    const [, word, rest] = m as unknown as [string, string, string];
    const top = open[open.length - 1];
    if (word === 'define') {
      out.push(line);
      const flag = /^([A-Z]\w*)(?:\s+(\d+))?$/.exec(rest);
      if (flag) on[flag[1]!] = Number(flag[2] ?? 1);
    } else if (word === 'endif') open.pop();
    else if (word === 'else' || word === 'elif') {
      top!.now = !top!.had && (word === 'else' || truth(rest));
      top!.had ||= top!.now;
    } else {
      const now = word === 'ifdef' ? rest in on : word === 'ifndef' ? !(rest in on) : truth(rest);
      open.push({ now, had: now });
    }
  }
  return out.join('\n');
}
