"use client";

import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import { Download } from "@/components/Icons";
import { getTool } from "@/content/tools";
import { trackEvent } from "@/lib/analytics";
import { downloadCsv } from "@/lib/csv";
import {
  evaluate,
  exampleInputs,
  exampleModelId,
  formatMoney,
  formatMoneyShort,
  formatPrice,
  HORIZON_MONTHS,
  modelCostPerTask,
  modelPrices,
  PRICES_AS_OF,
  sensitivity,
  type Inputs,
  type Result,
} from "@/lib/llmCost";
import { createPersistentStore, is, usePersistentStore } from "@/lib/persistentStore";
import { formatPercent, parseNumber } from "@/lib/pert";
import { niceTicks, useElementWidth } from "@/lib/useElementWidth";
// Shared styles first, so this tool's own rules come later in the CSS.
import ui from "./ToolUI.module.css";
import styles from "./LlmCost.module.css";

const TOOL = getTool("llm-cost-calculator").analyticsId;

const rampOptions = [
  { value: "0", label: "None" },
  { value: "3", label: "3 months" },
  { value: "6", label: "6 months" },
] as const;
type Ramp = (typeof rampOptions)[number]["value"];
const rampValues: Ramp[] = rampOptions.map((option) => option.value);
const modelIds = [...modelPrices.map((model) => model.id), "custom"];

/* Every number is kept as typed, so half-finished entries such as "1," survive a reload. */
const numberKeys = [
  "volume",
  "inputTokens",
  "outputTokens",
  "calls",
  "cachedShare",
  "overhead",
  "customInput",
  "customCached",
  "customOutput",
  "minutes",
  "hourly",
  "automation",
  "review",
  "platform",
  "build",
] as const;
type NumberKey = (typeof numberKeys)[number];

type State = { source: "example" | "user"; model: string; ramp: Ramp } & Record<NumberKey, string>;

const typed = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const percent = (share: number) => typed(Math.round(share * 1000) / 10);

const example: State = {
  source: "example",
  volume: typed(exampleInputs.volume),
  inputTokens: typed(exampleInputs.inputTokens),
  outputTokens: typed(exampleInputs.outputTokens),
  calls: typed(exampleInputs.calls),
  cachedShare: percent(exampleInputs.cachedShare),
  overhead: percent(exampleInputs.overhead),
  model: exampleModelId,
  customInput: "",
  customCached: "",
  customOutput: "",
  minutes: typed(exampleInputs.minutes),
  hourly: typed(exampleInputs.hourly),
  automation: percent(exampleInputs.automation),
  review: typed(exampleInputs.review),
  platform: typed(exampleInputs.platform),
  build: typed(exampleInputs.build),
  ramp: String(exampleInputs.ramp) as Ramp,
};

const blank: State = {
  ...example,
  source: "user",
  volume: "",
  inputTokens: "",
  outputTokens: "",
  calls: "1",
  cachedShare: "0",
  overhead: "10",
  minutes: "",
  hourly: "",
  automation: "",
  review: "",
  platform: "0",
  build: "0",
  ramp: "0",
};

function parseSaved(saved: unknown): State | null {
  if (!is.record(saved)) return null;
  const state: State = { ...blank, source: saved.source === "example" ? "example" : "user" };
  for (const key of numberKeys) {
    const value = saved[key];
    if (typeof value === "string") state[key] = value.slice(0, 20);
  }
  state.model = is.oneOf(modelIds, saved.model) ? saved.model : "sonnet-5-5";
  state.ramp = is.oneOf(rampValues, saved.ramp) ? saved.ramp : "0";
  return state;
}

const store = createPersistentStore("aishwaryashukla.tools.llm-cost-calculator.v1", example, parseSaved);

let reportedUse = false;
function reportUse() {
  if (reportedUse) return;
  reportedUse = true;
  trackEvent("pm_tool_use", { tool: TOOL });
}

/* Fields ------------------------------------------------------------------------------------ */

type Spec = {
  label: string;
  hint?: string;
  prefix?: string;
  suffix?: string;
  max: number;
  /** Zero is allowed unless this is set. */
  positive?: boolean;
};

const specs: Record<NumberKey, Spec> = {
  volume: { label: "Tasks a month", hint: "At full adoption.", max: 100_000_000, positive: true },
  inputTokens: {
    label: "Input tokens per call",
    hint: "Instructions, context and documents. A token is about ¾ of a word.",
    max: 2_000_000,
  },
  outputTokens: { label: "Output tokens per call", hint: "The model's answer, including any reasoning.", max: 200_000 },
  calls: { label: "Model calls per task", hint: "1 for a single prompt; 3–10 for chains and agents.", max: 1000, positive: true },
  cachedShare: {
    label: "Input read from cache",
    suffix: "%",
    hint: "The repeated part of each prompt, such as instructions and policies.",
    max: 100,
  },
  overhead: { label: "Retries and checks", suffix: "%", hint: "Extra calls for retries, evaluations and guardrails.", max: 500 },
  customInput: { label: "Input price", prefix: "$", suffix: "/ 1M", max: 1000 },
  customCached: { label: "Cached input price", prefix: "$", suffix: "/ 1M", max: 1000 },
  customOutput: { label: "Output price", prefix: "$", suffix: "/ 1M", max: 1000 },
  minutes: { label: "Minutes per task today", suffix: "min", hint: "Done by hand, without AI.", max: 10_000 },
  hourly: { label: "Cost of an hour", prefix: "$", hint: "Salary plus overheads, often 1.3× pay.", max: 10_000 },
  automation: { label: "Tasks the AI handles", suffix: "%", hint: "The rest still need the full manual effort.", max: 100 },
  review: { label: "Review per AI task", suffix: "min", hint: "A person checks the AI's work.", max: 10_000 },
  platform: { label: "Platform cost a month", prefix: "$", hint: "Hosting, search, monitoring and support.", max: 100_000_000 },
  build: { label: "One-off build cost", prefix: "$", hint: "Design, build, testing and launch.", max: 1_000_000_000 },
};

type Read = { value: number; error: null } | { value: null; error: string | null };

function readField(key: NumberKey, raw: string): Read {
  const spec = specs[key];
  const value = parseNumber(raw);
  if (value === null) return { value: null, error: null };
  if (Number.isNaN(value)) return { value: null, error: "Enter a number." };
  if (value < 0) return { value: null, error: "Can't be negative." };
  if (spec.positive && value === 0) return { value: null, error: "Must be more than 0." };
  if (value > spec.max) return { value: null, error: `Use ${spec.max.toLocaleString("en-US")} or less.` };
  return { value, error: null };
}

const percentKeys: NumberKey[] = ["cachedShare", "overhead", "automation"];

function readInputs(state: State) {
  const reads = Object.fromEntries(numberKeys.map((key) => [key, readField(key, state[key])])) as Record<NumberKey, Read>;
  const preset = modelPrices.find((model) => model.id === state.model);
  const needed = numberKeys.filter((key) => (preset ? !key.startsWith("custom") : true));
  const values: Partial<Record<NumberKey, number>> = {};
  let complete = true;
  for (const key of needed) {
    const read = reads[key];
    if (read.value === null) complete = false;
    else values[key] = percentKeys.includes(key) ? read.value / 100 : read.value;
  }
  if (!complete) return { reads, inputs: null };
  const v = values as Record<NumberKey, number>;
  const inputs: Inputs = {
    volume: v.volume,
    inputTokens: v.inputTokens,
    outputTokens: v.outputTokens,
    calls: v.calls,
    cachedShare: v.cachedShare,
    overhead: v.overhead,
    price: preset ?? { input: v.customInput, cached: v.customCached, output: v.customOutput },
    minutes: v.minutes,
    hourly: v.hourly,
    automation: v.automation,
    review: v.review,
    platform: v.platform,
    build: v.build,
    ramp: Number(state.ramp),
  };
  return { reads, inputs };
}

const monthText = (month: number) => {
  const rounded = Math.round(month * 10) / 10;
  return `${rounded} ${rounded === 1 ? "month" : "months"}`;
};

export default function LlmCost() {
  const state = usePersistentStore(store);
  const { reads, inputs } = readInputs(state);
  const result = inputs ? evaluate(inputs) : null;
  const preset = modelPrices.find((model) => model.id === state.model);

  const edit = (change: Partial<State>) => {
    reportUse();
    store.set((current) => ({ ...current, ...change, source: "user" }));
  };

  const loadExample = () => {
    store.set(example);
    trackEvent("pm_tool_example", { tool: TOOL });
  };

  const startBlank = () => {
    store.set(blank);
    trackEvent("pm_tool_clear", { tool: TOOL });
    requestAnimationFrame(() => document.getElementById("llm-volume")?.focus());
  };

  const exportCsv = () => {
    if (!inputs || !result) return;
    const modelName = preset ? `${preset.name} (list price, ${PRICES_AS_OF})` : "Custom prices";
    const rows: (string | number)[][] = [
      ["LLM cost & ROI calculator"],
      [],
      ["Assumption", "Value"],
      ["Tasks a month (full adoption)", inputs.volume],
      ["Input tokens per call", inputs.inputTokens],
      ["Output tokens per call", inputs.outputTokens],
      ["Model calls per task", inputs.calls],
      ["Input read from cache", `${state.cachedShare}%`],
      ["Retries and checks", `${state.overhead}%`],
      ["Model", modelName],
      ["Price per 1M input tokens (USD)", inputs.price.input],
      ["Price per 1M cached input tokens (USD)", inputs.price.cached],
      ["Price per 1M output tokens (USD)", inputs.price.output],
      ["Minutes per task today", inputs.minutes],
      ["Cost of an hour (USD)", inputs.hourly],
      ["Tasks the AI handles", `${state.automation}%`],
      ["Review minutes per AI task", inputs.review],
      ["Platform cost a month (USD)", inputs.platform],
      ["One-off build cost (USD)", inputs.build],
      ["Ramp-up (months)", inputs.ramp],
      [],
      ["Result (USD)", "Value"],
      ["Model cost per task", Number(result.perTask.toFixed(6))],
      ["Model bill a month", Number(result.monthly.model.toFixed(2))],
      ["People cost a month before", Number(result.monthly.peopleBefore.toFixed(2))],
      ["People cost a month after", Number(result.monthly.peopleAfter.toFixed(2))],
      ["Net benefit a month at full volume", Number(result.monthly.net.toFixed(2))],
      ["Break-even volume (tasks a month)", result.breakEvenVolume !== null ? Math.ceil(result.breakEvenVolume) : "never"],
      ["Payback (months)", result.payback !== null ? Number(result.payback.toFixed(1)) : `over ${HORIZON_MONTHS}`],
      ["First-year net", Number(result.firstYear.net.toFixed(2))],
      ["First-year return", result.firstYear.roi !== null ? `${Math.round(result.firstYear.roi * 100)}%` : ""],
      [],
      ["Month", "Adoption", "Net that month (USD)", "Cumulative (USD)"],
    ];
    result.cumulative.forEach((value, month) => {
      const adoption = month === 0 ? 0 : inputs.ramp > 0 ? Math.min(1, month / inputs.ramp) : 1;
      const net = month === 0 ? -inputs.build : value - result.cumulative[month - 1];
      rows.push([month, `${Math.round(adoption * 100)}%`, Number(net.toFixed(2)), Number(value.toFixed(2))]);
    });
    rows.push([], ["Made with the free LLM cost & ROI calculator at aishwaryashukla.info/tools/llm-cost-calculator"]);
    downloadCsv("llm-cost-roi.csv", rows);
    trackEvent("pm_tool_export", { tool: TOOL, format: "csv" });
  };

  const field = (key: NumberKey) => (
    <NumberField key={key} id={`llm-${key}`} spec={specs[key]} value={state[key]} read={reads[key]} onChange={(value) => edit({ [key]: value } as Partial<State>)} />
  );

  return (
    <div className={styles.tool}>
      <div className={ui.toolbar}>
        <p className={ui.hint}>Prices in US dollars. Model prices are list prices from {PRICES_AS_OF}.</p>
        <div className={ui.actions}>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={loadExample}>
            Load example
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={startBlank}>
            Start blank
          </button>
          <button type="button" className={`btn btn-primary ${ui.btnSm}`} onClick={exportCsv} disabled={!result}>
            Export CSV
            <Download />
          </button>
        </div>
      </div>

      {state.source === "example" && (
        <p className={ui.notice}>
          <span className={ui.noticeDot} aria-hidden="true" />
          This is an example: an assistant that sorts 20,000 customer emails a month and drafts the replies. Change any
          number to make it yours, or{" "}
          <button type="button" className={ui.textButton} onClick={startBlank}>
            start blank
          </button>
        </p>
      )}

      <div className={ui.layout}>
        <div className={`${ui.panel} ${ui.inputsPanel}`}>
          <div className={ui.panelHead}>
            <h2 className={ui.panelTitle}>Your use case</h2>
          </div>

          <div className={ui.fields}>
            <fieldset className={ui.group}>
              <legend className={ui.groupTitle}>Workload</legend>
              <div className={ui.fieldGrid}>{(["volume", "calls", "inputTokens", "outputTokens"] as const).map(field)}</div>
            </fieldset>

            <fieldset className={ui.group}>
              <legend className={ui.groupTitle}>Model</legend>
              <div className={ui.field}>
                <label htmlFor="llm-model" className={ui.fieldLabel}>
                  Model and prices
                </label>
                <span className={ui.selectWrap}>
                  <select id="llm-model" className={ui.select} value={state.model} onChange={(event) => edit({ model: event.target.value })}>
                    {modelPrices.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}: {formatPrice(model.input)} in, {formatPrice(model.output)} out
                      </option>
                    ))}
                    <option value="custom">Another model: enter its prices</option>
                  </select>
                </span>
                <p className={ui.hint}>
                  {preset
                    ? `Per million tokens; cached input ${formatPrice(preset.cached)}${preset.note ? `, ${preset.note}` : ""}. For another provider, choose "Another model".`
                    : "Copy the prices per million tokens from your provider's pricing page."}
                </p>
              </div>
              {!preset && <div className={ui.fieldGrid}>{(["customInput", "customCached", "customOutput"] as const).map(field)}</div>}
              <div className={ui.fieldGrid}>{(["cachedShare", "overhead"] as const).map(field)}</div>
            </fieldset>

            <fieldset className={ui.group}>
              <legend className={ui.groupTitle}>People and running costs</legend>
              <div className={ui.fieldGrid}>
                {(["minutes", "hourly", "automation", "review", "platform", "build"] as const).map(field)}
              </div>
              <fieldset className={ui.field}>
                <legend className={ui.fieldLabel}>Ramp-up to full volume</legend>
                <div className={`${ui.segmented} ${styles.ramp}`}>
                  {rampOptions.map((option) => (
                    <label key={option.value} className={ui.segment}>
                      <input
                        type="radio"
                        name="llm-ramp"
                        value={option.value}
                        checked={state.ramp === option.value}
                        onChange={() => edit({ ramp: option.value })}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </fieldset>
          </div>
        </div>

        <div className={`${ui.panel} ${ui.resultsPanel}`} aria-live="polite">
          {inputs && result ? (
            <Results inputs={inputs} result={result} currentModel={state.model} />
          ) : (
            <p className={`${ui.empty} ${styles.empty}`}>
              {numberKeys.some((key) => reads[key].error)
                ? "Fix the highlighted fields to see the result."
                : "Fill in every field to see the monthly bill, the payback period and what moves the result most."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function NumberField({
  id,
  spec,
  value,
  read,
  onChange,
}: {
  id: string;
  spec: Spec;
  value: string;
  read: Read;
  onChange: (value: string) => void;
}) {
  // Hold errors back while typing, so a half-typed "1." doesn't flash red.
  const [editing, setEditing] = useState(false);
  const error = editing ? null : read.error;
  const inputClass = [ui.input, ui.number, spec.prefix && ui.withPrefix, spec.suffix && ui.withSuffix]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={ui.field}>
      <label htmlFor={id} className={ui.fieldLabel}>
        {spec.label}
      </label>
      <span className={ui.affix}>
        {spec.prefix && <span className={`${ui.affixText} ${ui.prefix}`}>{spec.prefix}</span>}
        <input
          id={id}
          className={inputClass}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={16}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          aria-invalid={error ? true : undefined}
          aria-describedby={spec.hint || error ? `${id}-note` : undefined}
        />
        {spec.suffix && <span className={ui.affixText}>{spec.suffix}</span>}
      </span>
      {(error || spec.hint) && (
        <p id={`${id}-note`} className={error ? ui.error : ui.hint}>
          {error ?? spec.hint}
        </p>
      )}
    </div>
  );
}

/* Results ----------------------------------------------------------------------------------- */

function Results({ inputs, result, currentModel }: { inputs: Inputs; result: Result; currentModel: string }) {
  const net = result.monthly.net;
  const peopleSaved = result.monthly.peopleBefore - result.monthly.peopleAfter;
  const runningCost = result.monthly.model + result.monthly.platform + result.monthly.peopleAfter;
  const modelShare = runningCost > 0 ? result.monthly.model / runningCost : 0;
  const outputShare = result.perTask > 0 ? (result.breakdown.output * (1 + inputs.overhead)) / result.perTask : 0;
  const inputShare = result.perTask > 0 ? (result.breakdown.input * (1 + inputs.overhead)) / result.perTask : 0;

  const comparison = modelPrices.map((model) => ({
    key: model.id,
    label: model.name,
    value: inputs.volume * modelCostPerTask({ ...inputs, price: model }).perTask,
  }));
  if (currentModel === "custom") comparison.push({ key: "custom", label: "Your prices", value: result.monthly.model });
  const drivers = sensitivity(inputs).slice(0, 5);

  const insights: ReactNode[] = [];
  if (result.savingPerTask <= 0) {
    insights.push(
      <>
        Each task costs <strong>{formatMoney(-result.savingPerTask)}</strong> more with the AI than without it: the review
        time and model cost outweigh the time saved. Automate a bigger share of tasks, shorten the review, or use a smaller
        model.
      </>,
    );
  } else if (modelShare < 0.1) {
    insights.push(
      <>
        The model is only <strong>{formatPercent(modelShare)}</strong> of the monthly running cost. Review time and the
        platform matter far more than which model you choose, so pick the model on quality first and tune its cost later.
      </>,
    );
  }
  if (outputShare > 0.5) {
    insights.push(
      <>
        Output is <strong>{formatPercent(outputShare)}</strong> of the model bill. Asking for shorter answers or structured
        fields instead of prose cuts it directly.
      </>,
    );
  } else if (inputShare > 0.5 && inputs.cachedShare < 0.5) {
    insights.push(
      <>
        Uncached input is <strong>{formatPercent(inputShare)}</strong> of the model bill. Putting the parts that repeat
        (instructions, policies, examples) first in the prompt lets the provider cache them at a fraction of the price.
      </>,
    );
  }

  return (
    <>
      <div className={ui.summary}>
        <p className="label">{net >= 0 ? "Net benefit at full volume" : "Net cost at full volume"}</p>
        <p className={ui.heroValue}>
          {formatMoney(Math.abs(net))} <span>a month</span>
        </p>
        <p className={ui.heroSub}>
          {result.payback === null
            ? `Doesn't pay back within ${HORIZON_MONTHS} months`
            : result.payback === 0
              ? "Pays its way from the first month"
              : `Pays back in ${monthText(result.payback)}`}
          {result.firstYear.roi !== null && ` · first-year return ${Math.round(result.firstYear.roi * 100)}%`}
        </p>
      </div>

      <dl className={ui.kpis}>
        <div className={ui.kpi}>
          <dt>Model bill</dt>
          <dd>
            {formatMoney(result.monthly.model)} <small>a month</small>
          </dd>
        </div>
        <div className={ui.kpi}>
          <dt>Model cost per task</dt>
          <dd>{formatMoney(result.perTask)}</dd>
        </div>
        <div className={ui.kpi}>
          <dt>People time saved</dt>
          <dd>
            {formatMoney(peopleSaved)} <small>a month</small>
          </dd>
        </div>
        <div className={ui.kpi}>
          <dt>Break-even volume</dt>
          <dd>
            {result.breakEvenVolume === null ? (
              "Never"
            ) : (
              <>
                {Math.ceil(result.breakEvenVolume).toLocaleString("en-US")} <small>tasks a month</small>
              </>
            )}
          </dd>
        </div>
      </dl>

      <PaybackChart cumulative={result.cumulative} payback={result.payback} />

      <section className={ui.section} aria-labelledby="llm-models">
        <h3 id="llm-models" className={`label ${ui.sectionTitle}`}>
          Model bill a month, same workload
        </h3>
        <RankedBars rows={comparison} current={currentModel} format={(value) => formatMoney(value)} />
      </section>

      <section className={ui.section} aria-labelledby="llm-drivers">
        <h3 id="llm-drivers" className={`label ${ui.sectionTitle}`}>
          What moves the result most
        </h3>
        <p className={`${ui.hint} ${styles.driversHint}`}>Change in the monthly net benefit if each estimate is 20% out.</p>
        <RankedBars
          rows={drivers.map((driver) => ({ key: driver.key, label: driver.label, value: driver.impact }))}
          format={(value) => `±${formatMoney(value)}`}
          soft
        />
      </section>

      {insights.map((insight, index) => (
        <p key={index} className={ui.insight}>
          {insight}
        </p>
      ))}
    </>
  );
}

function RankedBars({
  rows,
  current,
  format,
  soft = false,
}: {
  rows: { key: string; label: string; value: number }[];
  current?: string;
  format: (value: number) => string;
  soft?: boolean;
}) {
  const max = Math.max(...rows.map((row) => row.value), 1e-9);
  return (
    <ul className={ui.bars}>
      {rows.map((row) => {
        const isCurrent = row.key === current;
        return (
          <li key={row.key} className={`${ui.barRow} ${isCurrent ? ui.barCurrent : ""}`}>
            <span className={ui.barLabel}>
              {row.label}
              {isCurrent && <span className={styles.current}> · selected</span>}
            </span>
            <span className={ui.barValue}>{format(row.value)}</span>
            <span className={ui.barTrack} aria-hidden="true">
              <span
                className={`${ui.barFill} ${soft || (current && !isCurrent) ? ui.barFillSoft : ""}`}
                style={{ width: `${(row.value / max) * 100}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* Chart ------------------------------------------------------------------------------------- */

function PaybackChart({ cumulative, payback }: { cumulative: number[]; payback: number | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(360);
  const [hover, setHover] = useState<number | null>(null);

  const height = 220;
  const margin = { top: 30, right: 10, bottom: 34, left: 48 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const months = cumulative.length - 1;

  const low = Math.min(0, ...cumulative);
  const high = Math.max(0, ...cumulative);
  const ticks = niceTicks(low, high, 4);
  const min = Math.min(low, ticks[0]);
  const max = Math.max(high, ticks[ticks.length - 1]);
  const span = max - min || 1;

  const x = (month: number) => margin.left + (month / months) * plotWidth;
  const y = (value: number) => margin.top + ((max - value) / span) * plotHeight;
  const line = cumulative.map((value, month) => `${month ? "L" : "M"}${x(month).toFixed(1)},${y(value).toFixed(1)}`).join("");
  const area = `${line}L${x(months).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;

  const onPointer = (event: ReactPointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const month = Math.round(((event.clientX - box.left) / box.width) * months);
    setHover(Math.min(months, Math.max(0, month)));
  };

  const tipWidth = 168;
  const tipLeft = hover !== null ? Math.min(Math.max(x(hover) - tipWidth / 2, 0), Math.max(0, width - tipWidth)) : 0;
  const paybackLabel = payback !== null && payback > 0 ? `Pays back · ${monthText(payback)}` : null;
  const labelAnchor = payback !== null && x(payback) > width - 120 ? "end" : "start";

  return (
    <figure className={ui.chart}>
      <figcaption className={ui.chartTitle}>Cumulative net position after launch</figcaption>
      <div ref={ref} className={ui.chartBox}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Cumulative net position over ${months} months: starts at ${formatMoney(cumulative[0])} and ends at ${formatMoney(cumulative[months])}${paybackLabel ? `, paying back in ${monthText(payback ?? 0)}` : ""}.`}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? ui.axis : ui.grid} />
              <text x={margin.left - 8} y={y(tick) + 4} textAnchor="end" className={tick === 0 ? `${ui.tick} ${ui.tickStrong}` : ui.tick}>
                {formatMoneyShort(tick)}
              </text>
            </g>
          ))}
          {[0, 6, 12, 18, 24]
            .filter((month) => month <= months)
            .map((month) => (
              <text key={month} x={x(month)} y={height - 14} textAnchor="middle" className={ui.tick}>
                {month}
              </text>
            ))}
          <text x={margin.left + plotWidth / 2} y={height} textAnchor="middle" className={ui.tick}>
            Months after launch
          </text>

          <path d={area} className={styles.area} />
          <path d={line} className={styles.line} />

          {payback !== null && payback > 0 && payback <= months && (
            <g>
              <line x1={x(payback)} x2={x(payback)} y1={margin.top - 12} y2={y(min)} className={styles.marker} />
              <text
                x={x(payback) + (labelAnchor === "start" ? 6 : -6)}
                y={margin.top - 16}
                textAnchor={labelAnchor}
                className={styles.markerText}
              >
                {paybackLabel}
              </text>
            </g>
          )}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={margin.top} y2={y(min)} className={styles.crosshair} />
              <circle cx={x(hover)} cy={y(cumulative[hover])} r={4.5} className={styles.dot} />
            </g>
          )}

          <rect
            x={margin.left}
            y={margin.top}
            width={plotWidth}
            height={plotHeight}
            className={ui.hitArea}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null && (
          <div className={ui.tooltip} style={{ left: tipLeft, width: tipWidth }} aria-hidden="true">
            <strong>{formatMoney(cumulative[hover], { signed: true })}</strong>
            <span>{hover === 0 ? "at launch, after the build" : `cumulative after month ${hover}`}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
