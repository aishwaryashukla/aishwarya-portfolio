/**
 * Free project management tools. Each one has its own page under /tools/<slug>,
 * a card in the home page's Tools section and an entry in the sitemap.
 */
export type Tool = {
  slug: string;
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
    name: "Monte Carlo forecast",
    seoTitle: "Monte Carlo Delivery Forecast – Free Tool",
    description:
      "Free Monte Carlo forecasting tool for agile teams. Enter your weekly throughput to see when the remaining work is likely to be done, or how much you can finish by a date, with 50%, 70%, 85% and 95% confidence.",
    summary:
      "Replay your team's real weekly throughput 10,000 times to see when the remaining work will be done, or how much fits before a date.",
    tags: ["Monte Carlo", "Throughput", "Agile"],
    analyticsId: "monte_carlo_forecast",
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
