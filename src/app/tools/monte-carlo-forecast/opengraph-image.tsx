import { toolShareImage } from "@/components/tools/ToolShareImage";
import { getTool } from "@/content/tools";

export const alt = "Monte Carlo forecast: a free delivery forecasting tool by Aishwarya Shukla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return toolShareImage(getTool("monte-carlo-forecast"), ["Monte Carlo", "forecast"], "bars");
}
