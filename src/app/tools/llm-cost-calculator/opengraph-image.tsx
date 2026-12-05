import { toolShareImage } from "@/components/tools/ToolShareImage";
import { getTool } from "@/content/tools";

export const alt = "LLM cost & ROI calculator: a free AI business case tool by Aishwarya Shukla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return toolShareImage(getTool("llm-cost-calculator"), ["LLM cost &", "ROI calculator"], "payback");
}
