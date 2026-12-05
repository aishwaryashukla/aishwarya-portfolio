/** Marker labels for the tools' SVG charts. */

export type Label = { x: number; anchor: "start" | "end"; text: string; row: number };

/** Places a marker label beside its line, flipping sides if it would run off the chart. */
export function placeLabel(x: number, text: string, prefer: "start" | "end", width: number): Label {
  const estimate = text.length * 6.4 + 6;
  let anchor = prefer;
  if (anchor === "end" && x - estimate < 0) anchor = "start";
  if (anchor === "start" && x + estimate > width) anchor = "end";
  return { x: anchor === "start" ? x + 6 : x - 6, anchor, text, row: 0 };
}

/** Approximate horizontal extent of a label, for overlap checks. */
export function labelBox(label: Label) {
  const estimate = label.text.length * 6.4;
  return label.anchor === "start" ? [label.x, label.x + estimate] : [label.x - estimate, label.x];
}

/** Moves the second label to a second row when the two would overlap. */
export function separate(first: Label, second: Label) {
  const [a1, a2] = labelBox(first);
  const [b1, b2] = labelBox(second);
  if (a1 < b2 + 4 && b1 < a2 + 4) second.row = 1;
}
