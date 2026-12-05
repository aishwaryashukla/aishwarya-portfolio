import { toolShareImage } from "@/components/tools/ToolShareImage";
import { getTool } from "@/content/tools";

export const alt = "AI readiness scorecard: a free AI use-case assessment by Aishwarya Shukla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return toolShareImage(getTool("ai-readiness-scorecard"), ["AI readiness", "scorecard"], "score");
}
