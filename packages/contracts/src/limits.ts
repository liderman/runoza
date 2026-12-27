// Defaults shared by the API, worker and desktop. Byte quotas use whole MiB.
export const limitRanges = {
  subagentSteps: [300, 0, 1000000],
  codeMinutes: [360, 1, 1440],
  depth: [4, 0, 16],
  children: [32, 0, 10000],
  fileMiB: [5120, 1, 2147483647],
  fileCount: [10000, 1, 2147483647],
  webResults: [10, 1, 100],
  webPageChars: [12000, 1, 200000],
  webPerMinute: [60, 0, 1000000],
  imageAttempts: [6, 1, 100],
  visionTokens: [0, 0, 2147483647],
} as const;
export type AgentLimits = Record<keyof typeof limitRanges, number>;
export const limitKeys = Object.keys(limitRanges) as (keyof AgentLimits)[];
export const defaultLimits = Object.fromEntries(
  limitKeys.map((key) => [key, limitRanges[key][0]]),
) as AgentLimits;
export const defaultMainSteps = 2000;
export const maxStepSetting = 1000000;
