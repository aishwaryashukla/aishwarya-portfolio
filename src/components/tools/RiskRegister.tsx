"use client";

import { useState } from "react";

import { Download, Plus, Trash } from "@/components/Icons";
import { getTool } from "@/content/tools";
import { trackEvent } from "@/lib/analytics";
import { downloadCsv } from "@/lib/csv";
import { createPersistentStore, is, newId, usePersistentStore } from "@/lib/persistentStore";
import {
  impactLabel,
  impactScale,
  probabilityLabel,
  probabilityScale,
  rating,
  ratings,
  responses,
  scaleValues,
  type Response,
} from "@/lib/risk";
import styles from "./RiskRegister.module.css";
import ui from "./ToolUI.module.css";

const TOOL = getTool("risk-register").analyticsId;

type Status = "open" | "closed";
type Risk = {
  id: string;
  number: number;
  title: string;
  probability: number;
  impact: number;
  owner: string;
  response: Response;
  action: string;
  status: Status;
};
type State = { source: "example" | "user"; nextNumber: number; risks: Risk[] };
type Cell = { probability: number; impact: number };
/** A heat map square, plus the risks that were in it when it was selected. */
type Filter = Cell & { ids: string[] };

const responseValues = responses.map((item) => item.value);

function risk(number: number, fields: Omit<Risk, "id" | "number" | "status"> & { status?: Status }): Risk {
  return { id: `ex-${number}`, number, status: "open", ...fields };
}

const example: State = {
  source: "example",
  nextNumber: 9,
  risks: [
    risk(1, {
      title: "Key engineer leaves mid-project, taking undocumented knowledge",
      probability: 2,
      impact: 4,
      owner: "Delivery lead",
      response: "Mitigate",
      action: "Pair on critical modules and document decisions as we go",
    }),
    risk(2, {
      title: "Data vendor delivers its API late",
      probability: 4,
      impact: 4,
      owner: "Vendor manager",
      response: "Mitigate",
      action: "Agree a sandbox date in the contract; build against a mock API meanwhile",
    }),
    risk(3, {
      title: "Requirements change after design sign-off",
      probability: 4,
      impact: 3,
      owner: "Product owner",
      response: "Mitigate",
      action: "Fortnightly demos; changes go through a short impact review",
    }),
    risk(4, {
      title: "Security review finds issues just before launch",
      probability: 3,
      impact: 5,
      owner: "Tech lead",
      response: "Avoid",
      action: "Book the review at the midpoint, not the end; threat-model in week 2",
    }),
    risk(5, {
      title: "Legacy data migration fails reconciliation",
      probability: 4,
      impact: 5,
      owner: "",
      response: "Mitigate",
      action: "",
    }),
    risk(6, {
      title: "Cloud running costs exceed the budget",
      probability: 2,
      impact: 3,
      owner: "Engineering manager",
      response: "Mitigate",
      action: "Set budget alerts; load-test with realistic volumes",
    }),
    risk(7, {
      title: "Office move disrupts the team for a week",
      probability: 2,
      impact: 1,
      owner: "Delivery lead",
      response: "Accept",
      action: "Plan the move week as a planning and documentation sprint",
    }),
    risk(8, {
      title: "Test environment not ready for sprint 3",
      probability: 3,
      impact: 3,
      owner: "Platform team",
      response: "Mitigate",
      action: "Resolved: environment provisioned in week 4",
      status: "closed",
    }),
  ],
};

const text = (value: unknown, max = 300) => (typeof value === "string" ? value.slice(0, max) : "");
const level = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5 ? value : 3;

function parseSaved(saved: unknown): State | null {
  if (!is.record(saved) || !Array.isArray(saved.risks)) return null;
  const risks = saved.risks
    .filter(is.record)
    .slice(0, 200)
    .map(
      (item, index): Risk => ({
        id: is.string(item.id) && item.id ? item.id : `saved-${index}`,
        number: typeof item.number === "number" && item.number > 0 ? Math.floor(item.number) : index + 1,
        title: text(item.title),
        probability: level(item.probability),
        impact: level(item.impact),
        owner: text(item.owner, 80),
        response: is.oneOf(responseValues, item.response) ? item.response : "Mitigate",
        action: text(item.action),
        status: item.status === "closed" ? "closed" : "open",
      }),
    );
  const highest = risks.reduce((max, item) => Math.max(max, item.number), 0);
  const nextNumber = typeof saved.nextNumber === "number" ? Math.max(saved.nextNumber, highest + 1) : highest + 1;
  return { source: saved.source === "example" ? "example" : "user", nextNumber, risks };
}

const store = createPersistentStore("aishwaryashukla.tools.risk-register.v1", example, parseSaved);

let reportedUse = false;
function reportUse() {
  if (reportedUse) return;
  reportedUse = true;
  trackEvent("pm_tool_use", { tool: TOOL });
}

function focusLater(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

const score = (item: Risk) => item.probability * item.impact;
const byScore = (a: Risk, b: Risk) => score(b) - score(a) || a.number - b.number;
const sameCell = (item: Risk, cell: Cell | null) =>
  cell !== null && item.probability === cell.probability && item.impact === cell.impact;
const cellName = (cell: Cell) => `${probabilityLabel(cell.probability)} × ${impactLabel(cell.impact)}`;

export default function RiskRegister() {
  const state = usePersistentStore(store);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [hoverCell, setHoverCell] = useState<Cell | null>(null);
  const [activeRisk, setActiveRisk] = useState<string | null>(null);

  const open = state.risks.filter((item) => item.status === "open");
  const closedCount = state.risks.length - open.length;
  // Rows stay listed while they're re-scored, even if that moves them out of the selected square.
  const visible = filter
    ? state.risks.filter((item) => filter.ids.includes(item.id) || sameCell(item, filter))
    : state.risks;
  const counts = ratings.map((item) => ({ ...item, count: open.filter((r) => rating(score(r)).key === item.key).length }));
  const top = [...open].sort(byScore).slice(0, 3);
  const noOwner = open.filter((item) => item.title.trim() && !item.owner.trim()).length;
  const noAction = open.filter((item) => item.title.trim() && score(item) >= 10 && !item.action.trim()).length;

  const edit = (change: (current: State) => State) => {
    reportUse();
    store.set((current) => ({ ...change(current), source: "user" }));
  };

  const setRisk = <K extends keyof Risk>(id: string, key: K, value: Risk[K]) =>
    edit((current) => ({
      ...current,
      risks: current.risks.map((item) => (item.id === id ? { ...item, [key]: value } : item)),
    }));

  const addRisk = () => {
    const id = newId();
    edit((current) => ({
      ...current,
      nextNumber: current.nextNumber + 1,
      risks: [
        ...current.risks,
        {
          id,
          number: current.nextNumber,
          title: "",
          probability: filter?.probability ?? 3,
          impact: filter?.impact ?? 3,
          owner: "",
          response: "Mitigate",
          action: "",
          status: "open",
        },
      ],
    }));
    focusLater(`risk-${id}-title`);
  };

  const removeRisk = (id: string) =>
    edit((current) => ({ ...current, risks: current.risks.filter((item) => item.id !== id) }));

  const rankByScore = () =>
    edit((current) => ({
      ...current,
      risks: [
        ...current.risks.filter((item) => item.status === "open").sort(byScore),
        ...current.risks.filter((item) => item.status === "closed").sort(byScore),
      ],
    }));

  const loadExample = () => {
    store.set(example);
    setFilter(null);
    trackEvent("pm_tool_example", { tool: TOOL });
  };

  const startBlank = () => {
    const id = newId();
    store.set({
      source: "user",
      nextNumber: 2,
      risks: [
        {
          id,
          number: 1,
          title: "",
          probability: 3,
          impact: 3,
          owner: "",
          response: "Mitigate",
          action: "",
          status: "open",
        },
      ],
    });
    setFilter(null);
    trackEvent("pm_tool_clear", { tool: TOOL });
    focusLater(`risk-${id}-title`);
  };

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      [
        "ID",
        "Risk",
        "Probability (1-5)",
        "Probability",
        "Impact (1-5)",
        "Impact",
        "Score",
        "Rating",
        "Response",
        "Action",
        "Owner",
        "Status",
      ],
      ...state.risks
        .filter((item) => item.title.trim())
        .map((item) => [
          `R${item.number}`,
          item.title.trim(),
          item.probability,
          probabilityLabel(item.probability),
          item.impact,
          impactLabel(item.impact),
          score(item),
          rating(score(item)).label,
          item.response,
          item.action.trim(),
          item.owner.trim(),
          item.status === "open" ? "Open" : "Closed",
        ]),
      [],
      ["Made with the free risk register at aishwaryashukla.info/tools/risk-register"],
    ];
    downloadCsv("risk-register.csv", rows);
    trackEvent("pm_tool_export", { tool: TOOL, format: "csv" });
  };

  const focusRisk = (id: string) => {
    setFilter(null);
    focusLater(`risk-${id}-title`);
  };

  const readoutCell = hoverCell ?? filter;
  const readoutRisks = readoutCell ? open.filter((item) => sameCell(item, readoutCell)) : [];

  return (
    <div className={styles.tool}>
      <div className={ui.toolbar}>
        <p className={styles.counter}>
          <strong>{open.length}</strong> open {open.length === 1 ? "risk" : "risks"}
          {closedCount > 0 && <span> · {closedCount} closed</span>}
        </p>
        <div className={ui.actions}>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={loadExample}>
            Load example
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={startBlank}>
            Start blank
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={rankByScore}>
            Rank by score
          </button>
          <button
            type="button"
            className={`btn btn-primary ${ui.btnSm}`}
            onClick={exportCsv}
            disabled={!state.risks.some((item) => item.title.trim())}
          >
            Export CSV
            <Download />
          </button>
        </div>
      </div>

      {state.source === "example" && (
        <p className={ui.notice}>
          <span className={ui.noticeDot} aria-hidden="true" />
          This is an example register for a data platform project. Change anything to make it yours, or{" "}
          <button type="button" className={ui.textButton} onClick={startBlank}>
            start blank
          </button>
        </p>
      )}

      <div className={styles.top}>
        <div className={`${ui.panel} ${styles.mapPanel}`}>
          <div className={ui.panelHead}>
            <h2 className={ui.panelTitle}>Heat map</h2>
            <p className={ui.hint}>Open risks. Select a square to filter the register.</p>
          </div>

          <div className={styles.mapBody}>
            <p className={styles.axisY} aria-hidden="true">
              Probability
            </p>
            <table className={styles.heat}>
              <caption className={ui.sr}>
                Heat map of open risks by probability (rows, highest first) and impact (columns)
              </caption>
              {/* Column headings sit under the grid, like an x-axis (see .colHeads). */}
              <thead className={styles.colHeads}>
                <tr>
                  <td />
                  {impactScale.map((item) => (
                    <th key={item.value} scope="col">
                      <span className={styles.headNumber}>{item.value}</span>
                      <span className={styles.headLabel}>{item.label}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...scaleValues].reverse().map((probability) => (
                  <tr key={probability}>
                    <th scope="row" className={styles.rowHead}>
                      <span className={styles.headNumber}>{probability}</span>
                      <span className={styles.headLabel}>{probabilityLabel(probability)}</span>
                    </th>
                    {scaleValues.map((impact) => {
                      const cell = { probability, impact };
                      const cellRisks = open.filter((item) => sameCell(item, cell)).sort(byScore);
                      const cellRating = rating(probability * impact);
                      const selected = filter?.probability === probability && filter?.impact === impact;
                      const shown = cellRisks.length > 3 ? cellRisks.slice(0, 2) : cellRisks;
                      return (
                        <td key={impact} className={styles.cellWrap}>
                          <button
                            type="button"
                            className={styles.cell}
                            data-rating={cellRating.key}
                            aria-pressed={selected}
                            aria-label={`${cellName(cell)}: score ${probability * impact}, ${cellRating.label}. ${
                              cellRisks.length === 0
                                ? "No open risks."
                                : `${cellRisks.length} open: ${cellRisks.map((item) => `R${item.number}`).join(", ")}.`
                            }`}
                            onClick={() =>
                              setFilter(
                                selected
                                  ? null
                                  : { ...cell, ids: state.risks.filter((item) => sameCell(item, cell)).map((item) => item.id) },
                              )
                            }
                            onPointerEnter={() => setHoverCell(cell)}
                            onPointerLeave={() => setHoverCell(null)}
                            onFocus={() => setHoverCell(cell)}
                            onBlur={() => setHoverCell(null)}
                          >
                            <span className={styles.cellScore}>{probability * impact}</span>
                            <span className={styles.badges}>
                              {shown.map((item) => (
                                <span
                                  key={item.id}
                                  className={`${styles.badge} ${activeRisk === item.id ? styles.badgeActive : ""}`}
                                >
                                  R{item.number}
                                </span>
                              ))}
                              {cellRisks.length > shown.length && (
                                <span className={`${styles.badge} ${styles.badgeMore}`}>
                                  +{cellRisks.length - shown.length}
                                </span>
                              )}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={styles.axisX} aria-hidden="true">
              Impact
            </p>
          </div>

          <p className={styles.readout} aria-hidden="true">
            {readoutCell ? (
              <>
                <strong>{cellName(readoutCell)}</strong> · score {readoutCell.probability * readoutCell.impact},{" "}
                {rating(readoutCell.probability * readoutCell.impact).label.toLowerCase()} ·{" "}
                {readoutRisks.length === 0
                  ? "no open risks"
                  : readoutRisks.map((item) => `R${item.number} ${item.title.trim() || "(untitled)"}`).join("; ")}
              </>
            ) : (
              "Hover or select a square to see its risks."
            )}
          </p>

          <ul className={styles.legend} aria-label="Ratings">
            {ratings.map((item) => (
              <li key={item.key} data-rating={item.key}>
                <span className={styles.swatch} aria-hidden="true" />
                {item.label} <span>{item.range}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className={`${ui.panel} ${styles.summary}`}>
          <p className="label">Open risks by rating</p>
          <ul className={styles.tiles}>
            {[...counts].reverse().map((item) => (
              <li key={item.key} className={styles.tile} data-rating={item.key}>
                <span className={styles.tileLabel}>
                  <span className={styles.swatch} aria-hidden="true" />
                  {item.label}
                </span>
                <span className={styles.tileValue}>{item.count}</span>
              </li>
            ))}
          </ul>

          {(noOwner > 0 || noAction > 0) && (
            <div className={styles.attention}>
              <p className="label">Needs attention</p>
              <ul>
                {noOwner > 0 && (
                  <li>
                    {noOwner} open {noOwner === 1 ? "risk has" : "risks have"} no owner
                  </li>
                )}
                {noAction > 0 && (
                  <li>
                    {noAction} high or critical {noAction === 1 ? "risk has" : "risks have"} no action
                  </li>
                )}
              </ul>
            </div>
          )}

          {top.length > 0 && (
            <div className={styles.topRisks}>
              <p className="label">Top risks</p>
              <ol>
                {top.map((item) => {
                  const itemRating = rating(score(item));
                  return (
                    <li key={item.id}>
                      <button type="button" onClick={() => focusRisk(item.id)} className={styles.topRisk}>
                        <span className={styles.topId}>R{item.number}</span>
                        <span className={styles.topTitle}>{item.title.trim() || "Untitled risk"}</span>
                        <span className={styles.rating} data-rating={itemRating.key}>
                          <span className={styles.swatch} aria-hidden="true" />
                          {itemRating.label} {score(item)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      </div>

      <div className={`${ui.panel} ${styles.register}`}>
        <div className={ui.panelHead}>
          <h2 className={ui.panelTitle}>Register</h2>
          {filter ? (
            <p className={styles.filterNote} role="status">
              Showing {visible.length} of {state.risks.length}: {cellName(filter)}
              <button type="button" className={ui.textButton} onClick={() => setFilter(null)}>
                Show all
              </button>
            </p>
          ) : (
            <p className={ui.hint}>Write each risk as cause, event and effect. Give every one a single owner.</p>
          )}
        </div>

        <div className={styles.tableWrap}>
          <div className={`${styles.head} ${ui.columnHead}`} aria-hidden="true">
            <span className={styles.idArea}>ID</span>
            <span className={styles.titleArea}>Risk</span>
            <span className={styles.probArea}>Probability</span>
            <span className={styles.impactArea}>Impact</span>
            <span className={styles.scoreArea}>Score</span>
            <span className={styles.actionArea}>Action</span>
            <span className={styles.ownerArea}>Owner</span>
            <span className={styles.responseArea}>Response</span>
            <span className={styles.statusArea}>Status</span>
          </div>

          {visible.length === 0 ? (
            <p className={ui.empty}>{filter ? "No risks in this square yet." : "No risks yet. Add the first one."}</p>
          ) : (
            <ol className={styles.rows}>
              {visible.map((item) => (
                <RiskRow
                  key={item.id}
                  risk={item}
                  onChange={(key, value) => setRisk(item.id, key, value)}
                  onRemove={() => removeRisk(item.id)}
                  onActive={(active) => setActiveRisk(active ? item.id : null)}
                />
              ))}
            </ol>
          )}

          <div className={styles.addRow}>
            <button type="button" className={ui.addButton} onClick={addRisk}>
              <Plus />
              Add risk{filter ? ` (${cellName(filter)})` : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RiskRow({
  risk,
  onChange,
  onRemove,
  onActive,
}: {
  risk: Risk;
  onChange: <K extends keyof Risk>(key: K, value: Risk[K]) => void;
  onRemove: () => void;
  onActive: (active: boolean) => void;
}) {
  const id = `risk-${risk.id}`;
  const value = score(risk);
  const itemRating = rating(value);
  const name = `R${risk.number}`;

  return (
    <li
      className={`${styles.row} ${risk.status === "closed" ? styles.closed : ""}`}
      onPointerEnter={() => onActive(true)}
      onPointerLeave={() => onActive(false)}
      onFocus={() => onActive(true)}
      onBlur={() => onActive(false)}
    >
      <span className={`${styles.idArea} ${styles.id}`}>{name}</span>

      <div className={styles.titleArea}>
        <label htmlFor={`${id}-title`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Risk {name}
        </label>
        <input
          id={`${id}-title`}
          className={ui.input}
          type="text"
          autoComplete="off"
          maxLength={300}
          placeholder="Because…, … may happen, leading to …"
          value={risk.title}
          onChange={(event) => onChange("title", event.target.value)}
        />
      </div>

      <div className={styles.probArea}>
        <label htmlFor={`${id}-probability`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Probability<span className={ui.sr}>, {name}</span>
        </label>
        <span className={ui.selectWrap}>
          <select
            id={`${id}-probability`}
            className={ui.select}
            value={risk.probability}
            onChange={(event) => onChange("probability", Number(event.target.value))}
          >
            {probabilityScale.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value} · {item.label}
              </option>
            ))}
          </select>
        </span>
      </div>

      <div className={styles.impactArea}>
        <label htmlFor={`${id}-impact`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Impact<span className={ui.sr}>, {name}</span>
        </label>
        <span className={ui.selectWrap}>
          <select
            id={`${id}-impact`}
            className={ui.select}
            value={risk.impact}
            onChange={(event) => onChange("impact", Number(event.target.value))}
          >
            {impactScale.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value} · {item.label}
              </option>
            ))}
          </select>
        </span>
      </div>

      <div className={styles.scoreArea}>
        <span className={`${ui.fieldLabel} ${styles.cellLabel}`}>Score</span>
        <span className={styles.rating} data-rating={risk.status === "closed" ? "closed" : itemRating.key}>
          <span className={styles.swatch} aria-hidden="true" />
          {itemRating.label} <strong>{value}</strong>
        </span>
      </div>

      <div className={styles.actionArea}>
        <label htmlFor={`${id}-action`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Action<span className={ui.sr}>, {name}</span>
        </label>
        <input
          id={`${id}-action`}
          className={ui.input}
          type="text"
          autoComplete="off"
          maxLength={300}
          placeholder="What will be done, and by when"
          value={risk.action}
          onChange={(event) => onChange("action", event.target.value)}
        />
      </div>

      <div className={styles.ownerArea}>
        <label htmlFor={`${id}-owner`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Owner<span className={ui.sr}>, {name}</span>
        </label>
        <input
          id={`${id}-owner`}
          className={ui.input}
          type="text"
          autoComplete="off"
          maxLength={80}
          placeholder="Who"
          value={risk.owner}
          onChange={(event) => onChange("owner", event.target.value)}
        />
      </div>

      <div className={styles.responseArea}>
        <label htmlFor={`${id}-response`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Response<span className={ui.sr}>, {name}</span>
        </label>
        <span className={ui.selectWrap}>
          <select
            id={`${id}-response`}
            className={ui.select}
            value={risk.response}
            onChange={(event) => onChange("response", event.target.value as Response)}
          >
            {responses.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value}
              </option>
            ))}
          </select>
        </span>
      </div>

      <div className={styles.statusArea}>
        <label htmlFor={`${id}-status`} className={`${ui.fieldLabel} ${styles.cellLabel}`}>
          Status<span className={ui.sr}>, {name}</span>
        </label>
        <span className={ui.selectWrap}>
          <select
            id={`${id}-status`}
            className={ui.select}
            value={risk.status}
            onChange={(event) => onChange("status", event.target.value === "closed" ? "closed" : "open")}
          >
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </span>
      </div>

      <button
        type="button"
        className={`${ui.iconButton} ${styles.remove}`}
        onClick={onRemove}
        aria-label={`Remove ${name}`}
        title="Remove risk"
      >
        <Trash />
      </button>
    </li>
  );
}
