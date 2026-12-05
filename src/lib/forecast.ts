/**
 * Monte Carlo delivery forecasting from weekly throughput.
 *
 * Each simulated future replays the team's own past weeks, picked at random with
 * replacement, until the remaining work is done (or until a date). Running it
 * 10,000 times turns "how fast have we been going?" into odds for each outcome.
 * Results are seeded from the inputs, so the same inputs always give the same answer.
 */

/** The tool's worked example (also used for the home page preview). */
export const exampleForecast = { history: "4, 7, 3, 6, 5, 0, 8, 5, 6, 4", remaining: 40, growth: 10 };

export const TRIALS = 10_000;
/** Largest backlog the tool accepts, which keeps a run fast on a phone. */
export const MAX_ITEMS = 100_000;
/** Runs that haven't finished after ten years are counted as unfinished. */
export const MAX_WEEKS = 520;
export const MAX_HISTORY = 104;
export const levels = [50, 70, 85, 95] as const;
export type Level = (typeof levels)[number];

export type History =
  | { status: "empty" }
  | { status: "invalid"; message: string }
  | { status: "ok"; values: number[]; mean: number; min: number; max: number; integers: boolean };

/** Reads throughput typed or pasted as "4, 7, 3", "4 7 3" or a spreadsheet column. */
export function parseHistory(text: string): History {
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  if (tokens.length === 0) return { status: "empty" };
  if (tokens.length > MAX_HISTORY) return { status: "invalid", message: `Use up to ${MAX_HISTORY} weeks (two years).` };
  const values = tokens.map((token) => (/^\d*\.?\d+$/.test(token) ? Number(token) : NaN));
  if (tokens.some((token) => token.startsWith("-"))) return { status: "invalid", message: "Throughput can't be negative." };
  if (values.some((value) => !Number.isFinite(value))) {
    return { status: "invalid", message: "Use numbers only, separated by commas, spaces or new lines." };
  }
  if (values.every((value) => value === 0)) {
    return { status: "invalid", message: "Every week is zero, so there's nothing to forecast from yet." };
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    status: "ok",
    values,
    mean: total / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    integers: values.every(Number.isInteger),
  };
}

function seedFrom(key: string) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Small, fast seeded generator (mulberry32): uniform numbers in [0, 1). */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type WhenForecast = {
  /** cumulative[w] = share of runs finished within w weeks (index 0..MAX_WEEKS). */
  cumulative: Float64Array;
  percentiles: { level: Level; weeks: number | null }[];
  /** Share of runs still unfinished after MAX_WEEKS. */
  unfinished: number;
  /** First and last week worth charting (0.5%..99.5% of runs). */
  range: [number, number];
  /** What dividing the work by average throughput would promise, and how often it holds. */
  naive: { weeks: number; chance: number };
};

/**
 * "When will it be done?" `growth` is the most the backlog may grow (0.25 = 25%):
 * each run adds a random amount between none and that.
 */
export function forecastWhen(values: number[], items: number, growth: number): WhenForecast {
  const next = random(seedFrom(`when|${values.join(",")}|${items}|${growth}`));
  const counts = new Uint32Array(MAX_WEEKS + 1);
  const n = values.length;
  let unfinished = 0;

  for (let trial = 0; trial < TRIALS; trial++) {
    const total = items * (1 + next() * growth);
    let done = 0;
    let weeks = 0;
    while (done < total && weeks < MAX_WEEKS) {
      done += values[Math.floor(next() * n)];
      weeks++;
    }
    if (done < total) unfinished++;
    else counts[weeks]++;
  }

  const cumulative = new Float64Array(MAX_WEEKS + 1);
  let running = 0;
  for (let w = 0; w <= MAX_WEEKS; w++) {
    running += counts[w];
    cumulative[w] = running / TRIALS;
  }

  const weeksFor = (share: number) => {
    for (let w = 0; w <= MAX_WEEKS; w++) if (cumulative[w] >= share - 1e-9) return w;
    return null;
  };

  const first = weeksFor(0.005) ?? MAX_WEEKS;
  const last = weeksFor(0.995) ?? MAX_WEEKS;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const naiveWeeks = Math.max(1, Math.ceil(items / mean));

  return {
    cumulative,
    percentiles: levels.map((level) => ({ level, weeks: weeksFor(level / 100) })),
    unfinished: unfinished / TRIALS,
    range: [Math.max(0, first - 1), Math.max(last, first + 1)],
    naive: { weeks: naiveWeeks, chance: cumulative[Math.min(naiveWeeks, MAX_WEEKS)] },
  };
}

/** Share of runs finished within `weeks` weeks. */
export function chanceWithinWeeks(forecast: WhenForecast, weeks: number) {
  if (weeks < 0) return 0;
  return forecast.cumulative[Math.min(Math.floor(weeks), MAX_WEEKS)];
}

export type HowManyForecast = {
  weeks: number;
  /** Items finished in each run, ascending. */
  totals: Float64Array;
  /** "At least X items" with each level of confidence. */
  percentiles: { level: Level; items: number }[];
  range: [number, number];
  naive: { items: number; chance: number };
};

/** "How many items will we finish in `weeks` weeks?" */
export function forecastHowMany(values: number[], weeks: number): HowManyForecast {
  const next = random(seedFrom(`howmany|${values.join(",")}|${weeks}`));
  const totals = new Float64Array(TRIALS);
  const n = values.length;
  for (let trial = 0; trial < TRIALS; trial++) {
    let done = 0;
    for (let w = 0; w < weeks; w++) done += values[Math.floor(next() * n)];
    totals[trial] = done;
  }
  totals.sort();

  const quantile = (share: number) => totals[Math.min(TRIALS - 1, Math.max(0, Math.floor(share * TRIALS)))];
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const naiveItems = mean * weeks;
  const forecast: HowManyForecast = {
    weeks,
    totals,
    percentiles: levels.map((level) => ({ level, items: quantile(1 - level / 100) })),
    range: [quantile(0.005), quantile(0.995)],
    naive: { items: naiveItems, chance: 0 },
  };
  forecast.naive.chance = chanceAtLeast(forecast, naiveItems);
  return forecast;
}

/** Share of runs that finished at least `items` items. */
export function chanceAtLeast(forecast: HowManyForecast, items: number) {
  const { totals } = forecast;
  let lo = 0;
  let hi = totals.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (totals[mid] < items - 1e-9) lo = mid + 1;
    else hi = mid;
  }
  return (totals.length - lo) / totals.length;
}

/* Dates ------------------------------------------------------------------------------- */

const DAY = 86_400_000;

/** Today's date as "YYYY-MM-DD" in the visitor's time zone. */
export function todayKey(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(fromKey(value).getTime());
}

/** Noon on that day, so adding whole days never trips over daylight saving. */
function fromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addWeeks(key: string, weeks: number) {
  const date = fromKey(key);
  date.setDate(date.getDate() + weeks * 7);
  return todayKey(date);
}

/** Whole days and whole weeks from `from` to `to`. */
export function weeksBetween(from: string, to: string) {
  const days = Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / DAY);
  return { days, weeks: Math.floor(days / 7) };
}

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Fri 5 Feb", with the year when it isn't the current one. */
export function formatDate(key: string, today: string) {
  const date = fromKey(key);
  const label = `${weekdays[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]}`;
  return key.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.getFullYear()}`;
}
