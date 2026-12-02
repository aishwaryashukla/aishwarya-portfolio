/**
 * Three-point (PERT) estimating.
 *
 * Each task: expected = (O + 4M + P) / 6, standard deviation = (P - O) / 6.
 * Tasks done one after another add up: expected values sum, and so do their
 * variances, which makes the project total close to normally distributed.
 */

export type TaskInput = { o: string; m: string; p: string };

export type TaskResult =
  | { status: "empty" }
  | { status: "invalid"; message: string }
  | { status: "ok"; o: number; m: number; p: number; expected: number; sd: number };

/** z-scores for the confidence levels shown in the results. */
export const confidenceLevels = [
  { level: 50, z: 0 },
  { level: 80, z: 0.8416 },
  { level: 90, z: 1.2816 },
  { level: 95, z: 1.6449 },
] as const;

export function parseNumber(value: string) {
  let trimmed = value.trim();
  if (trimmed === "") return null;
  // "1,500" is a thousands separator; "2,5" is a decimal comma.
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed)) trimmed = trimmed.replace(/,/g, "");
  else if (/^\d+,\d+$/.test(trimmed)) trimmed = trimmed.replace(",", ".");
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : NaN;
}

export function evaluateTask(task: TaskInput): TaskResult {
  const o = parseNumber(task.o);
  const m = parseNumber(task.m);
  const p = parseNumber(task.p);
  if (o === null && m === null && p === null) return { status: "empty" };
  if (o === null || m === null || p === null) return { status: "invalid", message: "Add all three estimates." };
  if ([o, m, p].some((value) => Number.isNaN(value))) return { status: "invalid", message: "Use numbers only." };
  if (o < 0 || m < 0 || p < 0) return { status: "invalid", message: "Estimates can't be negative." };
  if (!(o <= m && m <= p)) {
    return { status: "invalid", message: "Keep optimistic ≤ most likely ≤ pessimistic." };
  }
  return { status: "ok", o, m, p, expected: (o + 4 * m + p) / 6, sd: (p - o) / 6 };
}

export type ProjectResult = {
  count: number;
  expected: number;
  sd: number;
  /** Sum of optimistic, most likely and pessimistic estimates. */
  best: number;
  likely: number;
  worst: number;
  percentiles: { level: number; value: number }[];
};

export function evaluateProject(results: TaskResult[]): ProjectResult | null {
  const ok = results.filter((result) => result.status === "ok");
  if (ok.length === 0) return null;
  const expected = ok.reduce((sum, task) => sum + task.expected, 0);
  const sd = Math.sqrt(ok.reduce((sum, task) => sum + task.sd ** 2, 0));
  return {
    count: ok.length,
    expected,
    sd,
    best: ok.reduce((sum, task) => sum + task.o, 0),
    likely: ok.reduce((sum, task) => sum + task.m, 0),
    worst: ok.reduce((sum, task) => sum + task.p, 0),
    percentiles: confidenceLevels.map(({ level, z }) => ({ level, value: expected + z * sd })),
  };
}

/** Error function (Abramowitz & Stegun 7.1.26, accurate to about 1e-7). */
function erf(x: number) {
  const sign = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return sign * y;
}

/** Probability that the project finishes within `target`. */
export function chanceWithin(project: ProjectResult, target: number) {
  if (project.sd === 0) return target >= project.expected ? 1 : 0;
  return 0.5 * (1 + erf((target - project.expected) / (project.sd * Math.SQRT2)));
}

export function normalDensity(x: number, mean: number, sd: number) {
  return Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
}

/** Rounds for display: one decimal under 100, whole numbers above. */
export function formatAmount(value: number) {
  const digits = Math.abs(value) >= 100 ? 0 : 1;
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function formatPercent(chance: number) {
  const percent = chance * 100;
  if (percent > 99.5 && percent < 100) return ">99%";
  if (percent < 0.5 && percent > 0) return "<1%";
  return `${Math.round(percent)}%`;
}
