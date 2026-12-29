import type { StrategyApproach } from './types';

// The strategies prompt asks for lines like "[avoid] How might we ...?" when the insight is a harm.
// Lines without a known label, as for opportunities, come back with no approach.
export function parseStrategyLine(line: string): { content: string; approach?: StrategyApproach } {
  const match = line.match(/^\W*(confront|avoid|minimi[sz]e)\W+(?=how might we)/i);
  if (!match) return { content: line };
  const label = match[1].toLowerCase();
  const approach = label === 'confront' || label === 'avoid' ? label : 'minimize';
  return { content: line.slice(match[0].length), approach };
}
