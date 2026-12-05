import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowRight } from "@/components/Icons";
import SectionHeading from "@/components/SectionHeading";
import { toolPath, tools } from "@/content/tools";
import { chanceWithinWeeks, exampleForecast, forecastWhen, parseHistory } from "@/lib/forecast";
import { rating } from "@/lib/risk";
import styles from "./Tools.module.css";

/** Miniature of the estimator's result: a bell curve shaded up to a deadline. */
function CurvePreview() {
  const width = 320;
  const height = 150;
  const base = 128;
  const mean = 150;
  const sd = 46;
  const xs = Array.from({ length: 81 }, (_, i) => 10 + (i / 80) * 300);
  const y = (x: number) => base - Math.exp(-0.5 * ((x - mean) / sd) ** 2) * 96;
  const curve = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${y(x).toFixed(1)}`).join("");
  const deadline = 174;
  const within = `M10,${base}${xs
    .filter((x) => x <= deadline)
    .map((x) => `L${x.toFixed(1)},${y(x).toFixed(1)}`)
    .join("")}L${deadline},${y(deadline).toFixed(1)}L${deadline},${base}Z`;

  return (
    <>
      <svg viewBox={`0 0 ${width} ${height}`} className={styles.curve}>
        <path d={`${curve}L310,${base}L10,${base}Z`} className={styles.curveArea} />
        <path d={within} className={styles.curveWithin} />
        <line x1="10" x2="310" y1={base} y2={base} className={styles.curveAxis} />
        <line x1={mean} x2={mean} y1="20" y2={base} className={styles.curveMean} />
        <line x1={deadline} x2={deadline} y1="20" y2={base} className={styles.curveDeadline} />
        <path d={curve} className={styles.curveLine} />
      </svg>
      <span className={styles.previewChip}>
        <strong>69%</strong> chance by day 45
      </span>
    </>
  );
}

/** Miniature of the risk heat map, matching the tool's example register. */
function HeatPreview() {
  const marked: Record<string, string> = { "4-5": "R5", "4-4": "R2", "3-5": "R4", "4-3": "R3", "2-4": "R1" };
  return (
    <>
      <div className={styles.heat}>
        {[5, 4, 3, 2, 1].flatMap((probability) =>
          [1, 2, 3, 4, 5].map((impact) => {
            const key = `${probability}-${impact}`;
            return (
              <span key={key} className={styles.heatCell} data-rating={rating(probability * impact).key}>
                {marked[key] && <span className={styles.heatBadge}>{marked[key]}</span>}
              </span>
            );
          }),
        )}
      </div>
      <span className={styles.previewChip}>
        <strong>1</strong> critical · <strong>3</strong> high
      </span>
    </>
  );
}

/** Miniature of the forecast's example: chance of being done, week by week. */
function BarsPreview() {
  const history = parseHistory(exampleForecast.history);
  const values = history.status === "ok" ? history.values : [1];
  const forecast = forecastWhen(values, exampleForecast.remaining, exampleForecast.growth / 100);
  const [first, last] = forecast.range;
  const weeks = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const p85 = forecast.percentiles.find((item) => item.level === 85)?.weeks ?? last;
  const width = 320;
  const base = 128;
  const plot = 104;
  const slot = 300 / weeks.length;
  const y = (chance: number) => base - chance * plot;

  return (
    <>
      <svg viewBox={`0 0 ${width} 150`} className={styles.curve}>
        <line x1="10" x2="310" y1={y(0.85)} y2={y(0.85)} className={styles.barsGuide} />
        {weeks.map((week, i) => {
          const top = y(chanceWithinWeeks(forecast, week));
          return (
            <rect
              key={week}
              x={10 + i * slot + 3}
              y={top}
              width={slot - 6}
              height={Math.max(1.5, base - top)}
              rx="4"
              className={week <= p85 ? styles.barStrong : styles.barSoft}
            />
          );
        })}
        <line x1="10" x2="310" y1={base} y2={base} className={styles.curveAxis} />
      </svg>
      <span className={styles.previewChip}>
        <strong>85%</strong> done within {p85} weeks
      </span>
    </>
  );
}

const previews: Record<string, ReactNode> = {
  "three-point-estimator": <CurvePreview />,
  "risk-register": <HeatPreview />,
  "monte-carlo-forecast": <BarsPreview />,
};

export default function Tools() {
  return (
    <section id="tools" className={`section ${styles.section}`} aria-labelledby="tools-title">
      <div className="container">
        <SectionHeading
          titleId="tools-title"
          index="04"
          label="Project management"
          aside="Free · No sign-up"
          title={
            <>
              Tools I use to run projects, <em>free for you too.</em>
            </>
          }
          intro="Three habits I rely on in delivery: estimate in ranges, forecast from what the team actually delivers, and keep risks where everyone can see them. These tools do all three. They run in your browser, save as you go and export to CSV, and nothing you type leaves your device."
        />

        <ul className={styles.grid}>
          {tools.map((tool, index) => (
            <li
              key={tool.slug}
              className={styles.card}
              data-reveal
              style={{ "--reveal-delay": `${index * 90}ms` } as React.CSSProperties}
            >
              <div className={styles.preview} aria-hidden="true">
                {previews[tool.slug]}
              </div>
              <div className={styles.body}>
                <div className={styles.meta}>
                  <span className={`label ${styles.index}`}>Tool {String(index + 1).padStart(2, "0")}</span>
                  <span className={styles.tags}>
                    {tool.tags.map((tag) => (
                      <span key={tag} className="chip">
                        {tag}
                      </span>
                    ))}
                  </span>
                </div>
                <h3 className={`display ${styles.title}`}>
                  <Link href={toolPath(tool)} className={styles.titleLink}>
                    {tool.name}
                  </Link>
                </h3>
                <p className={styles.summary}>{tool.summary}</p>
                <span className={styles.cta} aria-hidden="true">
                  Open the tool
                  <ArrowRight />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
