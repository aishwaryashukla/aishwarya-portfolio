import { toolShareImage } from "@/components/tools/ToolShareImage";
import { getTool } from "@/content/tools";

export const alt = "Risk register and 5×5 heat map: a free project risk tool by Aishwarya Shukla";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return toolShareImage(getTool("risk-register"), ["Risk register", "& heat map"], "heat");
}
