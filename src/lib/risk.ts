/** Scales and scoring for the risk register (a standard 5×5 probability × impact matrix). */

export const probabilityScale = [
  { value: 1, label: "Rare", detail: "Under 10%" },
  { value: 2, label: "Unlikely", detail: "10–30%" },
  { value: 3, label: "Possible", detail: "30–50%" },
  { value: 4, label: "Likely", detail: "50–80%" },
  { value: 5, label: "Almost certain", detail: "Over 80%" },
] as const;

export const impactScale = [
  { value: 1, label: "Negligible", detail: "Absorbed without anyone noticing" },
  { value: 2, label: "Minor", detail: "Absorbed within existing contingency" },
  { value: 3, label: "Moderate", detail: "A milestone slips or costs rise noticeably" },
  { value: 4, label: "Major", detail: "The release date, budget or a key benefit is at risk" },
  { value: 5, label: "Severe", detail: "The project can't meet its objective" },
] as const;

export const ratings = [
  { key: "low", label: "Low", range: "1–4", min: 1, advice: "Accept and review occasionally." },
  { key: "medium", label: "Medium", range: "5–9", min: 5, advice: "Assign an owner and monitor." },
  { key: "high", label: "High", range: "10–16", min: 10, advice: "Act now: a plan with dates and an owner." },
  { key: "critical", label: "Critical", range: "20–25", min: 20, advice: "Escalate to the sponsor straight away." },
] as const;

export type RatingKey = (typeof ratings)[number]["key"];

export const responses = [
  { value: "Mitigate", detail: "Reduce the probability or the impact, e.g. a prototype, extra testing or a backup supplier." },
  { value: "Avoid", detail: "Change the plan so the risk can't happen, e.g. drop the risky feature or technology." },
  { value: "Transfer", detail: "Move the impact to someone better placed to carry it, e.g. a contract clause or insurance." },
  { value: "Accept", detail: "Consciously take the risk, usually with a contingency, because acting costs more than it saves." },
  { value: "Escalate", detail: "The risk is outside the project's authority, so hand it to the sponsor or programme." },
] as const;

export type Response = (typeof responses)[number]["value"];

export const scaleValues = [1, 2, 3, 4, 5] as const;

export function rating(score: number) {
  return [...ratings].reverse().find((item) => score >= item.min) ?? ratings[0];
}

export function probabilityLabel(value: number) {
  return probabilityScale[value - 1]?.label ?? "";
}

export function impactLabel(value: number) {
  return impactScale[value - 1]?.label ?? "";
}
