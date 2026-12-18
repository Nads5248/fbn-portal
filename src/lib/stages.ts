export const STAGES = [
  ['requested', 'Requested'],
  ['in_production', 'In production'],
  ['awaiting_approval', 'Awaiting approval'],
  ['scheduled', 'Scheduled'],
  ['live', 'Live'],
  ['changes_requested', 'Changes requested'],
  ['failed', "Didn't go out"],
] as const;
export type Stage = (typeof STAGES)[number][0] | 'publishing';
export const stageLabel = (s: string) => (s === 'publishing' ? 'Publishing' : STAGES.find(([k]) => k === s)?.[1] ?? s);
/** "Publishing" is a few seconds long; it lives under Scheduled. */
export const tabOf = (s: string) => (s === 'publishing' ? 'scheduled' : s);
export const NEXT_STAGE: Partial<Record<Stage, Stage>> = {
  requested: 'in_production',
  in_production: 'awaiting_approval',
  changes_requested: 'awaiting_approval',
};
export const needsDecision = (s: string) => s === 'awaiting_approval' || s === 'changes_requested' || s === 'failed';
