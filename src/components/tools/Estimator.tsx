"use client";

import { useState, type PointerEvent as ReactPointerEvent } from "react";

import { Download, Plus, Trash } from "@/components/Icons";
import { getTool } from "@/content/tools";
import { trackEvent } from "@/lib/analytics";
import { downloadCsv } from "@/lib/csv";
import { createPersistentStore, is, newId, usePersistentStore } from "@/lib/persistentStore";
import {
  chanceWithin,
  evaluateProject,
  evaluateTask,
  formatAmount,
  formatPercent,
  normalDensity,
  parseNumber,
  type ProjectResult,
  type TaskResult,
} from "@/lib/pert";
import { niceTicks, useElementWidth } from "@/lib/useElementWidth";
import styles from "./Estimator.module.css";
import ui from "./ToolUI.module.css";

const TOOL = getTool("three-point-estimator").analyticsId;

const units = ["hours", "days", "weeks"] as const;
type Unit = (typeof units)[number];

type Task = { id: string; name: string; o: string; m: string; p: string };
type State = { source: "example" | "user"; unit: Unit; deadline: string; tasks: Task[] };

const fields = [
  { key: "o", label: "Optimistic", short: "Best" },
  { key: "m", label: "Most likely", short: "Likely" },
  { key: "p", label: "Pessimistic", short: "Worst" },
] as const;

const example: State = {
  source: "example",
  unit: "days",
  deadline: "45",
  tasks: [
    { id: "ex-1", name: "Discovery and requirements", o: "3", m: "5", p: "9" },
    { id: "ex-2", name: "UX and visual design", o: "4", m: "6", p: "11" },
    { id: "ex-3", name: "Backend and APIs", o: "8", m: "12", p: "22" },
    { id: "ex-4", name: "Frontend build", o: "6", m: "10", p: "18" },
    { id: "ex-5", name: "Testing and fixes", o: "3", m: "5", p: "10" },
    { id: "ex-6", name: "Launch and handover", o: "1", m: "2", p: "4" },
  ],
};

const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 200) : "");

function parseSaved(saved: unknown): State | null {
  if (!is.record(saved) || !Array.isArray(saved.tasks)) return null;
  return {
    source: saved.source === "example" ? "example" : "user",
    unit: is.oneOf(units, saved.unit) ? saved.unit : "days",
    deadline: text(saved.deadline),
    tasks: saved.tasks
      .filter(is.record)
      .slice(0, 200)
      .map((task, index) => ({
        id: is.string(task.id) && task.id ? task.id : `saved-${index}`,
        name: text(task.name),
        o: text(task.o),
        m: text(task.m),
        p: text(task.p),
      })),
  };
}

const store = createPersistentStore("aishwaryashukla.tools.three-point-estimator.v1", example, parseSaved);

// Report the first edit of each visit only, so analytics counts people, not keystrokes.
let reportedUse = false;
function reportUse() {
  if (reportedUse) return;
  reportedUse = true;
  trackEvent("pm_tool_use", { tool: TOOL });
}

function withUnit(value: number, unit: Unit) {
  const amount = formatAmount(value);
  return `${amount} ${amount === "1" ? unit.slice(0, -1) : unit}`;
}

function focusLater(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export default function Estimator() {
  const state = usePersistentStore(store);
  const { unit } = state;
  const results = state.tasks.map(evaluateTask);
  const project = evaluateProject(results);
  const deadline = parseNumber(state.deadline);
  const maxPessimistic = Math.max(0, ...results.map((result) => (result.status === "ok" ? result.p : 0)));

  const edit = (change: (current: State) => State) => {
    reportUse();
    store.set((current) => ({ ...change(current), source: "user" }));
  };

  const setTask = (id: string, key: keyof Omit<Task, "id">, value: string) =>
    edit((current) => ({
      ...current,
      tasks: current.tasks.map((task) => (task.id === id ? { ...task, [key]: value } : task)),
    }));

  const addTask = () => {
    const id = newId();
    edit((current) => ({ ...current, tasks: [...current.tasks, { id, name: "", o: "", m: "", p: "" }] }));
    focusLater(`task-${id}-name`);
  };

  const removeTask = (id: string) =>
    edit((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== id) }));

  const loadExample = () => {
    store.set(example);
    trackEvent("pm_tool_example", { tool: TOOL });
  };

  const startBlank = () => {
    const id = newId();
    store.set({ source: "user", unit, deadline: "", tasks: [{ id, name: "", o: "", m: "", p: "" }] });
    trackEvent("pm_tool_clear", { tool: TOOL });
    focusLater(`task-${id}-name`);
  };

  const exportCsv = () => {
    const round = (value: number) => Number(value.toFixed(2));
    const rows: (string | number)[][] = [
      ["Three-point (PERT) estimate", `Units: ${unit}`],
      [],
      ["Task", "Optimistic", "Most likely", "Pessimistic", "Expected (PERT)", "Standard deviation"],
    ];
    state.tasks.forEach((task, index) => {
      const result = results[index];
      if (result.status === "empty" && !task.name.trim()) return;
      rows.push([
        task.name.trim() || `Task ${index + 1}`,
        task.o,
        task.m,
        task.p,
        result.status === "ok" ? round(result.expected) : "",
        result.status === "ok" ? round(result.sd) : "",
      ]);
    });
    if (project) {
      rows.push([], ["Expected total", round(project.expected)], ["Standard deviation", round(project.sd)]);
      project.percentiles.forEach(({ level, value }) => rows.push([`${level}% confidence`, round(value)]));
      if (deadline !== null && !Number.isNaN(deadline)) {
        rows.push([`Chance of finishing within ${deadline}`, formatPercent(chanceWithin(project, deadline))]);
      }
    }
    rows.push([], ["Made with the free three-point estimator at aishwaryashukla.info/tools/three-point-estimator"]);
    downloadCsv("three-point-estimate.csv", rows);
    trackEvent("pm_tool_export", { tool: TOOL, format: "csv" });
  };

  return (
    <div className={styles.tool}>
      <div className={ui.toolbar}>
        <fieldset className={ui.segmented}>
          <legend>Units</legend>
          {units.map((option) => (
            <label key={option} className={ui.segment}>
              <input
                type="radio"
                name="estimator-unit"
                value={option}
                checked={unit === option}
                onChange={() => edit((current) => ({ ...current, unit: option }))}
              />
              <span>{option[0].toUpperCase() + option.slice(1)}</span>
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
          <button
            type="button"
            className={`btn btn-primary ${ui.btnSm}`}
            onClick={exportCsv}
            disabled={!project}
          >
            Export CSV
            <Download />
          </button>
        </div>
      </div>

      {state.source === "example" && (
        <p className={ui.notice}>
          <span className={ui.noticeDot} aria-hidden="true" />
          This is an example: a small web product, estimated in days. Change anything to make it yours, or{" "}
          <button type="button" className={ui.textButton} onClick={startBlank}>
            start blank
          </button>
        </p>
      )}

      <div className={styles.layout}>
        <div className={`${ui.panel} ${styles.tasks}`}>
          <div className={ui.panelHead}>
            <h2 className={ui.panelTitle}>Tasks</h2>
            <p className={ui.hint}>Estimate each task three ways, in {unit}.</p>
          </div>

          <div className={styles.tableWrap}>
            <div className={`${styles.head} ${ui.columnHead}`} aria-hidden="true">
              <span className={styles.idxCell}>#</span>
              <span className={styles.nameCell}>Task</span>
              {fields.map((field) => (
                <span key={field.key} className={`${styles[`${field.key}Cell`]} ${styles.numHead}`}>
                  {field.short}
                </span>
              ))}
              <span className={`${styles.expCell} ${styles.numHead}`}>Expected</span>
              <span className={styles.rangeCell}>Range</span>
            </div>

            {state.tasks.length === 0 ? (
              <p className={ui.empty}>No tasks yet. Add one to start estimating.</p>
            ) : (
              <ol className={styles.rows}>
                {state.tasks.map((task, index) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    index={index}
                    result={results[index]}
                    max={maxPessimistic}
                    onChange={(key, value) => setTask(task.id, key, value)}
                    onRemove={() => removeTask(task.id)}
                  />
                ))}
              </ol>
            )}

            <div className={styles.addRow}>
              <button type="button" className={ui.addButton} onClick={addTask}>
                <Plus />
                Add task
              </button>
            </div>
          </div>

          <p className={`${ui.hint} ${styles.legend}`}>
            <span className={styles.legendRange} aria-hidden="true" /> Best to worst case
            <span className={styles.legendLikely} aria-hidden="true" /> Most likely
            <span className={styles.legendExpected} aria-hidden="true" /> Expected
          </p>
        </div>

        <div className={`${ui.panel} ${styles.results}`}>
          {project ? (
            <Results
              project={project}
              unit={unit}
              deadline={deadline}
              rawDeadline={state.deadline}
              onDeadline={(value) => edit((current) => ({ ...current, deadline: value }))}
            />
          ) : (
            <p className={ui.empty}>
              Add a task with all three estimates to see the expected total, the confidence range and your odds of
              hitting a deadline.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function TaskRow({
  task,
  index,
  result,
  max,
  onChange,
  onRemove,
}: {
  task: Task;
  index: number;
  result: TaskResult;
  max: number;
  onChange: (key: keyof Omit<Task, "id">, value: string) => void;
  onRemove: () => void;
}) {
  const number = index + 1;
  // Hold errors back while the row is being typed into, so half-entered numbers don't flash red.
  const [editing, setEditing] = useState(false);
  const invalid = result.status === "invalid" && !editing;
  const errorId = `task-${task.id}-error`;

  return (
    <li
      className={styles.row}
      onFocus={() => setEditing(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
      }}
    >
      <span className={`${styles.idxCell} ${styles.index}`} aria-hidden="true">
        {String(number).padStart(2, "0")}
      </span>

      <div className={styles.nameCell}>
        <label htmlFor={`task-${task.id}-name`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Task {number}
        </label>
        <input
          id={`task-${task.id}-name`}
          className={ui.input}
          type="text"
          autoComplete="off"
          maxLength={120}
          placeholder={`Task ${number}`}
          value={task.name}
          onChange={(event) => onChange("name", event.target.value)}
        />
      </div>

      {fields.map((field) => (
        <div key={field.key} className={styles[`${field.key}Cell`]}>
          <label htmlFor={`task-${task.id}-${field.key}`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
            {field.label}
            <span className={ui.sr}>, task {number}</span>
          </label>
          <input
            id={`task-${task.id}-${field.key}`}
            className={`${ui.input} ${ui.number}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            value={task[field.key]}
            onChange={(event) => onChange(field.key, event.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
          />
        </div>
      ))}

      <div className={`${styles.expCell} ${styles.expected}`}>
        <span className={`${ui.fieldLabel} ${styles.cellLabel}`}>Expected</span>
        {result.status === "ok" ? (
          <span>
            <strong>{formatAmount(result.expected)}</strong>
            <span className={styles.sd}> ±{formatAmount(result.sd)}</span>
          </span>
        ) : (
          <span className={styles.dash}>–</span>
        )}
      </div>

      <div className={styles.rangeCell} aria-hidden="true">
        {result.status === "ok" && max > 0 && (
          <span className={styles.range}>
            <span
              className={styles.rangeSpan}
              style={{ left: `${(result.o / max) * 100}%`, width: `${((result.p - result.o) / max) * 100}%` }}
            />
            <span className={styles.rangeExpected} style={{ left: `${(result.expected / max) * 100}%` }} />
            <span className={styles.rangeLikely} style={{ left: `${(result.m / max) * 100}%` }} />
          </span>
        )}
      </div>

      <button
        type="button"
        className={`${ui.iconButton} ${styles.remove}`}
        onClick={onRemove}
        aria-label={`Remove ${task.name.trim() || `task ${number}`}`}
        title="Remove task"
      >
        <Trash />
      </button>

      {invalid && result.status === "invalid" && (
        <p id={errorId} className={`${ui.error} ${styles.rowError}`}>
          {result.message}
        </p>
      )}
    </li>
  );
}

function Results({
  project,
  unit,
  deadline,
  rawDeadline,
  onDeadline,
}: {
  project: ProjectResult;
  unit: Unit;
  deadline: number | null;
  rawDeadline: string;
  onDeadline: (value: string) => void;
}) {
  const validDeadline = deadline !== null && !Number.isNaN(deadline) && deadline >= 0 ? deadline : null;
  const chance = validDeadline !== null ? chanceWithin(project, validDeadline) : null;
  const likelyChance = chanceWithin(project, project.likely);
  const showInsight = project.sd > 0 && project.expected - project.likely > 0.05;

  return (
    <>
      <div className={styles.summary}>
        <p className="label">Expected total</p>
        <p className={styles.heroValue}>
          {formatAmount(project.expected)} <span>{project.expected === 1 ? unit.slice(0, -1) : unit}</span>
        </p>
        <p className={styles.heroSub}>
          ±{withUnit(project.sd, unit)} standard deviation · {project.count} {project.count === 1 ? "task" : "tasks"}
        </p>
      </div>

      <BellCurve project={project} deadline={validDeadline} unit={unit} />

      <table className={styles.ladder}>
        <caption className="label">How confident do you need to be?</caption>
        <thead>
          <tr>
            <th scope="col">Confidence</th>
            <th scope="col">Finish within</th>
          </tr>
        </thead>
        <tbody>
          {project.percentiles.map(({ level, value }) => (
            <tr key={level}>
              <th scope="row">
                {level}%{level === 50 && <span className={styles.ladderNote}> · plan to this</span>}
                {level === 90 && <span className={styles.ladderNote}> · commit to this</span>}
              </th>
              <td>{withUnit(value, unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={styles.deadline}>
        <label htmlFor="estimator-deadline" className={ui.fieldLabel}>
          Your deadline
        </label>
        <div className={styles.deadlineRow}>
          <input
            id="estimator-deadline"
            className={`${ui.input} ${ui.number}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            placeholder={formatAmount(project.percentiles[2].value)}
            value={rawDeadline}
            onChange={(event) => onDeadline(event.target.value)}
            aria-invalid={deadline !== null && validDeadline === null ? true : undefined}
            aria-describedby="estimator-deadline-result"
          />
          <span className={styles.deadlineUnit}>{unit}</span>
        </div>
        <div id="estimator-deadline-result" className={styles.deadlineResult} aria-live="polite">
          {chance !== null && validDeadline !== null ? (
            <>
              <p className={styles.chance}>
                <strong>{formatPercent(chance)}</strong> chance of finishing within {withUnit(validDeadline, unit)}
              </p>
              <span className={styles.meter} aria-hidden="true">
                <span style={{ width: `${chance * 100}%` }} />
              </span>
            </>
          ) : deadline !== null ? (
            <p className={ui.error}>Enter the deadline as a number of {unit}.</p>
          ) : (
            <p className={ui.hint}>Enter a deadline to see your odds of hitting it.</p>
          )}
        </div>
      </div>

      {showInsight && (
        <p className={styles.insight}>
          Adding up only the most likely estimates gives <strong>{withUnit(project.likely, unit)}</strong>: a plan with
          a <strong>{formatPercent(likelyChance)}</strong> chance of holding. That gap is why single-number plans run
          late.
        </p>
      )}
    </>
  );
}

type Label = { x: number; anchor: "start" | "end"; text: string; row: number };

/** Places a marker label beside its line, flipping sides if it would run off the chart. */
function placeLabel(x: number, text: string, prefer: "start" | "end", width: number): Label {
  const estimate = text.length * 6.4 + 6;
  let anchor = prefer;
  if (anchor === "end" && x - estimate < 0) anchor = "start";
  if (anchor === "start" && x + estimate > width) anchor = "end";
  return { x: anchor === "start" ? x + 6 : x - 6, anchor, text, row: 0 };
}

function labelBox(label: Label) {
  const estimate = label.text.length * 6.4;
  return label.anchor === "start" ? [label.x, label.x + estimate] : [label.x - estimate, label.x];
}

function BellCurve({ project, deadline, unit }: { project: ProjectResult; deadline: number | null; unit: Unit }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(360);
  const [hover, setHover] = useState<number | null>(null);
  const { expected: mean, sd } = project;

  const height = 196;
  const margin = { top: 44, right: 10, bottom: 28, left: 10 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const base = margin.top + plotHeight;

  if (sd === 0) {
    return (
      <div ref={ref} className={styles.chartFlat}>
        Every task has the same best, likely and worst case, so there is no spread to chart.
      </div>
    );
  }

  let lo = Math.max(0, mean - 3.5 * sd);
  let hi = mean + 3.5 * sd;
  const deadlineOnChart = deadline !== null && Math.abs(deadline - mean) <= 6 * sd;
  if (deadline !== null && deadlineOnChart) {
    lo = Math.max(0, Math.min(lo, deadline - 0.5 * sd));
    hi = Math.max(hi, deadline + 0.5 * sd);
  }

  const x = (value: number) => margin.left + ((value - lo) / (hi - lo)) * plotWidth;
  const peak = normalDensity(mean, mean, sd);
  const y = (value: number) => base - (normalDensity(value, mean, sd) / peak) * plotHeight;
  const samples = Array.from({ length: 121 }, (_, i) => lo + (i / 120) * (hi - lo));
  const curve = samples.map((value, i) => `${i ? "L" : "M"}${x(value).toFixed(1)},${y(value).toFixed(1)}`).join("");
  const area = `${curve}L${x(hi).toFixed(1)},${base}L${x(lo).toFixed(1)},${base}Z`;

  let within: string | null = null;
  if (deadline !== null && deadline > lo) {
    const end = Math.min(deadline, hi);
    const points = [...samples.filter((value) => value < end), end];
    within = `M${x(lo).toFixed(1)},${base}${points.map((value) => `L${x(value).toFixed(1)},${y(value).toFixed(1)}`).join("")}L${x(end).toFixed(1)},${base}Z`;
  }

  const ticks = niceTicks(lo, hi, width < 340 ? 4 : 6).filter((tick) => tick >= lo && tick <= hi);

  // Marker labels: "Expected" and "Deadline" lean away from each other.
  const deadlineRight = deadline !== null && deadline >= mean;
  const expectedLabel = placeLabel(x(mean), `Expected ${formatAmount(mean)}`, deadlineRight ? "end" : "start", width);
  const deadlineLabel =
    deadline !== null && deadlineOnChart
      ? placeLabel(x(deadline), `Deadline ${formatAmount(deadline)}`, deadlineRight ? "start" : "end", width)
      : null;
  if (deadlineLabel) {
    const [a1, a2] = labelBox(expectedLabel);
    const [b1, b2] = labelBox(deadlineLabel);
    if (a1 < b2 + 4 && b1 < a2 + 4) deadlineLabel.row = 1;
  }

  const onPointer = (event: ReactPointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setHover(lo + ratio * (hi - lo));
  };

  const hoverChance = hover !== null ? chanceWithin(project, hover) : null;
  const tooltipLeft = hover !== null ? Math.min(Math.max(x(hover) - 78, 0), Math.max(0, width - 156)) : 0;

  return (
    <div ref={ref} className={styles.chart}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Probability curve for the total: expected ${withUnit(mean, unit)}, 90% likely within ${withUnit(project.percentiles[2].value, unit)}.`}
      >
        <path d={area} className={styles.curveArea} />
        {within && <path d={within} className={styles.curveWithin} />}
        <line x1={margin.left} x2={width - margin.right} y1={base} y2={base} className={styles.axis} />
        {ticks.map((tick) => (
          <text key={tick} x={x(tick)} y={base + 18} textAnchor="middle" className={styles.tick}>
            {formatAmount(tick)}
          </text>
        ))}

        <line x1={x(mean)} x2={x(mean)} y1={margin.top - 10} y2={base} className={styles.expectedLine} />
        <text x={expectedLabel.x} y={14} textAnchor={expectedLabel.anchor} className={styles.markerText}>
          {expectedLabel.text}
        </text>

        {deadline !== null && deadlineLabel && (
          <>
            <line
              x1={x(deadline)}
              x2={x(deadline)}
              y1={margin.top - 10}
              y2={base}
              className={styles.deadlineLine}
            />
            <text
              x={deadlineLabel.x}
              y={14 + deadlineLabel.row * 16}
              textAnchor={deadlineLabel.anchor}
              className={`${styles.markerText} ${styles.markerStrong}`}
            >
              {deadlineLabel.text}
            </text>
          </>
        )}

        <path d={curve} className={styles.curveLine} />

        {hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={margin.top - 10} y2={base} className={styles.crosshair} />
            <circle cx={x(hover)} cy={y(hover)} r={4.5} className={styles.crosshairDot} />
          </>
        )}

        <rect
          x={margin.left}
          y={0}
          width={plotWidth}
          height={base}
          className={styles.hitArea}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
        />
      </svg>

      {hover !== null && hoverChance !== null && (
        <div className={styles.tooltip} style={{ left: tooltipLeft }} aria-hidden="true">
          <strong>{formatPercent(hoverChance)}</strong>
          <span>within {withUnit(hover, unit)}</span>
        </div>
      )}
    </div>
  );
}
