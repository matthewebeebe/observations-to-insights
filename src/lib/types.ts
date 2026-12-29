// Core data types for Observations to Insights

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: Date;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  // Goals, people and assumptions, in the user's own words. Given to the AI as background
  context?: string;
  tags: string[];
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Observation {
  id: string;
  projectId: string;
  content: string;
  title?: string;
  order?: number;
  archived?: boolean;
  clusterId?: string;
  createdAt: Date;
}

export interface Cluster {
  id: string;
  projectId: string;
  name: string;
}

export interface Harm {
  id: string;
  projectId: string;
  observationIds: string[];
  content: string;
  createdAt: Date;
}

export interface Criterion {
  id: string;
  projectId?: string;
  harmId: string;
  content: string;
}

// Three ways to respond to a harm: tackle it, remove what causes it, or make it matter less.
// Opportunities don't use these.
export type StrategyApproach = 'confront' | 'avoid' | 'minimize';

export interface Strategy {
  id: string;
  projectId?: string;
  criterionId: string;
  content: string;
  // Older strategies may also have a saved `strategyType`. It was always "confront", so it's ignored.
  approach?: StrategyApproach;
}

// UI state types
export interface WorkflowStep {
  id: 'overview' | 'observations' | 'harms' | 'criteria' | 'strategies';
  label: string;
  description: string;
}

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Bird\'s eye view of your synthesis',
  },
  {
    id: 'observations',
    label: 'Observations',
    description: 'Capture what you saw or heard',
  },
  {
    id: 'harms',
    label: 'Harms',
    description: 'What value is being compromised?',
  },
  {
    id: 'criteria',
    label: 'Criteria',
    description: 'What must the solution do?',
  },
  {
    id: 'strategies',
    label: 'Strategies',
    description: 'How might we solve this?',
  },
];
