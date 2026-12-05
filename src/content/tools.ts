/**
 * Free tools for delivery, AI and finance work. Each one has its own page under
 * /tools/<slug>, a card in the home page's Tools section and an entry in the sitemap.
 */
export const categories = {
  delivery: { label: "Project management", short: "Delivery", keyword: "project management" },
  ai: { label: "AI", short: "AI", keyword: "AI strategy" },
  finance: { label: "Finance & risk", short: "Finance", keyword: "investment risk" },
} as const;

export type Category = keyof typeof categories;

export type Tool = {
  slug: string;
  category: Category;
  /** Short name used in cards, breadcrumbs and the page heading. */
  name: string;
  /** Page <title>, written for search results. */
  seoTitle: string;
  description: string;
  /** One-line pitch shown on the home page card. */
  summary: string;
  tags: string[];
  /** Name used for analytics events. */
  analyticsId: string;
};

export const tools: Tool[] = [
  {
    slug: "three-point-estimator",
    category: "delivery",
    name: "Three-point estimator",
    seoTitle: "Three-Point Estimator (PERT) – Free Tool",
    description:
      "Free three-point (PERT) estimating tool. Enter optimistic, most likely and pessimistic estimates for each task to get an expected duration, a confidence range and your odds of hitting a deadline.",
    summary:
      "Turn best, likely and worst cases into an expected duration, a confidence range, and the odds of hitting your deadline.",
    tags: ["PERT", "Estimation", "Confidence"],
    analyticsId: "three_point_estimator",
  },
  {
    slug: "risk-register",
    category: "delivery",
    name: "Risk register & heat map",
    seoTitle: "Risk Register & 5×5 Heat Map – Free Tool",
    description:
      "Free project risk register with a 5×5 probability and impact heat map. Score and rank risks, assign owners and responses, and export the register to CSV.",
    summary:
      "Score each risk by probability and impact, see where they cluster on a 5×5 heat map, and give every one an owner and a response.",
    tags: ["Risk", "5×5 matrix", "Ownership"],
    analyticsId: "risk_register",
  },
  {
    slug: "monte-carlo-forecast",
    category: "delivery",
    name: "Monte Carlo forecast",
    seoTitle: "Monte Carlo Delivery Forecast – Free Tool",
    description:
      "Free Monte Carlo forecasting tool for agile teams. Enter your weekly throughput to see when the remaining work is likely to be done, or how much you can finish by a date, with 50%, 70%, 85% and 95% confidence.",
    summary:
      "Replay your team's real weekly throughput 10,000 times to see when the remaining work will be done, or how much fits before a date.",
    tags: ["Monte Carlo", "Throughput", "Agile"],
    analyticsId: "monte_carlo_forecast",
  },
  {
    slug: "llm-cost-calculator",
    category: "ai",
    name: "LLM cost & ROI calculator",
    seoTitle: "LLM Cost & ROI Calculator – Free Tool",
    description:
      "Free LLM cost and ROI calculator. Estimate the monthly model bill for an AI use case from tokens, volume and model prices, then compare it with the people time it saves to see the payback period and first-year return.",
    summary:
      "Turn tokens, volume and model prices into a monthly bill, then weigh it against the people time saved to see when the use case pays back.",
    tags: ["LLM", "Tokens", "ROI"],
    analyticsId: "llm_cost_calculator",
  },
  {
    slug: "ai-readiness-scorecard",
    category: "ai",
    name: "AI readiness scorecard",
    seoTitle: "AI Use-Case Readiness Scorecard – Free Tool",
    description:
      "Free AI use-case readiness assessment. Answer 12 questions on value, data, task fit, evaluation, risk and ownership to get a readiness score, the blockers to fix first and a one-page brief.",
    summary:
      "Twelve questions on value, data, risk and ownership that tell you whether an AI idea is ready to build, what blocks it and what to do next.",
    tags: ["Assessment", "Governance", "Strategy"],
    analyticsId: "ai_readiness_scorecard",
  },
  {
    slug: "portfolio-risk-calculator",
    category: "finance",
    name: "Portfolio risk explainer",
    seoTitle: "Portfolio Risk & VaR Calculator – Free Tool",
    description:
      "Free portfolio risk calculator for learning. Enter holdings, volatilities and correlations to see portfolio volatility, value at risk (VaR), expected shortfall, each holding's share of the risk and the benefit of diversification.",
    summary:
      "See how much a portfolio could lose, which holdings drive the risk, and how much diversification helps until correlations rise in a crisis.",
    tags: ["VaR", "Correlation", "Diversification"],
    analyticsId: "portfolio_risk",
  },
];

export function toolPath(tool: Tool) {
  return `/tools/${tool.slug}`;
}

export function getTool(slug: string) {
  const tool = tools.find((item) => item.slug === slug);
  if (!tool) throw new Error(`Unknown tool: ${slug}`);
  return tool;
}
