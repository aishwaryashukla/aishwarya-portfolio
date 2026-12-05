/**
 * Cost and return of an LLM use case: the model bill per task and per month,
 * compared with the people time it saves.
 *
 * Every task goes through the model. A share of tasks (the automation rate) is
 * then finished with a short human review; the rest still need the full manual
 * effort, so the model cost on those is spent without a saving.
 */

export type ModelPrice = {
  id: string;
  name: string;
  /** US dollars per million tokens. */
  input: number;
  cached: number;
  output: number;
  note?: string;
};

/** Anthropic list prices for the API, per million tokens. */
export const PRICES_AS_OF = "November 2026";

export const modelPrices: ModelPrice[] = [
  { id: "haiku-5-5", name: "Claude Haiku 5.5", input: 0.1, cached: 0.01, output: 0.5, note: "prompts up to 100K tokens" },
  { id: "sonnet-5-5", name: "Claude Sonnet 5.5", input: 2, cached: 0.1, output: 10 },
  { id: "opus-5-5", name: "Claude Opus 5.5", input: 4, cached: 0.2, output: 20 },
  { id: "fable-5-2", name: "Claude Fable 5.2", input: 8, cached: 0.2, output: 40 },
];

export const HORIZON_MONTHS = 24;

/** The example: an assistant that sorts 20,000 customer emails a month and drafts the replies. */
export const exampleModelId = "sonnet-5-5";

export type Inputs = {
  /** Tasks a month at full adoption. */
  volume: number;
  inputTokens: number;
  outputTokens: number;
  /** Model calls per task: 1 for a single prompt, more for chains and agents. */
  calls: number;
  /** Share of input tokens read from the prompt cache, 0–1. */
  cachedShare: number;
  /** Extra usage for retries, evaluations and guardrail checks, 0–1. */
  overhead: number;
  price: Pick<ModelPrice, "input" | "cached" | "output">;
  /** Minutes a person spends on one task today. */
  minutes: number;
  /** Loaded cost of an hour of that person's time. */
  hourly: number;
  /** Share of tasks the AI handles, leaving only a review, 0–1. */
  automation: number;
  /** Minutes of human review on each task the AI handles. */
  review: number;
  /** Hosting, monitoring, vector search and support, per month. */
  platform: number;
  /** One-off cost to build and launch. */
  build: number;
  /** Months to reach full volume after launch; 0 means from day one. */
  ramp: number;
};

export type Breakdown = { input: number; cached: number; output: number; overhead: number };

export type Result = {
  /** Model cost of one task, with overhead. */
  perTask: number;
  breakdown: Breakdown;
  humanPerTask: number;
  /** People cost of a task with the AI in place: review or full manual work. */
  peoplePerTaskAfter: number;
  /** Saving on one task before platform and build costs. */
  savingPerTask: number;
  /** Monthly figures at full volume. */
  monthly: { model: number; peopleBefore: number; peopleAfter: number; platform: number; net: number };
  /** Tasks a month needed to cover the platform cost, or null if each task loses money. */
  breakEvenVolume: number | null;
  /** Cumulative net position at the end of each month; index 0 is launch (minus the build cost). */
  cumulative: number[];
  /** Month (fractional) when the cumulative position turns positive, or null within the horizon. */
  payback: number | null;
  firstYear: { net: number; cost: number; roi: number | null };
};

export const exampleInputs: Inputs = {
  volume: 20_000,
  inputTokens: 3_500,
  outputTokens: 400,
  calls: 2,
  cachedShare: 0.6,
  overhead: 0.15,
  price: modelPrices[1],
  minutes: 6,
  hourly: 40,
  automation: 0.6,
  review: 1.5,
  platform: 4_000,
  build: 120_000,
  ramp: 3,
};

const ramped = (month: number, ramp: number) => (ramp > 0 ? Math.min(1, month / ramp) : 1);

export function modelCostPerTask(inputs: Pick<Inputs, "inputTokens" | "outputTokens" | "calls" | "cachedShare" | "overhead" | "price">) {
  const { inputTokens, outputTokens, calls, cachedShare, overhead, price } = inputs;
  const perMillion = (tokens: number, rate: number) => (tokens * rate * calls) / 1_000_000;
  const input = perMillion(inputTokens * (1 - cachedShare), price.input);
  const cached = perMillion(inputTokens * cachedShare, price.cached);
  const output = perMillion(outputTokens, price.output);
  const base = input + cached + output;
  const breakdown: Breakdown = { input, cached, output, overhead: base * overhead };
  return { perTask: base * (1 + overhead), breakdown };
}

export function evaluate(inputs: Inputs): Result {
  const { perTask, breakdown } = modelCostPerTask(inputs);
  const humanPerTask = (inputs.minutes / 60) * inputs.hourly;
  const reviewPerTask = (inputs.review / 60) * inputs.hourly;
  const peoplePerTaskAfter = inputs.automation * reviewPerTask + (1 - inputs.automation) * humanPerTask;
  const savingPerTask = humanPerTask - peoplePerTaskAfter - perTask;

  const monthly = {
    model: inputs.volume * perTask,
    peopleBefore: inputs.volume * humanPerTask,
    peopleAfter: inputs.volume * peoplePerTaskAfter,
    platform: inputs.platform,
    net: inputs.volume * savingPerTask - inputs.platform,
  };

  const cumulative = [-inputs.build];
  let payback: number | null = null;
  let yearCost = inputs.build;
  for (let month = 1; month <= HORIZON_MONTHS; month++) {
    const share = ramped(month, inputs.ramp);
    const net = share * inputs.volume * savingPerTask - inputs.platform;
    const before = cumulative[month - 1];
    const after = before + net;
    cumulative.push(after);
    if (payback === null && after >= 0) {
      if (before < 0) payback = month - 1 + -before / (after - before);
      else if (month === 1) payback = 0;
    }
    if (month <= 12) yearCost += share * inputs.volume * perTask + inputs.platform;
  }

  const net12 = cumulative[12];
  return {
    perTask,
    breakdown,
    humanPerTask,
    peoplePerTaskAfter,
    savingPerTask,
    monthly,
    breakEvenVolume: savingPerTask > 0 ? inputs.platform / savingPerTask : null,
    cumulative,
    payback,
    firstYear: { net: net12, cost: yearCost, roi: yearCost > 0 ? net12 / yearCost : null },
  };
}

export type Driver = { key: string; label: string; impact: number };

/**
 * How much the monthly net benefit moves when each driver changes by `change`
 * (20% by default), largest first. Shows where better estimates matter most.
 */
export function sensitivity(inputs: Inputs, change = 0.2): Driver[] {
  const base = evaluate(inputs).monthly.net;
  const swing = (label: string, key: string, apply: (factor: number) => Inputs) => {
    const up = evaluate(apply(1 + change)).monthly.net - base;
    const down = evaluate(apply(1 - change)).monthly.net - base;
    return { key, label, impact: Math.max(Math.abs(up), Math.abs(down)) };
  };
  const scalePrice = (factor: number) => ({
    input: inputs.price.input * factor,
    cached: inputs.price.cached * factor,
    output: inputs.price.output * factor,
  });
  const drivers = [
    swing("Tasks a month", "volume", (f) => ({ ...inputs, volume: inputs.volume * f })),
    swing("Share of tasks automated", "automation", (f) => ({ ...inputs, automation: Math.min(1, inputs.automation * f) })),
    swing("Minutes per task today", "minutes", (f) => ({ ...inputs, minutes: inputs.minutes * f })),
    swing("Cost of an hour", "hourly", (f) => ({ ...inputs, hourly: inputs.hourly * f })),
    swing("Review minutes per task", "review", (f) => ({ ...inputs, review: inputs.review * f })),
    swing("Tokens per task", "tokens", (f) => ({
      ...inputs,
      inputTokens: inputs.inputTokens * f,
      outputTokens: inputs.outputTokens * f,
    })),
    swing("Model prices", "price", (f) => ({ ...inputs, price: scalePrice(f) })),
    swing("Platform cost", "platform", (f) => ({ ...inputs, platform: inputs.platform * f })),
  ];
  return drivers.sort((a, b) => b.impact - a.impact);
}

/** "$1,240", "$0.0123", "−$3,400": enough precision to be useful at any size. */
export function formatMoney(value: number, options: { signed?: boolean } = {}) {
  const abs = Math.abs(value);
  let digits = 0;
  if (abs < 0.01) digits = 4;
  else if (abs < 1) digits = 3;
  else if (abs < 100) digits = 2;
  const text = abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (value < 0 && Number(text.replace(/,/g, "")) !== 0) return `−$${text}`;
  return `${options.signed && value > 0 ? "+" : ""}$${text}`;
}

/** "$1.2M", "$48K", "$950": short form for chart axes and chips. */
export function formatMoneyShort(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${Number((abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1))}M`;
  if (abs >= 1_000) return `${sign}$${Number((abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1))}K`;
  return `${sign}$${Math.round(abs)}`;
}

/** Price per million tokens: "$2", "$0.10", "$0.01". */
export function formatPrice(value: number) {
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
}
