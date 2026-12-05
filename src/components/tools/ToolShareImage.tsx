import { ImageResponse } from "next/og";

import { site } from "@/content/site";
import { categories, type Tool } from "@/content/tools";
import { assess, exampleUseCase } from "@/lib/aiReadiness";
import { chanceWithinWeeks, exampleForecast, forecastWhen, parseHistory } from "@/lib/forecast";
import { evaluate, exampleInputs } from "@/lib/llmCost";
import { analyse, exampleCorrelations, exampleHoldings } from "@/lib/portfolioRisk";

/**
 * Share card (Open Graph image) for a tool page, drawn at build time with the
 * site's light palette. Uses Next's bundled Geist font, so nothing is downloaded.
 */

const colors = {
  paper: "#f6f4ef",
  surface: "#ffffff",
  ink: "#101216",
  muted: "#5d616a",
  line: "#e3dfd6",
  accent: "#2b4af2",
};

const ratingColors = { low: "#0ca30c", medium: "#fab219", high: "#ec835a", critical: "#d03b3b" };

function ratingFor(score: number) {
  if (score >= 20) return ratingColors.critical;
  if (score >= 10) return ratingColors.high;
  if (score >= 5) return ratingColors.medium;
  return ratingColors.low;
}

function Curve() {
  const xs = Array.from({ length: 81 }, (_, i) => 20 + (i / 80) * 340);
  const y = (x: number) => 250 - Math.exp(-0.5 * ((x - 190) / 52) ** 2) * 190;
  const line = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${y(x).toFixed(1)}`).join("");
  const deadline = 218;
  const within = `M20,250${xs
    .filter((x) => x <= deadline)
    .map((x) => `L${x.toFixed(1)},${y(x).toFixed(1)}`)
    .join("")}L${deadline},${y(deadline).toFixed(1)}L${deadline},250Z`;
  return (
    <svg width="380" height="270" viewBox="0 0 380 270">
      <path d={`${line}L360,250L20,250Z`} fill={colors.accent} fillOpacity="0.07" />
      <path d={within} fill={colors.accent} fillOpacity="0.2" />
      <line x1="20" x2="360" y1="250" y2="250" stroke="#cfc9bc" strokeWidth="2" />
      <line x1="190" x2="190" y1="40" y2="250" stroke={colors.muted} strokeOpacity="0.6" strokeWidth="2" />
      <line x1={deadline} x2={deadline} y1="40" y2="250" stroke={colors.ink} strokeWidth="3" />
      <path d={line} fill="none" stroke={colors.accent} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** The forecast's example: chance of being done, week by week, with the 85% week marked. */
function Bars() {
  const forecast = forecastWhen(parseExample(), exampleForecast.remaining, exampleForecast.growth / 100);
  const [first, last] = forecast.range;
  const weeks = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const p85 = forecast.percentiles.find((item) => item.level === 85)?.weeks ?? last;
  const left = 24;
  const base = 238;
  const plot = 200;
  const slot = 336 / weeks.length;
  const y = (chance: number) => base - chance * plot;
  return (
    <svg width="380" height="270" viewBox="0 0 380 270">
      <line x1={left} x2={left + 336} y1={y(0.85)} y2={y(0.85)} stroke="#cfc9bc" strokeWidth="2" strokeDasharray="6 6" />
      {weeks.map((week, i) => {
        const chance = chanceWithinWeeks(forecast, week);
        const x = left + i * slot + 4;
        const top = y(chance);
        return (
          <rect
            key={week}
            x={x}
            y={top}
            width={slot - 8}
            height={Math.max(2, base - top)}
            rx="6"
            fill={colors.accent}
            fillOpacity={week <= p85 ? 1 : 0.28}
          />
        );
      })}
      <line x1={left} x2={left + 336} y1={base} y2={base} stroke="#cfc9bc" strokeWidth="2" />
    </svg>
  );
}

function parseExample() {
  const history = parseHistory(exampleForecast.history);
  return history.status === "ok" ? history.values : [1];
}

/** The LLM calculator's example: cumulative net position, paying back after the build. */
function Payback() {
  const { cumulative, payback } = evaluate(exampleInputs);
  const months = cumulative.length - 1;
  const low = Math.min(0, ...cumulative);
  const high = Math.max(0, ...cumulative);
  const left = 24;
  const right = 356;
  const top = 30;
  const bottom = 240;
  const x = (month: number) => left + (month / months) * (right - left);
  const y = (value: number) => top + ((high - value) / (high - low)) * (bottom - top);
  const line = cumulative.map((value, month) => `${month ? "L" : "M"}${x(month).toFixed(1)},${y(value).toFixed(1)}`).join("");
  return (
    <svg width="380" height="270" viewBox="0 0 380 270">
      <path d={`${line}L${x(months)},${y(0)}L${x(0)},${y(0)}Z`} fill={colors.accent} fillOpacity="0.1" />
      <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="#cfc9bc" strokeWidth="2" />
      {payback !== null && (
        <line x1={x(payback)} x2={x(payback)} y1={top - 10} y2={bottom} stroke={colors.ink} strokeWidth="3" strokeDasharray="7 6" />
      )}
      <path d={line} fill="none" stroke={colors.accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BarRows({ rows }: { rows: { label: string; bars: { value: number; strong: boolean }[] }[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, width: 340 }}>
      {rows.map((row) => (
        <div key={row.label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 19, color: colors.muted }}>{row.label}</span>
          {row.bars.map((bar, index) => (
            <div key={index} style={{ display: "flex", width: "100%", height: 10, borderRadius: 999, background: colors.paper }}>
              <div
                style={{
                  display: "flex",
                  width: `${Math.max(1, bar.value * 100)}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: colors.accent,
                  opacity: bar.strong ? 1 : 0.3,
                }}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The scorecard's example: score by area, with weaker areas faded. */
function Score() {
  const { areaScores } = assess(exampleUseCase.answers);
  return (
    <BarRows
      rows={areaScores.map((area) => ({ label: area.name, bars: [{ value: (area.score ?? 0) / 100, strong: (area.score ?? 0) >= 75 }] }))}
    />
  );
}

/** The portfolio example: each holding's share of the money (faded) and of the risk. */
function Risk() {
  const result = analyse(exampleHoldings, exampleCorrelations, "95", "1m");
  return (
    <BarRows
      rows={exampleHoldings.slice(0, 3).map((holding, i) => ({
        label: holding.name,
        bars: [
          { value: result.weights[i], strong: false },
          { value: Math.max(0, result.riskShares[i]), strong: true },
        ],
      }))}
    />
  );
}

function Heat() {
  const marked: Record<string, string> = { "4-5": "R5", "4-4": "R2", "3-5": "R4", "4-3": "R3", "2-4": "R1" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {[5, 4, 3, 2, 1].map((probability) => (
        <div key={probability} style={{ display: "flex", gap: 8 }}>
          {[1, 2, 3, 4, 5].map((impact) => {
            const color = ratingFor(probability * impact);
            const badge = marked[`${probability}-${impact}`];
            return (
              <div
                key={impact}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 66,
                  height: 46,
                  borderRadius: 10,
                  background: `${color}38`,
                }}
              >
                {badge && (
                  <div
                    style={{
                      display: "flex",
                      padding: "3px 9px",
                      borderRadius: 999,
                      background: colors.ink,
                      color: colors.paper,
                      fontSize: 16,
                    }}
                  >
                    {badge}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

const visuals = {
  curve: Curve,
  heat: Heat,
  bars: Bars,
  payback: Payback,
  score: Score,
  risk: Risk,
};

export function toolShareImage(tool: Tool, title: [string, string], visual: keyof typeof visuals) {
  const Visual = visuals[visual];
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "64px 72px",
          background: `radial-gradient(60% 70% at 100% 0%, #e6e9fd, ${colors.paper} 70%)`,
          color: colors.ink,
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", flex: 1, justifyContent: "space-between", alignItems: "center", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 600 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 22, letterSpacing: 3, color: colors.muted }}>
              <div style={{ display: "flex", width: 14, height: 14, borderRadius: 999, background: colors.accent }} />
              FREE {categories[tool.category].label.toUpperCase()} TOOL
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                marginTop: 28,
                fontSize: 84,
                lineHeight: 1,
                letterSpacing: -3,
              }}
            >
              <span>{title[0]}</span>
              <span style={{ color: colors.accent }}>{title[1]}</span>
            </div>
            <div style={{ display: "flex", marginTop: 28, fontSize: 28, lineHeight: 1.4, color: colors.muted }}>
              {tool.summary}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 430,
              height: 340,
              flexShrink: 0,
              borderRadius: 28,
              background: colors.surface,
              border: `1px solid ${colors.line}`,
              boxShadow: "0 30px 60px -30px rgba(16,18,22,0.35)",
            }}
          >
            <Visual />
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            marginTop: 40,
            paddingTop: 28,
            borderTop: `2px solid ${colors.line}`,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 28 }}>{site.name}</span>
            <span style={{ fontSize: 22, color: colors.muted }}>Free · No sign-up · Exports to CSV</span>
          </div>
          <span style={{ fontSize: 24, color: colors.accent }}>aishwaryashukla.info/tools</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
