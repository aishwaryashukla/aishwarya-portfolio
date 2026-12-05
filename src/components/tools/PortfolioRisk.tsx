"use client";

import { useState, type PointerEvent as ReactPointerEvent } from "react";

import { Download, Plus, Trash } from "@/components/Icons";
import { getTool } from "@/content/tools";
import { trackEvent } from "@/lib/analytics";
import { placeLabel, separate } from "@/lib/chartLabels";
import { downloadCsv } from "@/lib/csv";
import { createPersistentStore, is, newId, usePersistentStore } from "@/lib/persistentStore";
import { parseNumber } from "@/lib/pert";
import {
  analyse,
  confidenceLevels,
  crisisCorrelations,
  exampleCorrelations,
  exampleHoldings,
  formatAmount3,
  formatAmountShort,
  horizons,
  isConsistent,
  MAX_HOLDINGS,
  normalCdf,
  normalDensity,
  pct,
  type Analysis,
  type Confidence,
  type Holding,
  type Horizon,
} from "@/lib/portfolioRisk";
import { niceTicks, useElementWidth } from "@/lib/useElementWidth";
// Shared styles first, so this tool's own rules come later in the CSS.
import ui from "./ToolUI.module.css";
import styles from "./PortfolioRisk.module.css";

const TOOL = getTool("portfolio-risk-calculator").analyticsId;

type Row = { id: string; name: string; amount: string; vol: string };
type State = {
  source: "example" | "user";
  holdings: Row[];
  /** Correlations keyed by the two holdings' ids in sorted order, as typed. */
  corr: Record<string, string>;
  confidence: Confidence;
  horizon: Horizon;
};

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const exampleIds = ["eq", "gb", "au", "cs"];

const example: State = {
  source: "example",
  holdings: exampleHoldings.map((holding, i) => ({
    id: exampleIds[i],
    name: holding.name,
    amount: holding.amount.toLocaleString("en-US"),
    vol: String(Number((holding.vol * 100).toFixed(2))),
  })),
  corr: Object.fromEntries(
    exampleIds.flatMap((a, i) => exampleIds.slice(i + 1).map((b, k) => [pairKey(a, b), String(exampleCorrelations[i][i + 1 + k])])),
  ),
  confidence: "95",
  horizon: "1m",
};

const confidenceValues: Confidence[] = confidenceLevels.map((item) => item.value);
const horizonValues: Horizon[] = horizons.map((item) => item.value);
const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

function parseSaved(saved: unknown): State | null {
  if (!is.record(saved) || !Array.isArray(saved.holdings)) return null;
  const holdings: Row[] = saved.holdings
    .filter(is.record)
    .slice(0, MAX_HOLDINGS)
    .map((row) => ({
      id: is.string(row.id) && row.id ? row.id.slice(0, 16) : newId(),
      name: text(row.name, 60),
      amount: text(row.amount, 20),
      vol: text(row.vol, 10),
    }));
  const corr: Record<string, string> = {};
  if (is.record(saved.corr)) {
    for (const [key, value] of Object.entries(saved.corr)) if (typeof value === "string") corr[key.slice(0, 40)] = value.slice(0, 8);
  }
  return {
    source: saved.source === "example" ? "example" : "user",
    holdings,
    corr,
    confidence: is.oneOf(confidenceValues, saved.confidence) ? saved.confidence : "95",
    horizon: is.oneOf(horizonValues, saved.horizon) ? saved.horizon : "1m",
  };
}

const store = createPersistentStore("aishwaryashukla.tools.portfolio-risk.v1", example, parseSaved);

let reportedUse = false;
function reportUse() {
  if (reportedUse) return;
  reportedUse = true;
  trackEvent("pm_tool_use", { tool: TOOL });
}

/* Reading the inputs ------------------------------------------------------------------------ */

type Field<T> = { value: T | null; error: string | null };

function readAmount(raw: string): Field<number> {
  const value = parseNumber(raw);
  if (value === null) return { value: null, error: null };
  if (Number.isNaN(value)) return { value: null, error: "Enter a number." };
  if (value < 0) return { value: null, error: "Use a positive amount." };
  if (value > 1e13) return { value: null, error: "Too large." };
  return { value, error: null };
}

function readVol(raw: string): Field<number> {
  const value = parseNumber(raw);
  if (value === null) return { value: null, error: null };
  if (Number.isNaN(value)) return { value: null, error: "Enter a number." };
  if (value < 0 || value > 200) return { value: null, error: "Between 0 and 200%." };
  return { value: value / 100, error: null };
}

function readCorr(raw: string | undefined): Field<number> {
  const value = parseNumber(raw ?? "");
  if (value === null) return { value: 0, error: null };
  if (Number.isNaN(value) || value < -1 || value > 1) return { value: null, error: "Between −1 and 1." };
  return { value, error: null };
}

const nameOf = (row: Row, index: number) => row.name.trim() || `Holding ${index + 1}`;

type Model =
  | { status: "incomplete"; errors: boolean }
  | { status: "inconsistent" }
  | { status: "ok"; holdings: Holding[]; corr: number[][]; base: Analysis; crisis: Analysis };

function readModel(state: State): Model {
  const rows = state.holdings;
  const amounts = rows.map((row) => readAmount(row.amount));
  const vols = rows.map((row) => readVol(row.vol));
  const corr = rows.map((a, i) =>
    rows.map((b, j) => (i === j ? { value: 1, error: null } : readCorr(state.corr[pairKey(a.id, b.id)]))),
  );
  const errors = [...amounts, ...vols, ...corr.flat()].some((field) => field.error);
  const missing = [...amounts, ...vols].some((field) => field.value === null);
  if (!rows.length || errors || missing) return { status: "incomplete", errors };
  const holdings: Holding[] = rows.map((row, i) => ({ name: nameOf(row, i), amount: amounts[i].value ?? 0, vol: vols[i].value ?? 0 }));
  if (holdings.reduce((sum, holding) => sum + holding.amount, 0) <= 0) return { status: "incomplete", errors: false };
  const matrix = corr.map((row) => row.map((field) => field.value ?? 0));
  if (!isConsistent(matrix)) return { status: "inconsistent" };
  return {
    status: "ok",
    holdings,
    corr: matrix,
    base: analyse(holdings, matrix, state.confidence, state.horizon),
    crisis: analyse(holdings, crisisCorrelations(matrix), state.confidence, state.horizon),
  };
}

export default function PortfolioRisk() {
  const state = usePersistentStore(store);
  const model = readModel(state);

  const edit = (change: (current: State) => State) => {
    reportUse();
    store.set((current) => ({ ...change(current), source: "user" }));
  };

  const setRow = (id: string, key: "name" | "amount" | "vol", value: string) =>
    edit((current) => ({ ...current, holdings: current.holdings.map((row) => (row.id === id ? { ...row, [key]: value } : row)) }));

  const setCorr = (key: string, value: string) => edit((current) => ({ ...current, corr: { ...current.corr, [key]: value } }));

  const addHolding = () => {
    const id = newId();
    edit((current) => ({ ...current, holdings: [...current.holdings, { id, name: "", amount: "", vol: "" }] }));
    requestAnimationFrame(() => document.getElementById(`holding-${id}-name`)?.focus());
  };

  const removeHolding = (id: string) =>
    edit((current) => ({
      ...current,
      holdings: current.holdings.filter((row) => row.id !== id),
      corr: Object.fromEntries(Object.entries(current.corr).filter(([key]) => !key.split("|").includes(id))),
    }));

  const loadExample = () => {
    store.set(example);
    trackEvent("pm_tool_example", { tool: TOOL });
  };

  const startBlank = () => {
    const first = newId();
    const second = newId();
    store.set({
      source: "user",
      holdings: [
        { id: first, name: "", amount: "", vol: "" },
        { id: second, name: "", amount: "", vol: "" },
      ],
      corr: {},
      confidence: state.confidence,
      horizon: state.horizon,
    });
    trackEvent("pm_tool_clear", { tool: TOOL });
    requestAnimationFrame(() => document.getElementById(`holding-${first}-name`)?.focus());
  };

  const level = confidenceLevels.find((item) => item.value === state.confidence) ?? confidenceLevels[0];
  const horizon = horizons.find((item) => item.value === state.horizon) ?? horizons[2];

  const exportCsv = () => {
    if (model.status !== "ok") return;
    const { holdings, corr, base, crisis } = model;
    const round = (value: number) => Math.round(value);
    const rows: (string | number)[][] = [
      ["Portfolio risk explainer (educational, not investment advice)"],
      ["Confidence", level.label],
      ["Horizon", horizon.label],
      [],
      ["Holding", "Amount", "Weight", "Annual volatility", "Share of risk"],
      ...holdings.map((holding, i) => [holding.name, holding.amount, pct(base.weights[i]), pct(holding.vol), pct(base.riskShares[i])]),
      [],
      ["Correlations", ...holdings.map((holding) => holding.name)],
      ...holdings.map((holding, i) => [holding.name, ...corr[i]]),
      [],
      ["Result", "Correlations as entered", "Crisis correlations"],
      ["Portfolio volatility (a year)", pct(base.vol), pct(crisis.vol)],
      ["Volatility without diversification", pct(base.undiversifiedVol), pct(crisis.undiversifiedVol)],
      ["Diversification benefit", pct(base.diversification), pct(crisis.diversification)],
      [`Value at risk (${level.label}, ${horizon.label})`, round(base.valueAtRisk), round(crisis.valueAtRisk)],
      [`Expected shortfall (${level.label}, ${horizon.label})`, round(base.expectedShortfall), round(crisis.expectedShortfall)],
      [],
      ["Assumes normally distributed returns with zero mean and fixed correlations. Real losses can be larger."],
      ["Made with the free portfolio risk explainer at aishwaryashukla.info/tools/portfolio-risk-calculator"],
    ];
    downloadCsv("portfolio-risk.csv", rows);
    trackEvent("pm_tool_export", { tool: TOOL, format: "csv" });
  };

  return (
    <div className={styles.tool}>
      <div className={ui.toolbar}>
        <p className={ui.hint}>Amounts in any one currency.</p>
        <div className={ui.actions}>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={loadExample}>
            Load example
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={startBlank}>
            Start blank
          </button>
          <button type="button" className={`btn btn-primary ${ui.btnSm}`} onClick={exportCsv} disabled={model.status !== "ok"}>
            Export CSV
            <Download />
          </button>
        </div>
      </div>

      <p className={styles.disclaimer}>
        <strong>For learning, not investment advice.</strong> Results come from your own assumptions and a textbook model
        that assumes normal returns and steady correlations, so real losses can be larger.
        {state.source === "example" && (
          <>
            {" "}
            The example is an illustrative multi-asset portfolio of 1,000,000.{" "}
            <button type="button" className={ui.textButton} onClick={startBlank}>
              Start blank
            </button>
          </>
        )}
      </p>

      <div className={ui.layout}>
        <div className={`${ui.panel} ${ui.inputsPanel}`}>
          <div className={ui.panelHead}>
            <h2 className={ui.panelTitle}>Your portfolio</h2>
          </div>

          <div className={ui.fields}>
            <section className={ui.group} aria-labelledby="risk-holdings">
              <h3 id="risk-holdings" className={styles.groupTitle}>
                Holdings
              </h3>
              <div className={styles.holdingsHead} aria-hidden="true">
                <span />
                <span className={ui.columnHead}>Name</span>
                <span className={ui.columnHead}>Amount</span>
                <span className={ui.columnHead}>Volatility</span>
                <span />
              </div>
              <ol className={styles.holdings}>
                {state.holdings.map((row, index) => (
                  <HoldingRow
                    key={row.id}
                    row={row}
                    index={index}
                    canRemove={state.holdings.length > 1}
                    onChange={(key, value) => setRow(row.id, key, value)}
                    onRemove={() => removeHolding(row.id)}
                  />
                ))}
              </ol>
              {state.holdings.length < MAX_HOLDINGS && (
                <button type="button" className={ui.addButton} onClick={addHolding}>
                  <Plus />
                  Add a holding
                </button>
              )}
              <p className={ui.hint}>
                Volatility is the yearly standard deviation of returns. Long-run rough guides: global equities 15–18%,
                single stocks 25–40%, government bonds 4–8%, gold 14–17%, cash under 1%.
              </p>
            </section>

            {state.holdings.length > 1 && (
              <section className={ui.group} aria-labelledby="risk-corr">
                <h3 id="risk-corr" className={styles.groupTitle}>
                  Correlations
                </h3>
                <p className={ui.hint}>
                  How closely each pair moves together, from −1 (opposite) through 0 (unrelated) to 1 (in lockstep).
                </p>
                <CorrelationMatrix rows={state.holdings} corr={state.corr} onChange={setCorr} />
              </section>
            )}

            <section className={ui.group} aria-labelledby="risk-settings">
              <h3 id="risk-settings" className={styles.groupTitle}>
                Measure
              </h3>
              <div className={styles.settings}>
                <fieldset className={ui.field}>
                  <legend className={ui.fieldLabel}>Confidence</legend>
                  <div className={ui.segmented}>
                    {confidenceLevels.map((item) => (
                      <label key={item.value} className={ui.segment}>
                        <input
                          type="radio"
                          name="risk-confidence"
                          value={item.value}
                          checked={state.confidence === item.value}
                          onChange={() => edit((current) => ({ ...current, confidence: item.value }))}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className={ui.field}>
                  <legend className={ui.fieldLabel}>Over</legend>
                  <div className={`${ui.segmented} ${styles.horizons}`}>
                    {horizons.map((item) => (
                      <label key={item.value} className={ui.segment}>
                        <input
                          type="radio"
                          name="risk-horizon"
                          value={item.value}
                          checked={state.horizon === item.value}
                          onChange={() => edit((current) => ({ ...current, horizon: item.value }))}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </section>
          </div>
        </div>

        <div className={`${ui.panel} ${ui.resultsPanel}`} aria-live="polite">
          {model.status === "ok" ? (
            <Results model={model} level={level} horizon={horizon} />
          ) : model.status === "inconsistent" ? (
            <p className={`${ui.empty} ${styles.empty}`}>
              These correlations can&apos;t all be true at once. If A moves with B and B moves with C, A can&apos;t move
              strongly against C. Soften the most extreme values.
            </p>
          ) : (
            <p className={`${ui.empty} ${styles.empty}`}>
              {model.errors
                ? "Fix the highlighted values to see the risk."
                : "Add an amount and a volatility for each holding to see how much the portfolio could lose and where the risk comes from."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* Inputs ------------------------------------------------------------------------------------ */

function HoldingRow({
  row,
  index,
  canRemove,
  onChange,
  onRemove,
}: {
  row: Row;
  index: number;
  canRemove: boolean;
  onChange: (key: "name" | "amount" | "vol", value: string) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const amount = readAmount(row.amount);
  const vol = readVol(row.vol);
  const amountError = editing === "amount" ? null : amount.error;
  const volError = editing === "vol" ? null : vol.error;
  const id = `holding-${row.id}`;
  const label = nameOf(row, index);

  return (
    <li className={styles.holding}>
      <span className={styles.number}>{index + 1}</span>
      <div className={styles.cellName}>
        <label htmlFor={`${id}-name`} className={`${ui.fieldLabel} ${styles.mobileLabel}`}>
          Name
        </label>
        <input
          id={`${id}-name`}
          className={ui.input}
          type="text"
          maxLength={60}
          autoComplete="off"
          placeholder={`Holding ${index + 1}`}
          value={row.name}
          aria-label={`Name of holding ${index + 1}`}
          onChange={(event) => onChange("name", event.target.value)}
        />
      </div>
      <div className={styles.cellAmount}>
        <label htmlFor={`${id}-amount`} className={`${ui.fieldLabel} ${styles.mobileLabel}`}>
          Amount
        </label>
        <input
          id={`${id}-amount`}
          className={`${ui.input} ${ui.number}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={20}
          value={row.amount}
          onChange={(event) => onChange("amount", event.target.value)}
          onFocus={() => setEditing("amount")}
          onBlur={() => setEditing(null)}
          aria-invalid={amountError ? true : undefined}
          aria-label={`Amount in ${label}`}
        />
      </div>
      <div className={styles.cellVol}>
        <label htmlFor={`${id}-vol`} className={`${ui.fieldLabel} ${styles.mobileLabel}`}>
          Volatility
        </label>
        <span className={ui.affix}>
          <input
            id={`${id}-vol`}
            className={`${ui.input} ${ui.number} ${ui.withSuffix} ${styles.volInput}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={8}
            value={row.vol}
            onChange={(event) => onChange("vol", event.target.value)}
            onFocus={() => setEditing("vol")}
            onBlur={() => setEditing(null)}
            aria-invalid={volError ? true : undefined}
            aria-label={`Yearly volatility of ${label}, in percent`}
          />
          <span className={ui.affixText}>%</span>
        </span>
      </div>
      <button
        type="button"
        className={`${ui.iconButton} ${styles.remove}`}
        onClick={onRemove}
        disabled={!canRemove}
        aria-label={`Remove ${label}`}
      >
        <Trash />
      </button>
      {(amountError || volError) && <p className={`${ui.error} ${styles.rowError}`}>{amountError ?? volError}</p>}
    </li>
  );
}

function CorrelationMatrix({
  rows,
  corr,
  onChange,
}: {
  rows: Row[];
  corr: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  const cellStyle = (raw: string | undefined) => {
    const read = readCorr(raw);
    const value = read.value ?? 0;
    return { "--strength": Math.abs(value) } as React.CSSProperties;
  };
  const sign = (raw: string | undefined) => {
    const value = readCorr(raw).value ?? 0;
    return value > 0 ? "pos" : value < 0 ? "neg" : "zero";
  };

  return (
    <div className={styles.matrixWrap}>
      <table className={styles.matrix}>
        <thead>
          <tr>
            <td />
            {rows.map((row, j) => (
              <th key={row.id} scope="col" title={nameOf(row, j)}>
                {j + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((a, i) => (
            <tr key={a.id}>
              <th scope="row">
                <span className={styles.matrixNumber}>{i + 1}</span>
                <span className={styles.matrixName}>{nameOf(a, i)}</span>
              </th>
              {rows.map((b, j) => {
                if (i === j) {
                  return (
                    <td key={b.id} className={styles.diagonal}>
                      1
                    </td>
                  );
                }
                const key = pairKey(a.id, b.id);
                const raw = corr[key];
                if (j < i) {
                  return (
                    <td key={b.id} className={styles.mirror} data-sign={sign(raw)} style={cellStyle(raw)}>
                      {readCorr(raw).value === null ? "?" : (readCorr(raw).value ?? 0).toString()}
                    </td>
                  );
                }
                return (
                  <td key={b.id} className={styles.cell} data-sign={sign(raw)} style={cellStyle(raw)}>
                    <input
                      className={styles.corrInput}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={6}
                      placeholder="0"
                      value={raw ?? ""}
                      onChange={(event) => onChange(key, event.target.value)}
                      aria-invalid={readCorr(raw).error ? true : undefined}
                      aria-label={`Correlation between ${nameOf(a, i)} and ${nameOf(b, j)}`}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.matrixLegend} aria-hidden="true">
        <span className={styles.swatch} data-sign="neg" /> move apart
        <span className={styles.swatch} data-sign="zero" /> unrelated
        <span className={styles.swatch} data-sign="pos" /> move together
      </p>
    </div>
  );
}

/* Results ----------------------------------------------------------------------------------- */

type Level = (typeof confidenceLevels)[number];
type HorizonInfo = (typeof horizons)[number];

function Results({
  model,
  level,
  horizon,
}: {
  model: Extract<Model, { status: "ok" }>;
  level: Level;
  horizon: HorizonInfo;
}) {
  const { holdings, base, crisis } = model;
  const odds = level.value === "95" ? ["19", "20"] : ["99", "100"];
  const top = base.riskShares.reduce((best, share, i) => (share > base.riskShares[best] ? i : best), 0);
  const hedges = holdings.filter((_, i) => base.riskShares[i] < -0.005).map((holding) => holding.name);

  return (
    <>
      <div className={ui.summary}>
        <p className="label">
          Value at risk · {level.label} · {horizon.label}
        </p>
        <p className={ui.heroValue}>
          {formatAmount3(base.valueAtRisk)} <span>or {pct(base.valueAtRisk / base.total)} of {formatAmountShort(base.total)}</span>
        </p>
        <p className={ui.heroSub}>
          In {odds[0]} {horizon.period} out of {odds[1]}, the loss should be smaller than this. In the worst one, it
          averages <strong className={styles.strong}>{formatAmount3(base.expectedShortfall)}</strong> (the expected
          shortfall).
        </p>
      </div>

      <dl className={ui.kpis}>
        <div className={ui.kpi}>
          <dt>Volatility a year</dt>
          <dd>{pct(base.vol)}</dd>
        </div>
        <div className={ui.kpi}>
          <dt>Without diversification</dt>
          <dd>{pct(base.undiversifiedVol)}</dd>
        </div>
        <div className={ui.kpi}>
          <dt>Diversification cuts risk by</dt>
          <dd>{pct(Math.max(0, base.diversification), 0)}</dd>
        </div>
        <div className={ui.kpi}>
          <dt>Expected shortfall</dt>
          <dd>{formatAmount3(base.expectedShortfall)}</dd>
        </div>
      </dl>

      <DistributionChart analysis={base} level={level} horizon={horizon} />

      <section className={ui.section} aria-labelledby="risk-shares">
        <h3 id="risk-shares" className={`label ${ui.sectionTitle}`}>
          Share of the money and share of the risk
        </h3>
        <p className={styles.sharesLegend} aria-hidden="true">
          <span className={`${styles.legendBar} ${styles.legendMoney}`} /> Money
          <span className={`${styles.legendBar} ${styles.legendRisk}`} /> Risk
        </p>
        <ul className={styles.shares}>
          {holdings.map((holding, i) => (
            <li key={holding.name + i} className={styles.share}>
              <span className={ui.barLabel}>{holding.name}</span>
              <span className={styles.shareValues}>
                {pct(base.weights[i], 0)} <span aria-hidden="true">→</span>
                <span className={ui.sr}> of the money, </span> <strong>{pct(base.riskShares[i], 0)}</strong>
                <span className={ui.sr}> of the risk</span>
              </span>
              <span className={styles.shareTrack} aria-hidden="true">
                <span className={styles.moneyBar} style={{ width: `${base.weights[i] * 100}%` }} />
              </span>
              <span className={styles.shareTrack} aria-hidden="true">
                <span className={styles.riskBar} style={{ width: `${Math.max(0, base.riskShares[i]) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="risk-crisis">
        <h3 id="risk-crisis" className={`label ${ui.sectionTitle}`}>
          If correlations rise in a crisis
        </h3>
        <p className={`${ui.hint} ${styles.crisisHint}`}>
          In a sell-off, assets tend to fall together. Here every correlation moves halfway to 1.
        </p>
        <table className={styles.compare}>
          <thead>
            <tr>
              <td />
              <th scope="col">As entered</th>
              <th scope="col">Crisis</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Volatility a year</th>
              <td>{pct(base.vol)}</td>
              <td>{pct(crisis.vol)}</td>
            </tr>
            <tr>
              <th scope="row">Value at risk</th>
              <td>{formatAmount3(base.valueAtRisk)}</td>
              <td>{formatAmount3(crisis.valueAtRisk)}</td>
            </tr>
            <tr>
              <th scope="row">Diversification benefit</th>
              <td>{pct(Math.max(0, base.diversification), 0)}</td>
              <td>{pct(Math.max(0, crisis.diversification), 0)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {holdings.length > 1 && (
        <p className={ui.insight}>
          <strong>{holdings[top].name}</strong> {holdings[top].name.endsWith("s") ? "are" : "is"}{" "}
          {pct(base.weights[top], 0)} of the money but <strong>{pct(base.riskShares[top], 0)}</strong> of the risk.
          {hedges.length > 0 && <> {hedges.join(" and ")} lower the overall risk: they act as a hedge.</>}
          {crisis.valueAtRisk > base.valueAtRisk * 1.05 && (
            <>
              {" "}
              If correlations rose in a crisis, value at risk would grow by{" "}
              {pct(crisis.valueAtRisk / base.valueAtRisk - 1, 0)} even with no change in the holdings.
            </>
          )}
        </p>
      )}
    </>
  );
}

function DistributionChart({ analysis, level, horizon }: { analysis: Analysis; level: Level; horizon: HorizonInfo }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(360);
  const [hover, setHover] = useState<number | null>(null);
  const spread = analysis.spread;

  const height = 210;
  const margin = { top: 34, right: 8, bottom: 34, left: 8 };
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const base = height - margin.bottom;
  const plotHeight = base - margin.top;
  const range = 4 * spread || 1;
  const x = (value: number) => margin.left + ((value + range) / (2 * range)) * plotWidth;
  const peak = normalDensity(0);
  const y = (value: number) => base - (normalDensity(value / (spread || 1)) / peak) * plotHeight;

  const steps = 120;
  const points = Array.from({ length: steps + 1 }, (_, i) => -range + (i / steps) * 2 * range);
  const curve = points.map((value, i) => `${i ? "L" : "M"}${x(value).toFixed(1)},${y(value).toFixed(1)}`).join("");
  const tailPoints = points.filter((value) => value <= -analysis.valueAtRisk);
  const tail = `M${x(-range).toFixed(1)},${base}${tailPoints.map((value) => `L${x(value).toFixed(1)},${y(value).toFixed(1)}`).join("")}L${x(-analysis.valueAtRisk).toFixed(1)},${y(-analysis.valueAtRisk).toFixed(1)}L${x(-analysis.valueAtRisk).toFixed(1)},${base}Z`;
  const ticks = niceTicks(-3 * spread, 3 * spread, width < 360 ? 4 : 6);

  const varLabel = placeLabel(x(-analysis.valueAtRisk), `VaR ${formatAmountShort(-analysis.valueAtRisk)}`, "start", width);
  const esLabel = placeLabel(x(-analysis.expectedShortfall), `ES ${formatAmountShort(-analysis.expectedShortfall)}`, "end", width);
  separate(varLabel, esLabel);

  const onPointer = (event: ReactPointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    setHover(-range + Math.min(1, Math.max(0, share)) * 2 * range);
  };

  const tip =
    hover === null
      ? null
      : hover < 0
        ? { value: pct(normalCdf(hover / spread), 1), text: `chance of losing more than ${formatAmountShort(-hover)} over ${horizon.label}` }
        : { value: pct(1 - normalCdf(hover / spread), 1), text: `chance of gaining more than ${formatAmountShort(hover)} over ${horizon.label}` };
  const tipWidth = 190;
  const tipLeft = hover !== null ? Math.min(Math.max(x(hover) - tipWidth / 2, 0), Math.max(0, width - tipWidth)) : 0;

  return (
    <figure className={ui.chart}>
      <figcaption className={ui.chartTitle}>Possible gains and losses over {horizon.label}</figcaption>
      <div ref={ref} className={ui.chartBox}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Bell curve of possible gains and losses over ${horizon.label}. The worst ${Math.round((1 - level.level) * 100)}% of outcomes, losses beyond ${formatAmount3(analysis.valueAtRisk)}, are shaded.`}
        >
          <path d={`${curve}L${x(range)},${base}L${x(-range)},${base}Z`} className={styles.curveArea} />
          <path d={tail} className={styles.tail} />
          <path d={curve} className={styles.curveLine} />
          <line x1={margin.left} x2={width - margin.right} y1={base} y2={base} className={ui.axis} />
          <line x1={x(0)} x2={x(0)} y1={margin.top} y2={base} className={styles.zero} />
          {ticks.map((tick) => (
            <text key={tick} x={x(tick)} y={base + 18} textAnchor="middle" className={tick === 0 ? `${ui.tick} ${ui.tickStrong}` : ui.tick}>
              {tick === 0 ? "0" : `${tick > 0 ? "+" : ""}${formatAmountShort(tick)}`}
            </text>
          ))}

          <line x1={x(-analysis.expectedShortfall)} x2={x(-analysis.expectedShortfall)} y1={margin.top - 10} y2={base} className={styles.esLine} />
          <line x1={x(-analysis.valueAtRisk)} x2={x(-analysis.valueAtRisk)} y1={margin.top - 10} y2={base} className={styles.varLine} />
          <text x={varLabel.x} y={14 + varLabel.row * 15} textAnchor={varLabel.anchor} className={`${styles.markerText} ${styles.markerStrong}`}>
            {varLabel.text}
          </text>
          <text x={esLabel.x} y={14 + esLabel.row * 15} textAnchor={esLabel.anchor} className={styles.markerText}>
            {esLabel.text}
          </text>

          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={margin.top} y2={base} className={styles.crosshair} />}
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
        {tip && (
          <div className={ui.tooltip} style={{ left: tipLeft, width: tipWidth }} aria-hidden="true">
            <strong>{tip.value}</strong>
            <span>{tip.text}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
