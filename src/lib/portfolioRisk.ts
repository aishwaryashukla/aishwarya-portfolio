/**
 * Portfolio risk under the textbook (variance–covariance) model: returns are
 * normally distributed with zero mean, volatilities and correlations are fixed,
 * and risk scales with the square root of time. Good for intuition; it
 * understates extreme losses, which is why the tool says so.
 */

export const TRADING_DAYS = 252;
export const MAX_HOLDINGS = 8;

export const confidenceLevels = [
  { value: "95", label: "95%", level: 0.95, z: 1.6448536269514722 },
  { value: "99", label: "99%", level: 0.99, z: 2.3263478740408408 },
] as const;
export type Confidence = (typeof confidenceLevels)[number]["value"];

export const horizons = [
  { value: "1d", label: "1 day", days: 1, period: "days", count: "day" },
  { value: "10d", label: "10 days", days: 10, period: "ten-day periods", count: "ten-day period" },
  { value: "1m", label: "1 month", days: 21, period: "months", count: "month" },
  { value: "1y", label: "1 year", days: 252, period: "years", count: "year" },
] as const;
export type Horizon = (typeof horizons)[number]["value"];

export type Holding = { name: string; amount: number; /** Annual volatility, as a decimal. */ vol: number };

/** The example: an illustrative multi-asset portfolio of 1,000,000. Assumptions, not forecasts. */
export const exampleHoldings: Holding[] = [
  { name: "Global equities", amount: 550_000, vol: 0.16 },
  { name: "Government bonds", amount: 300_000, vol: 0.06 },
  { name: "Gold", amount: 100_000, vol: 0.15 },
  { name: "Cash", amount: 50_000, vol: 0.005 },
];

export const exampleCorrelations = [
  [1, 0.2, 0.1, 0],
  [0.2, 1, 0.3, 0],
  [0.1, 0.3, 1, 0],
  [0, 0, 0, 1],
];

export type Analysis = {
  total: number;
  weights: number[];
  /** Annual portfolio volatility, as a decimal. */
  vol: number;
  /** Weighted average of the holdings' volatilities: the risk if nothing diversified. */
  undiversifiedVol: number;
  /** Share of risk removed by diversification, 0–1. */
  diversification: number;
  /** Each holding's share of the portfolio's risk; they add up to 1 and can be negative for hedges. */
  riskShares: number[];
  /** Standard deviation of gains and losses over the horizon, in money. */
  spread: number;
  valueAtRisk: number;
  expectedShortfall: number;
};

export function normalDensity(x: number) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Standard normal cumulative distribution (Abramowitz & Stegun 26.2.17, error below 1e-7). */
export function normalCdf(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = normalDensity(x) * poly;
  return x >= 0 ? 1 - tail : tail;
}

/** True when the correlations can all hold at once (the matrix is positive semi-definite). */
export function isConsistent(corr: number[][]) {
  const n = corr.length;
  const lower: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = corr[i][j];
      for (let k = 0; k < j; k++) sum -= lower[i][k] * lower[j][k];
      if (i === j) {
        if (sum < -1e-9) return false;
        lower[i][i] = Math.sqrt(Math.max(sum, 0));
      } else {
        lower[i][j] = lower[j][j] > 1e-12 ? sum / lower[j][j] : 0;
        // A zero pivot only works if this entry is zero too.
        if (lower[j][j] <= 1e-12 && Math.abs(sum) > 1e-9) return false;
      }
    }
  }
  return true;
}

/** Correlations as they tend to behave in a sell-off: each one moves halfway towards 1. */
export function crisisCorrelations(corr: number[][]) {
  return corr.map((row, i) => row.map((value, j) => (i === j ? 1 : value + 0.5 * (1 - value))));
}

export function analyse(holdings: Holding[], corr: number[][], confidence: Confidence, horizon: Horizon): Analysis {
  const total = holdings.reduce((sum, holding) => sum + holding.amount, 0);
  const weights = holdings.map((holding) => (total > 0 ? holding.amount / total : 0));
  const n = holdings.length;

  // Σw: each holding's covariance with the whole portfolio.
  const covWithPortfolio = holdings.map((a, i) => {
    let sum = 0;
    for (let j = 0; j < n; j++) sum += corr[i][j] * a.vol * holdings[j].vol * weights[j];
    return sum;
  });
  const variance = Math.max(0, weights.reduce((sum, weight, i) => sum + weight * covWithPortfolio[i], 0));
  const vol = Math.sqrt(variance);
  const undiversifiedVol = weights.reduce((sum, weight, i) => sum + weight * holdings[i].vol, 0);
  const riskShares = weights.map((weight, i) => (variance > 0 ? (weight * covWithPortfolio[i]) / variance : 0));

  const days = horizons.find((item) => item.value === horizon)?.days ?? 21;
  const level = confidenceLevels.find((item) => item.value === confidence) ?? confidenceLevels[0];
  const spread = vol * Math.sqrt(days / TRADING_DAYS) * total;

  return {
    total,
    weights,
    vol,
    undiversifiedVol,
    diversification: undiversifiedVol > 0 ? 1 - vol / undiversifiedVol : 0,
    riskShares,
    spread,
    valueAtRisk: level.z * spread,
    expectedShortfall: (spread * normalDensity(level.z)) / (1 - level.level),
  };
}

/** "45,900", "1.2M": amounts in the visitor's own currency. */
export function formatAmountShort(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000_000) return `${sign}${Number((abs / 1_000_000_000).toFixed(1))}B`;
  if (abs >= 1_000_000) return `${sign}${Number((abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1))}M`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 1_000)}K`;
  return `${sign}${Math.round(abs).toLocaleString("en-US")}`;
}

/** Rounds to three significant figures so results don't claim false precision. */
export function formatAmount3(value: number) {
  if (value === 0) return "0";
  const digits = Math.max(0, 2 - Math.floor(Math.log10(Math.abs(value))));
  const rounded = Number(value.toPrecision(3));
  return rounded.toLocaleString("en-US", { maximumFractionDigits: Math.min(digits, 2) });
}

export const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits).replace(/\.0$/, "")}%`;
