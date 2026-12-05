"use client";

import {
  useDeferredValue,
  useMemo,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { Download } from "@/components/Icons";
import { getTool } from "@/content/tools";
import { trackEvent } from "@/lib/analytics";
import { placeLabel, separate } from "@/lib/chartLabels";
import { downloadCsv } from "@/lib/csv";
import {
  addWeeks,
  chanceAtLeast,
  chanceWithinWeeks,
  exampleForecast,
  forecastHowMany,
  forecastWhen,
  formatDate,
  isDateKey,
  MAX_ITEMS,
  MAX_WEEKS,
  parseHistory,
  todayKey,
  TRIALS,
  weeksBetween,
  type History,
  type HowManyForecast,
  type WhenForecast,
} from "@/lib/forecast";
import { createPersistentStore, is, usePersistentStore } from "@/lib/persistentStore";
import { formatAmount, formatPercent, parseNumber } from "@/lib/pert";
import { niceTicks, useElementWidth } from "@/lib/useElementWidth";
// Shared styles first, so this tool's own rules come later in the CSS.
import ui from "./ToolUI.module.css";
import styles from "./Forecast.module.css";

const TOOL = getTool("monte-carlo-forecast").analyticsId;

const modes = [
  { value: "when", label: "When will it be done?" },
  { value: "howMany", label: "How many by a date?" },
] as const;
type Mode = (typeof modes)[number]["value"];
const modeValues: Mode[] = modes.map((mode) => mode.value);

const growthOptions = [
  { value: "0", label: "None" },
  { value: "10", label: "10%" },
  { value: "25", label: "25%" },
  { value: "50", label: "50%" },
] as const;
type Growth = (typeof growthOptions)[number]["value"];
const growthValues: Growth[] = growthOptions.map((option) => option.value);

type State = {
  source: "example" | "user";
  mode: Mode;
  history: string;
  remaining: string;
  growth: Growth;
  /** Target date as YYYY-MM-DD, or empty. */
  target: string;
};

const example: State = {
  source: "example",
  mode: "when",
  history: exampleForecast.history,
  remaining: String(exampleForecast.remaining),
  growth: String(exampleForecast.growth) as Growth,
  target: "",
};

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

function parseSaved(saved: unknown): State | null {
  if (!is.record(saved)) return null;
  return {
    source: saved.source === "example" ? "example" : "user",
    mode: is.oneOf(modeValues, saved.mode) ? saved.mode : "when",
    history: text(saved.history, 2000),
    remaining: text(saved.remaining, 20),
    growth: is.oneOf(growthValues, saved.growth) ? saved.growth : "0",
    target: is.string(saved.target) && isDateKey(saved.target) ? saved.target : "",
  };
}

const store = createPersistentStore("aishwaryashukla.tools.monte-carlo-forecast.v1", example, parseSaved);

// Report the first edit of each visit only, so analytics counts people, not keystrokes.
let reportedUse = false;
function reportUse() {
  if (reportedUse) return;
  reportedUse = true;
  trackEvent("pm_tool_use", { tool: TOOL });
}

/*
 * Dates depend on the visitor's clock, which the server (and a page built days
 * earlier) can't know. Rendering them only after hydration avoids mismatches.
 */
const subscribeNever = () => () => {};
const noToday = () => null;
function useToday(): string | null {
  return useSyncExternalStore(subscribeNever, todayKey, noToday);
}

const weeksText = (weeks: number) => `${weeks} ${weeks === 1 ? "week" : "weeks"}`;
const itemsText = (items: number) => `${formatAmount(items)} ${items === 1 ? "item" : "items"}`;

type Remaining =
  | { status: "empty" }
  | { status: "invalid"; message: string }
  | { status: "zero" }
  | { status: "ok"; items: number };

function readRemaining(raw: string): Remaining {
  const value = parseNumber(raw);
  if (value === null) return { status: "empty" };
  if (Number.isNaN(value)) return { status: "invalid", message: "Enter the items left as a number." };
  if (value < 0) return { status: "invalid", message: "Items left can't be negative." };
  if (value > MAX_ITEMS) return { status: "invalid", message: `Use up to ${MAX_ITEMS.toLocaleString("en-US")} items.` };
  if (value === 0) return { status: "zero" };
  return { status: "ok", items: value };
}

type Target = { key: string; days: number; weeks: number } | null;

function readTarget(raw: string, today: string | null): Target {
  if (!today || !isDateKey(raw)) return null;
  return { key: raw, ...weeksBetween(today, raw) };
}

export default function Forecast() {
  const state = usePersistentStore(store);
  const today = useToday();
  const history = parseHistory(state.history);
  const remaining = readRemaining(state.remaining);
  const target = readTarget(state.target, today);

  // The simulations run on deferred inputs, so typing stays smooth on slower phones.
  const deferred = useDeferredValue(state);

  const when = useMemo(() => {
    if (deferred.mode !== "when") return null;
    const parsed = parseHistory(deferred.history);
    const left = readRemaining(deferred.remaining);
    if (parsed.status !== "ok" || left.status !== "ok") return null;
    return forecastWhen(parsed.values, left.items, Number(deferred.growth) / 100);
  }, [deferred.mode, deferred.history, deferred.remaining, deferred.growth]);

  const howMany = useMemo(() => {
    if (deferred.mode !== "howMany") return null;
    const parsed = parseHistory(deferred.history);
    const until = readTarget(deferred.target, today);
    if (parsed.status !== "ok" || !until || until.weeks < 1) return null;
    return forecastHowMany(parsed.values, Math.min(until.weeks, MAX_WEEKS));
  }, [deferred.mode, deferred.history, deferred.target, today]);

  const edit = (change: (current: State) => State) => {
    reportUse();
    store.set((current) => ({ ...change(current), source: "user" }));
  };

  const setField = <K extends keyof Omit<State, "source">>(key: K, value: State[K]) =>
    edit((current) => ({ ...current, [key]: value }));

  const loadExample = () => {
    store.set({ ...example, mode: state.mode });
    trackEvent("pm_tool_example", { tool: TOOL });
  };

  const startBlank = () => {
    store.set({ source: "user", mode: state.mode, history: "", remaining: "", growth: "0", target: "" });
    trackEvent("pm_tool_clear", { tool: TOOL });
    requestAnimationFrame(() => document.getElementById("forecast-history")?.focus());
  };

  const canExport = state.mode === "when" ? when !== null : howMany !== null;

  const exportCsv = () => {
    if (history.status !== "ok") return;
    const date = (weeks: number) => (today ? addWeeks(today, weeks) : "");
    const rows: (string | number)[][] = [
      ["Monte Carlo delivery forecast", modes.find((mode) => mode.value === state.mode)?.label ?? ""],
      ["Forecast made on", today ?? ""],
      ["Simulated futures", TRIALS],
      ["Weekly throughput (oldest first)", ...history.values],
    ];
    if (state.mode === "when" && when && remaining.status === "ok") {
      rows.push(["Items left", remaining.items], ["Scope growth allowed", `up to ${state.growth}%`], []);
      rows.push(["Confidence", "Done within (weeks)", "Done by"]);
      when.percentiles.forEach(({ level, weeks }) =>
        rows.push([`${level}%`, weeks ?? "over 10 years", weeks !== null ? date(weeks) : ""]),
      );
      if (target) rows.push([], ["Target date", target.key, "Chance of being done", formatPercent(chanceWithinWeeks(when, target.weeks))]);
      rows.push([], ["Weeks from today", "Date", "Chance of being done by then"]);
      for (let weeks = when.range[0]; weeks <= when.range[1]; weeks++) {
        rows.push([weeks, date(weeks), formatPercent(chanceWithinWeeks(when, weeks))]);
      }
    }
    if (state.mode === "howMany" && howMany && target) {
      rows.push(["Target date", target.key], ["Whole weeks until then", howMany.weeks], []);
      rows.push(["Confidence", "Items finished, at least"]);
      howMany.percentiles.forEach(({ level, items }) => rows.push([`${level}%`, Number(items.toFixed(2))]));
    }
    rows.push([], ["Made with the free Monte Carlo forecast at aishwaryashukla.info/tools/monte-carlo-forecast"]);
    downloadCsv("monte-carlo-forecast.csv", rows);
    trackEvent("pm_tool_export", { tool: TOOL, format: "csv" });
  };

  return (
    <div className={styles.tool}>
      <div className={ui.toolbar}>
        <fieldset className={`${ui.segmented} ${styles.modes}`}>
          <legend>Question</legend>
          {modes.map((mode) => (
            <label key={mode.value} className={ui.segment}>
              <input
                type="radio"
                name="forecast-mode"
                value={mode.value}
                checked={state.mode === mode.value}
                onChange={() => {
                  // Switching the question isn't an edit: the example stays an example.
                  reportUse();
                  store.set((current) => ({ ...current, mode: mode.value }));
                }}
              />
              <span>{mode.label}</span>
            </label>
          ))}
        </fieldset>

        <div className={ui.actions}>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={loadExample}>
            Load example
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={startBlank}>
            Start blank
          </button>
          <button type="button" className={`btn btn-primary ${ui.btnSm}`} onClick={exportCsv} disabled={!canExport}>
            Export CSV
            <Download />
          </button>
        </div>
      </div>

      {state.source === "example" && (
        <p className={ui.notice}>
          <span className={ui.noticeDot} aria-hidden="true" />
          This is an example: a team that finished between 0 and 8 items a week over the last 10 weeks. Paste your own
          numbers to make it yours, or{" "}
          <button type="button" className={ui.textButton} onClick={startBlank}>
            start blank
          </button>
        </p>
      )}

      <div className={styles.layout}>
        <div className={`${ui.panel} ${styles.inputs}`}>
          <div className={ui.panelHead}>
            <h2 className={ui.panelTitle}>Your team&apos;s data</h2>
          </div>

          <div className={styles.fields}>
            <HistoryField history={history} value={state.history} onChange={(value) => setField("history", value)} />

            {state.mode === "when" && (
              <>
                <div className={styles.field}>
                  <label htmlFor="forecast-remaining" className={ui.fieldLabel}>
                    Items left to finish
                  </label>
                  <div className={styles.inlineRow}>
                    <input
                      id="forecast-remaining"
                      className={`${ui.input} ${ui.number} ${styles.shortInput}`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={12}
                      value={state.remaining}
                      onChange={(event) => setField("remaining", event.target.value)}
                      aria-invalid={remaining.status === "invalid" || undefined}
                      aria-describedby="forecast-remaining-status"
                    />
                    <span className={styles.unit}>items</span>
                  </div>
                  <p id="forecast-remaining-status" className={remaining.status === "invalid" ? ui.error : ui.hint}>
                    {remaining.status === "invalid"
                      ? remaining.message
                      : "Count them the same way as your throughput: stories, tickets or points."}
                  </p>
                </div>

                <fieldset className={styles.field}>
                  <legend className={ui.fieldLabel}>Allow for scope growth of up to</legend>
                  <div className={`${ui.segmented} ${styles.growth}`}>
                    {growthOptions.map((option) => (
                      <label key={option.value} className={ui.segment}>
                        <input
                          type="radio"
                          name="forecast-growth"
                          value={option.value}
                          checked={state.growth === option.value}
                          onChange={() => setField("growth", option.value)}
                        />
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className={ui.hint}>
                    Backlogs grow as work is split and discovered. Each simulated future adds a random amount, up to
                    this.
                  </p>
                </fieldset>
              </>
            )}

            <TargetField
              mode={state.mode}
              value={state.target}
              today={today}
              target={target}
              onChange={(value) => setField("target", value)}
            />
          </div>
        </div>

        <div className={`${ui.panel} ${styles.results}`}>
          {state.mode === "when" ? (
            <WhenResults
              forecast={when}
              history={history}
              remaining={remaining}
              growth={Number(state.growth)}
              target={target}
              today={today}
            />
          ) : (
            <HowManyResults forecast={howMany} history={history} target={target} today={today} />
          )}
        </div>
      </div>
    </div>
  );
}

/* Inputs ---------------------------------------------------------------------------------- */

function HistoryField({
  history,
  value,
  onChange,
}: {
  history: History;
  value: string;
  onChange: (value: string) => void;
}) {
  // Hold errors back while typing, so a half-typed "4." doesn't flash red.
  const [editing, setEditing] = useState(false);
  const invalid = history.status === "invalid" && !editing;

  return (
    <div className={styles.field}>
      <label htmlFor="forecast-history" className={ui.fieldLabel}>
        Weekly throughput
      </label>
      <p id="forecast-history-hint" className={ui.hint}>
        Items finished in each recent week, oldest first. Paste a column from a spreadsheet or type numbers separated by
        commas.
      </p>
      <textarea
        id="forecast-history"
        className={`${ui.input} ${styles.historyInput}`}
        rows={2}
        spellCheck={false}
        autoComplete="off"
        placeholder="e.g. 4, 7, 3, 6, 5, 0, 8, 5"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        aria-invalid={invalid || undefined}
        aria-describedby="forecast-history-hint forecast-history-status"
      />
      <div id="forecast-history-status">
        {invalid && history.status === "invalid" ? (
          <p className={ui.error}>{history.message}</p>
        ) : history.status === "ok" ? (
          <>
            <HistoryChart values={history.values} mean={history.mean} />
            <p className={styles.stats}>
              <span>
                <strong>{history.values.length}</strong> {history.values.length === 1 ? "week" : "weeks"}
              </span>
              <span>
                average <strong>{formatAmount(history.mean)}</strong> a week
              </span>
              <span>
                range <strong>{formatAmount(history.min)}</strong>–<strong>{formatAmount(history.max)}</strong>
              </span>
            </p>
            {history.values.length < 5 && (
              <p className={styles.warning}>
                Fewer than 5 weeks makes for a shaky forecast. 8 to 12 recent weeks is ideal.
              </p>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

function TargetField({
  mode,
  value,
  today,
  target,
  onChange,
}: {
  mode: Mode;
  value: string;
  today: string | null;
  target: Target;
  onChange: (value: string) => void;
}) {
  let status: { error: boolean; text: string };
  if (!target) {
    status = {
      error: false,
      text:
        mode === "when"
          ? "Optional: see your odds of finishing by a date."
          : "Pick a date to see how much you're likely to finish by then.",
    };
  } else if (target.days <= 0) {
    status = { error: true, text: "Pick a date after today." };
  } else if (target.weeks < 1 && mode === "howMany") {
    status = { error: true, text: "Pick a date at least a week away. The forecast works in whole weeks." };
  } else {
    const extra = target.days % 7;
    status = {
      error: false,
      text: `${weeksText(target.weeks)}${extra ? ` and ${extra} ${extra === 1 ? "day" : "days"}` : ""} from today${extra ? ". The forecast counts whole weeks." : "."}`,
    };
  }

  return (
    <div className={styles.field}>
      <label htmlFor="forecast-target" className={ui.fieldLabel}>
        Target date{mode === "when" && <span className={styles.optional}> · optional</span>}
      </label>
      <div className={styles.dateRow}>
        <input
          id="forecast-target"
          className={`${ui.input} ${styles.dateInput}`}
          type="date"
          min={today ?? undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={status.error || undefined}
          aria-describedby="forecast-target-status"
        />
        <div className={styles.quick} role="group" aria-label="Quick dates">
          {[4, 8, 12].map((weeks) => (
            <button
              key={weeks}
              type="button"
              className={styles.quickButton}
              disabled={!today}
              aria-pressed={today !== null && value === addWeeks(today, weeks)}
              onClick={() => today && onChange(addWeeks(today, weeks))}
            >
              {weeks} weeks
            </button>
          ))}
        </div>
      </div>
      <p id="forecast-target-status" className={status.error ? ui.error : ui.hint}>
        {status.text}
      </p>
    </div>
  );
}

/* Results --------------------------------------------------------------------------------- */

function Empty({ children }: { children: React.ReactNode }) {
  return <p className={`${ui.empty} ${styles.empty}`}>{children}</p>;
}

function historyEmptyText(history: History) {
  return history.status === "invalid"
    ? "Fix the throughput figures to see the forecast."
    : "Add your weekly throughput to see when the work is likely to be done, with 10,000 simulated futures behind each answer.";
}

function WhenResults({
  forecast,
  history,
  remaining,
  growth,
  target,
  today,
}: {
  forecast: WhenForecast | null;
  history: History;
  remaining: Remaining;
  growth: number;
  target: Target;
  today: string | null;
}) {
  if (history.status !== "ok") return <Empty>{historyEmptyText(history)}</Empty>;
  if (remaining.status === "zero") return <Empty>Nothing left to do, so there&apos;s nothing to forecast.</Empty>;
  if (remaining.status !== "ok") return <Empty>Enter how many items are left to see the forecast.</Empty>;
  if (!forecast) return <Empty>Running the simulation…</Empty>;

  const p85 = forecast.percentiles.find((item) => item.level === 85)?.weeks ?? null;
  if (p85 === null) {
    return (
      <Empty>
        At this pace, more than 15% of simulated futures still aren&apos;t finished after ten years. Check the figures,
        or break the work into smaller pieces.
      </Empty>
    );
  }

  const dateFor = (weeks: number) => (today ? formatDate(addWeeks(today, weeks), today) : null);
  const targetOk = target && target.days > 0 ? target : null;
  const targetChance = targetOk ? chanceWithinWeeks(forecast, targetOk.weeks) : null;
  const showInsight = forecast.naive.chance < 0.75;

  const [first, last] = forecast.range;
  const end = targetOk && targetOk.weeks > last && targetOk.weeks <= last + 8 ? targetOk.weeks : last;
  const bars = Array.from({ length: end - first + 1 }, (_, i) => ({
    key: first + i,
    chance: chanceWithinWeeks(forecast, first + i),
  }));
  const markers = [{ key: p85, text: `85% · ${p85} wks`, strong: false }];
  if (targetOk && targetOk.weeks >= first && targetOk.weeks <= end) {
    markers.push({ key: targetOk.weeks, text: `Target · ${targetOk.weeks} wks`, strong: true });
  }

  return (
    <>
      <div className={styles.summary}>
        <p className="label">85% likely done within</p>
        <p className={styles.heroValue}>
          {p85} <span>{p85 === 1 ? "week" : "weeks"}</span>
        </p>
        <p className={styles.heroSub}>
          {dateFor(p85) && <>by {dateFor(p85)} · </>}
          {TRIALS.toLocaleString("en-US")} simulated futures
        </p>
      </div>

      <ChanceChart
        title="Chance of being done, week by week"
        bars={bars}
        emphasisUpTo={targetOk ? targetOk.weeks : p85}
        markers={markers}
        tickLabel={(key) => String(key)}
        axisLabel="Weeks from today"
        tooltip={(bar) => ({
          value: formatPercent(bar.chance),
          text: `done within ${weeksText(bar.key)}${dateFor(bar.key) ? `, by ${dateFor(bar.key)}` : ""}`,
        })}
        ariaLabel={`Chance of being done by each week: 50% within ${weeksText(forecast.percentiles[0].weeks ?? 0)}, 85% within ${weeksText(p85)}.`}
      />

      <table className={styles.ladder}>
        <caption className="label">How confident do you need to be?</caption>
        <thead>
          <tr>
            <th scope="col">Confidence</th>
            <th scope="col">Done within</th>
            {today && <th scope="col">Done by</th>}
          </tr>
        </thead>
        <tbody>
          {forecast.percentiles.map(({ level, weeks }) => (
            <tr key={level}>
              <th scope="row">
                {level}%{level === 50 && <span className={styles.ladderNote}> · a coin toss</span>}
                {level === 85 && <span className={styles.ladderNote}> · commit to this</span>}
              </th>
              <td>{weeks !== null ? weeksText(weeks) : "over 10 years"}</td>
              {today && <td>{weeks !== null ? dateFor(weeks) : "–"}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <div className={styles.targetResult} aria-live="polite">
        {targetChance !== null && targetOk ? (
          <>
            <p className={styles.chance}>
              <strong>{formatPercent(targetChance)}</strong> chance of being done by{" "}
              {today ? formatDate(targetOk.key, today) : targetOk.key}
            </p>
            <span className={styles.meter} aria-hidden="true">
              <span style={{ width: `${targetChance * 100}%` }} />
            </span>
          </>
        ) : (
          <p className={ui.hint}>Add a target date to see your odds of hitting it.</p>
        )}
      </div>

      {showInsight && (
        <p className={styles.insight}>
          Dividing the {itemsText(remaining.items)} left by your average week ({formatAmount(history.mean)}) suggests{" "}
          <strong>{weeksText(forecast.naive.weeks)}</strong>. Only <strong>{formatPercent(forecast.naive.chance)}</strong>{" "}
          of simulated futures finish by then, because averages hide the slow weeks
          {growth > 0 ? " and the work that gets added" : ""}.
        </p>
      )}
    </>
  );
}

function HowManyResults({
  forecast,
  history,
  target,
  today,
}: {
  forecast: HowManyForecast | null;
  history: History;
  target: Target;
  today: string | null;
}) {
  if (history.status !== "ok") return <Empty>{historyEmptyText(history)}</Empty>;
  if (!target || target.days <= 0) return <Empty>Pick a target date to see how much you&apos;re likely to finish by then.</Empty>;
  if (target.weeks < 1) return <Empty>Pick a date at least a week away to see the forecast.</Empty>;
  if (!forecast) return <Empty>Running the simulation…</Empty>;

  const p85 = forecast.percentiles.find((item) => item.level === 85)?.items ?? 0;
  const dateText = today ? formatDate(target.key, today) : null;
  const span = forecast.range[1] - forecast.range[0];
  const step = history.integers && span <= 60 ? 1 : stepFor(span / 48);
  const start = Math.floor(forecast.range[0] / step) * step;
  const count = Math.max(2, Math.floor((forecast.range[1] - start) / step) + 1);
  const bars = Array.from({ length: count }, (_, i) => {
    const key = Number((start + i * step).toFixed(6));
    return { key, chance: chanceAtLeast(forecast, key) };
  });
  const p85Key = bars.reduce((best, bar) => (bar.key <= p85 + 1e-9 ? bar.key : best), bars[0].key);
  const showInsight = forecast.naive.chance < 0.75;

  return (
    <>
      <div className={styles.summary}>
        <p className="label">85% likely to finish at least</p>
        <p className={styles.heroValue}>
          {formatAmount(p85)} <span>{p85 === 1 ? "item" : "items"}</span>
        </p>
        <p className={styles.heroSub}>
          {dateText && <>by {dateText} · </>}
          {weeksText(forecast.weeks)} · {TRIALS.toLocaleString("en-US")} simulated futures
        </p>
      </div>

      <ChanceChart
        title="Chance of finishing at least…"
        bars={bars}
        emphasisUpTo={p85Key}
        markers={[{ key: p85Key, text: `85% · ${formatAmount(p85)}`, strong: false }]}
        tickLabel={(key) => formatAmount(key)}
        axisLabel="Items finished"
        tooltip={(bar) => ({ value: formatPercent(bar.chance), text: `chance of at least ${itemsText(bar.key)}` })}
        ariaLabel={`Chance of finishing at least each number of items in ${weeksText(forecast.weeks)}: 85% for ${itemsText(p85)}.`}
      />

      <table className={styles.ladder}>
        <caption className="label">How confident do you need to be?</caption>
        <thead>
          <tr>
            <th scope="col">Confidence</th>
            <th scope="col">Finish at least</th>
          </tr>
        </thead>
        <tbody>
          {forecast.percentiles.map(({ level, items }) => (
            <tr key={level}>
              <th scope="row">
                {level}%{level === 50 && <span className={styles.ladderNote}> · a coin toss</span>}
                {level === 85 && <span className={styles.ladderNote}> · commit to this</span>}
              </th>
              <td>{itemsText(items)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {showInsight && (
        <p className={styles.insight}>
          Your average week ({formatAmount(history.mean)}) times {weeksText(forecast.weeks)} is{" "}
          <strong>{itemsText(forecast.naive.items)}</strong>, a total reached in only{" "}
          <strong>{formatPercent(forecast.naive.chance)}</strong> of simulated futures. Commit to the 85% figure and treat
          anything above it as a bonus.
        </p>
      )}
    </>
  );
}

/** Rounds a raw bin width up to 1, 2 or 5 times a power of ten. */
function stepFor(raw: number) {
  if (!(raw > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const ratio = raw / power;
  return (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * power;
}

/* Charts ---------------------------------------------------------------------------------- */

type Bar = { key: number; chance: number };

/** Bar with a 4px rounded top, anchored to the baseline. */
function barPath(x: number, y: number, width: number, base: number) {
  const height = base - y;
  if (height <= 0 || width <= 0) return "";
  const r = Math.min(4, width / 2, height);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${base}Z`;
}

function ChanceChart({
  title,
  bars,
  emphasisUpTo,
  markers,
  tickLabel,
  axisLabel,
  tooltip,
  ariaLabel,
}: {
  title: string;
  bars: Bar[];
  emphasisUpTo: number;
  markers: { key: number; text: string; strong: boolean }[];
  tickLabel: (key: number) => string;
  axisLabel: string;
  tooltip: (bar: Bar) => { value: string; text: string };
  ariaLabel: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>(360);
  const [hover, setHover] = useState<number | null>(null);

  const height = 228;
  const margin = { top: 40, right: 6, bottom: 44, left: 38 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const base = margin.top + plotHeight;
  const slot = plotWidth / bars.length;
  const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0;
  const step = bars.length > 1 ? bars[1].key - bars[0].key : 1;

  const indexOf = (key: number) => Math.round((key - bars[0].key) / step);
  const center = (key: number) => margin.left + (indexOf(key) + 0.5) * slot;
  const y = (chance: number) => base - chance * plotHeight;

  const firstKey = bars[0].key;
  const lastKey = bars[bars.length - 1].key;
  const ticks = niceTicks(firstKey, lastKey, width < 340 ? 4 : 7).filter(
    (tick) => tick >= firstKey - 1e-9 && tick <= lastKey + 1e-9 && Math.abs(indexOf(tick) * step + firstKey - tick) < 1e-6,
  );

  // With two markers, the later one's label sits to its right and the earlier one's to its left.
  const labels = markers.map((marker) => {
    const other = markers.find((item) => item !== marker);
    const prefer = other && marker.key >= other.key ? "start" : "end";
    return placeLabel(center(marker.key), marker.text, prefer, width);
  });
  if (labels.length > 1) separate(labels[0], labels[1]);

  const onPointer = (event: ReactPointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * bars.length);
    setHover(Math.min(bars.length - 1, Math.max(0, index)));
  };

  const hovered = hover !== null ? bars[hover] : null;
  const tip = hovered ? tooltip(hovered) : null;
  const tipWidth = 178;
  const tipLeft = hovered ? Math.min(Math.max(center(hovered.key) - tipWidth / 2, 0), Math.max(0, width - tipWidth)) : 0;

  return (
    <figure className={styles.chart}>
      <figcaption className={styles.chartTitle}>{title}</figcaption>
      <div ref={ref} className={styles.chartBox}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel}>
          {[0, 0.5, 0.85, 1].map((level) => (
            <g key={level}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y(level)}
                y2={y(level)}
                className={level === 0 ? styles.axis : level === 0.85 ? styles.gridStrong : styles.grid}
              />
              <text x={margin.left - 8} y={y(level) + 4} textAnchor="end" className={styles.tick}>
                {level === 0 ? "0" : `${Math.round(level * 100)}%`}
              </text>
            </g>
          ))}

          {bars.map((bar, index) => (
            <path
              key={bar.key}
              d={barPath(margin.left + index * slot + gap / 2, y(bar.chance), slot - gap, base)}
              className={
                hover === index ? styles.barHover : bar.key <= emphasisUpTo + 1e-9 ? styles.barStrong : styles.barSoft
              }
            />
          ))}

          {ticks.map((tick) => (
            <text key={tick} x={center(tick)} y={base + 18} textAnchor="middle" className={styles.tick}>
              {tickLabel(tick)}
            </text>
          ))}
          <text x={margin.left + plotWidth / 2} y={height - 4} textAnchor="middle" className={styles.axisLabel}>
            {axisLabel}
          </text>

          {markers.map((marker, index) => (
            <g key={marker.text}>
              <line
                x1={center(marker.key)}
                x2={center(marker.key)}
                y1={margin.top - 12}
                y2={base}
                className={marker.strong ? styles.markerStrongLine : styles.markerLine}
              />
              <text
                x={labels[index].x}
                y={14 + labels[index].row * 16}
                textAnchor={labels[index].anchor}
                className={marker.strong ? `${styles.markerText} ${styles.markerStrong}` : styles.markerText}
              >
                {marker.text}
              </text>
            </g>
          ))}

          <rect
            x={margin.left}
            y={margin.top - 12}
            width={plotWidth}
            height={base - margin.top + 12}
            className={styles.hitArea}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {tip && (
          <div className={styles.tooltip} style={{ left: tipLeft, width: tipWidth }} aria-hidden="true">
            <strong>{tip.value}</strong>
            <span>{tip.text}</span>
          </div>
        )}
      </div>
    </figure>
  );
}

function HistoryChart({ values, mean }: { values: number[]; mean: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(320);
  const [hover, setHover] = useState<number | null>(null);
  const height = 64;
  const top = 6;
  const max = Math.max(...values, 1);
  const slot = width / values.length;
  const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0;
  const y = (value: number) => height - (value / max) * (height - top);

  const onPointer = (event: ReactPointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * values.length);
    setHover(Math.min(values.length - 1, Math.max(0, index)));
  };

  const tipWidth = 120;
  const tipLeft = hover !== null ? Math.min(Math.max((hover + 0.5) * slot - tipWidth / 2, 0), Math.max(0, width - tipWidth)) : 0;

  return (
    <div ref={ref} className={styles.history}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Weekly throughput, oldest first: ${values.map((value) => formatAmount(value)).join(", ")}.`}
      >
        {values.map((value, index) => (
          <path
            key={index}
            d={barPath(index * slot + gap / 2, value === 0 ? height - 1.5 : y(value), slot - gap, height)}
            className={hover === index ? styles.barHover : value === 0 ? styles.barZero : styles.historyBar}
          />
        ))}
        <line x1={0} x2={width} y1={y(mean)} y2={y(mean)} className={styles.meanLine} />
        <rect
          x={0}
          y={0}
          width={width}
          height={height}
          className={styles.hitArea}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hover !== null && (
        <div className={`${styles.tooltip} ${styles.historyTip}`} style={{ left: tipLeft, width: tipWidth }} aria-hidden="true">
          <strong>{itemsText(values[hover])}</strong>
          <span>week {hover + 1}</span>
        </div>
      )}
    </div>
  );
}
