import { toolShareImage } from "@/components/tools/ToolShareImage";
import { getTool } from "@/content/tools";

export const alt = "Portfolio risk explainer: a free VaR and diversification tool by Aishwarya Shukla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return toolShareImage(getTool("portfolio-risk-calculator"), ["Portfolio risk", "explainer"], "risk");
}
