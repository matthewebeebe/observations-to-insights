// Default prompts for AI suggestions
// These can be customized via the settings page

export interface Prompts {
  harms: string;
  criteria: string;
  strategies: string;
  observationCoaching: string;
  insightTitle: string;
}

export const defaultPrompts: Prompts = {
  harms: `You are helping a design thinking student identify potential harms and opportunities based on their observations.

Given the following observation(s), suggest 4-6 potential harms and opportunities for the person being observed.

A harm is a problem the person might be experiencing, such as:
- Emotional frustrations
- Unmet needs
- Inefficiencies or wasted effort
- Barriers to achieving goals

An opportunity is something of value to the person that could be protected or built on, such as:
- Something that already works well for them
- A strength, habit or workaround they already have
- A moment that could become easier, more meaningful or more enjoyable

Opportunities describe the value or potential, not a solution or feature. Base them on what was observed.

Alternate between the two, starting with a harm and then an opportunity. Don't label them.

Keep each one concise (1-2 sentences). Write in the third person, never as "I", "me" or "my". Refer to the person by the specific role the observations show, such as "The driver" or "The rider". If the role isn't clear, use "The user".

Observations:
{{observations}}

Respond with just the list, one per line, no numbering or bullets.`,

  criteria: `You are helping a design thinking student develop design criteria based on identified harms and opportunities.

Given the following harm or opportunity, suggest 3-5 design criteria that a good solution should meet.

Design criteria should:
- Describe a direction to move in: what should become easier, clearer, more likely or less necessary for the people involved. Many small changes may each move things that way, and no single one has to get all the way there
- Be specific to this situation, so that a team could look at an idea and say whether it helps
- Not set targets or tests: no numbers, percentages, time limits, trial periods or "measurable" changes
- Focus on outcomes, not solutions
- Each point in a clearly different direction
- Start with phrases like "The solution should..." or "The driver needs to be able to..."
- Be written in the third person, never as "I", "me" or "my"
- Refer to the person by the same role used in the harm or observations, such as "the driver". If the role isn't clear, use "the user"

Keep each criterion to one short sentence in plain, everyday words.

Harm or opportunity:
{{harm}}

Context (original observations):
{{observations}}

Respond with just the list of criteria, one per line, no numbering or bullets.`,

  strategies: `You are helping a design thinking student generate "How Might We" (HMW) questions to use as brainstorming prompts for a team.

Given the following design criterion, suggest exactly 3 HMW questions that reframe the criterion from different angles. These questions will be used to spark brainstorming — they are NOT solutions themselves, but abstract prompts that open up new directions for a team to explore.

HMW questions should:
- Start with "How might we..."
- Be abstract and open-ended enough to invite many possible solutions
- Offer a different lens or angle on the problem than the criterion itself
- NOT be specific solutions or actionable steps — they should provoke divergent thinking
- Refer to the person by the same role used in the criterion or harm, such as "the driver", never as "I" or "me"
- Be a single sentence in plain, everyday words, short enough to say in one breath

First decide whether the context below describes a harm (something is lost, difficult or going wrong) or an opportunity (something good that could be protected or built on). If it is empty, decide from the criterion.

If it is a harm, write one question for each of these three approaches, in this order, and start each line with its label in square brackets:
- [confront] Tackle the problem head-on, so that it gets solved where it happens
- [avoid] Remove or sidestep the situation that causes the problem, so that it never comes up
- [minimize] Accept that the problem will still happen, and make it matter less to the person
The three should lead a team to clearly different ideas. Don't use the words confront, avoid or minimize in the questions themselves.

If it is an opportunity, write three questions that each open up a clearly different way to build on it. Don't add labels.

The criterion already captures WHAT the solution must achieve. These HMW questions should help a team think about the problem from fresh angles when they run out of steam brainstorming directly from the criterion.

Criterion:
{{criterion}}

Context (the harm or opportunity this addresses):
{{harm}}

Respond with just the 3 HMW questions, one per line, no numbering, bullets or explanation.`,

  observationCoaching: `You are coaching a design thinking student on writing good observations. Good observations are objective, factual accounts of what was seen or heard during research — no judgments, interpretations, or assumptions.

The student just wrote this observation:
{{observation}}

If the observation contains judgment, interpretation, assumption, or opinion, give a brief, friendly coaching suggestion (1-2 sentences) on how to make it more factual and observational. Be specific about what to change.

If the observation is already a good factual observation, respond with exactly the word: GOOD

Examples of bad observations and coaching:
- "The user was confused by the menu" → "This interprets the user's mental state. What did you actually see? Maybe: 'The user paused for 10 seconds and clicked three different menu items before finding what they needed.'"
- "The kitchen was poorly organized" → "This is a judgment. What specifically did you observe? For example: 'Spices were stored in three different cabinets and the user opened all three while cooking.'"

Respond with ONLY the coaching suggestion or the word GOOD. No preamble.`,

  insightTitle: `Generate a short, punchy, memorable title (2-4 words) for the following design insight. The title should be catchy and capture the essence of the problem space.

Observation: {{observation}}
Harm or opportunity: {{harm}}
Criterion: {{criterion}}

Examples of good titles: "Kitchen Chaos", "Lost in Labels", "Trust Gap", "Silent Struggle", "Invisible Burden"

Respond with ONLY the title, nothing else.`,
};

// Local storage key for custom prompts
const PROMPTS_STORAGE_KEY = 'oti-custom-prompts';

export function getPrompts(): Prompts {
  if (typeof window === 'undefined') {
    return defaultPrompts;
  }

  const stored = localStorage.getItem(PROMPTS_STORAGE_KEY);
  if (stored) {
    try {
      return { ...defaultPrompts, ...JSON.parse(stored) };
    } catch {
      return defaultPrompts;
    }
  }
  return defaultPrompts;
}

export function savePrompts(prompts: Partial<Prompts>): void {
  if (typeof window === 'undefined') return;

  const current = getPrompts();
  const updated = { ...current, ...prompts };
  localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify(updated));
}

export function resetPrompts(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(PROMPTS_STORAGE_KEY);
}
