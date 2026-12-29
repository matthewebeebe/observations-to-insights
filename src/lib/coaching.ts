export interface Coaching {
  // rethink: shown right away. tip and good: shown only if asked for
  level: 'rethink' | 'tip' | 'good';
  text: string;
}

// The coaching prompt asks for one line such as "TIP: ...". Customized prompts may answer
// without a label; that counts as coaching to show, unless it's just "GOOD".
export function parseCoaching(lines: string[]): Coaching {
  const answer = lines.join(' ').trim();
  const match = answer.match(/^\W*(rethink|tip|good)\b[\s*:.\-–—]*/i);
  if (!match) return { level: 'rethink', text: answer };
  const level = match[1].toLowerCase() as Coaching['level'];
  return { level, text: answer.slice(match[0].length) || 'This works well as an observation.' };
}
