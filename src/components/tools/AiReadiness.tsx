"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { Download } from "@/components/Icons";
import { getTool } from "@/content/tools";
import { areas, assess, exampleUseCase, questionIds, READY_SCORE as READY, type Answers, type Assessment } from "@/lib/aiReadiness";
import { trackEvent } from "@/lib/analytics";
import { downloadCsv } from "@/lib/csv";
import { todayKey } from "@/lib/forecast";
import { createPersistentStore, is, usePersistentStore } from "@/lib/persistentStore";
// Shared styles first, so this tool's own rules come later in the CSS.
import ui from "./ToolUI.module.css";
import styles from "./AiReadiness.module.css";

const TOOL = getTool("ai-readiness-scorecard").analyticsId;

type State = { source: "example" | "user"; name: string; problem: string; answers: Answers };

const example: State = { source: "example", ...exampleUseCase, answers: { ...exampleUseCase.answers } };

const blank: State = { source: "user", name: "", problem: "", answers: {} };

function parseSaved(saved: unknown): State | null {
  if (!is.record(saved)) return null;
  const answers: Answers = {};
  if (is.record(saved.answers)) {
    for (const id of questionIds) {
      const value = saved.answers[id];
      if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 4) answers[id] = value;
    }
  }
  return {
    source: saved.source === "example" ? "example" : "user",
    name: is.string(saved.name) ? saved.name.slice(0, 80) : "",
    problem: is.string(saved.problem) ? saved.problem.slice(0, 400) : "",
    answers,
  };
}

const store = createPersistentStore("aishwaryashukla.tools.ai-readiness-scorecard.v1", example, parseSaved);

let reportedUse = false;
function reportUse() {
  if (reportedUse) return;
  reportedUse = true;
  trackEvent("pm_tool_use", { tool: TOOL });
}

/* The printable brief carries today's date and lives in a portal, so both wait for the browser. */
const subscribeNever = () => () => {};
const isClient = () => true;
const isServer = () => false;
const noToday = () => null;

function longDate(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${day} ${months[month - 1]} ${year}`;
}

const tone = (assessment: Assessment) => {
  if (!assessment.verdict) return "pending";
  return assessment.verdict.key === "ready" ? "good" : assessment.verdict.key === "pilot" ? "warning" : "critical";
};

export default function AiReadiness() {
  const state = usePersistentStore(store);
  const assessment = assess(state.answers);
  const mounted = useSyncExternalStore(subscribeNever, isClient, isServer);
  const today = useSyncExternalStore(subscribeNever, todayKey, noToday);

  const edit = (change: Partial<State>) => {
    reportUse();
    store.set((current) => ({ ...current, ...change, source: "user" }));
  };

  const answer = (id: string, value: number) => edit({ answers: { ...state.answers, [id]: value } });

  const loadExample = () => {
    store.set(example);
    trackEvent("pm_tool_example", { tool: TOOL });
  };

  const startBlank = () => {
    store.set(blank);
    trackEvent("pm_tool_clear", { tool: TOOL });
    requestAnimationFrame(() => document.getElementById("readiness-name")?.focus());
  };

  const complete = assessment.verdict !== null;

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["AI readiness scorecard"],
      ["Use case", state.name],
      ["Problem", state.problem],
      ["Assessed on", today ?? ""],
      [],
      ["Area", "Question", "Answer", "Score (0–4)"],
    ];
    for (const area of areas) {
      for (const question of area.questions) {
        const value = state.answers[question.id];
        rows.push([area.name, question.question, value !== undefined ? question.options[value] : "", value ?? ""]);
      }
    }
    rows.push([], ["Area", "Score (0–100)"]);
    assessment.areaScores.forEach((area) => rows.push([area.name, area.score !== null ? Math.round(area.score) : ""]));
    rows.push(
      [],
      ["Overall score (0–100)", assessment.score !== null ? Math.round(assessment.score) : ""],
      ["Verdict", assessment.verdict?.title ?? ""],
    );
    assessment.blockers.forEach((blocker) => rows.push(["Blocker", blocker.text]));
    assessment.advice.forEach((item) => rows.push(["Next step", item.text]));
    rows.push([], ["Made with the free AI readiness scorecard at aishwaryashukla.info/tools/ai-readiness-scorecard"]);
    downloadCsv("ai-readiness-scorecard.csv", rows);
    trackEvent("pm_tool_export", { tool: TOOL, format: "csv" });
  };

  const printBrief = () => {
    trackEvent("pm_tool_export", { tool: TOOL, format: "print" });
    window.print();
  };

  return (
    <div className={styles.tool}>
      <div className={ui.toolbar}>
        <p className={ui.hint}>
          {assessment.answered} of {assessment.total} questions answered
        </p>
        <div className={ui.actions}>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={loadExample}>
            Load example
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={startBlank}>
            Start blank
          </button>
          <button type="button" className={`btn btn-secondary ${ui.btnSm}`} onClick={printBrief} disabled={!complete}>
            Print brief
          </button>
          <button type="button" className={`btn btn-primary ${ui.btnSm}`} onClick={exportCsv} disabled={assessment.answered === 0}>
            Export CSV
            <Download />
          </button>
        </div>
      </div>

      {state.source === "example" && (
        <p className={ui.notice}>
          <span className={ui.noticeDot} aria-hidden="true" />
          This is an example: an assistant that sorts customer emails and drafts replies. Answer for your own idea, or{" "}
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
            <div className={ui.group}>
              <div className={ui.field}>
                <label htmlFor="readiness-name" className={ui.fieldLabel}>
                  Name
                </label>
                <input
                  id="readiness-name"
                  className={ui.input}
                  type="text"
                  maxLength={80}
                  autoComplete="off"
                  placeholder="e.g. Contract clause extraction"
                  value={state.name}
                  onChange={(event) => edit({ name: event.target.value })}
                />
              </div>
              <div className={ui.field}>
                <label htmlFor="readiness-problem" className={ui.fieldLabel}>
                  The problem it solves <span className={styles.optional}>· optional</span>
                </label>
                <textarea
                  id="readiness-problem"
                  className={`${ui.input} ${styles.problem}`}
                  rows={2}
                  maxLength={400}
                  placeholder="One or two sentences, in business terms."
                  value={state.problem}
                  onChange={(event) => edit({ problem: event.target.value })}
                />
              </div>
            </div>

            {areas.map((area, areaIndex) => (
              <section key={area.id} className={ui.group} aria-labelledby={`area-${area.id}`}>
                <h3 id={`area-${area.id}`} className={styles.areaTitle}>
                  <span className={styles.areaIndex}>{String(areaIndex + 1).padStart(2, "0")}</span>
                  {area.name}
                </h3>
                {area.questions.map((question) => (
                  <fieldset key={question.id} className={styles.question}>
                    <legend className={styles.questionText}>{question.question}</legend>
                    <div className={styles.options}>
                      {question.options.map((option, value) => (
                        <label key={value} className={styles.option}>
                          <input
                            type="radio"
                            name={`readiness-${question.id}`}
                            value={value}
                            checked={state.answers[question.id] === value}
                            onChange={() => answer(question.id, value)}
                          />
                          <span className={styles.optionText}>{option}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </section>
            ))}
          </div>
        </div>

        <div className={`${ui.panel} ${ui.resultsPanel}`} aria-live="polite">
          <Results assessment={assessment} />
        </div>
      </div>

      {mounted && complete && createPortal(<Brief state={state} assessment={assessment} date={today} />, document.body)}
    </div>
  );
}

/* Results ----------------------------------------------------------------------------------- */

function Results({ assessment }: { assessment: Assessment }) {
  if (assessment.answered === 0) {
    return (
      <p className={`${ui.empty} ${styles.empty}`}>
        Answer the questions to see a readiness score, the blockers to fix first and the next steps.
      </p>
    );
  }

  const score = Math.round(assessment.score ?? 0);
  const remaining = assessment.total - assessment.answered;

  return (
    <>
      <div className={ui.summary}>
        <p className="label">Readiness score</p>
        <p className={ui.heroValue}>
          {score} <span>/ 100</span>
        </p>
        {assessment.verdict ? (
          <>
            <p className={styles.verdict} data-tone={tone(assessment)}>
              <span className={styles.verdictDot} aria-hidden="true" />
              {assessment.verdict.title}
            </p>
            <p className={ui.heroSub}>{assessment.verdict.text}</p>
          </>
        ) : (
          <>
            <p className={ui.heroSub}>
              So far, from {assessment.answered} of {assessment.total} answers. {remaining} more{" "}
              {remaining === 1 ? "question" : "questions"} for a verdict.
            </p>
            <span className={styles.progress} aria-hidden="true">
              <span style={{ width: `${(assessment.answered / assessment.total) * 100}%` }} />
            </span>
          </>
        )}
      </div>

      <section className={ui.section} aria-labelledby="readiness-areas">
        <h3 id="readiness-areas" className={`label ${ui.sectionTitle}`}>
          By area
        </h3>
        <ul className={ui.bars}>
          {assessment.areaScores.map((area) => (
            <li key={area.id} className={ui.barRow}>
              <span className={ui.barLabel}>{area.name}</span>
              <span className={ui.barValue}>{area.score === null ? "–" : Math.round(area.score)}</span>
              <span className={`${ui.barTrack} ${styles.track}`} aria-hidden="true">
                <span
                  className={`${ui.barFill} ${area.score !== null && area.score < READY ? ui.barFillSoft : ""}`}
                  style={{ width: `${area.score ?? 0}%` }}
                />
                <span className={styles.readyMark} />
              </span>
            </li>
          ))}
        </ul>
        <p className={`${ui.hint} ${styles.legend}`}>
          <span className={styles.legendMark} aria-hidden="true" /> The line marks 75, the level where an area is ready.
        </p>
      </section>

      {assessment.blockers.length > 0 && (
        <section className={ui.section} aria-labelledby="readiness-blockers">
          <h3 id="readiness-blockers" className={`label ${ui.sectionTitle}`}>
            {assessment.blockers.length === 1 ? "Blocker" : "Blockers"}
          </h3>
          <ul className={styles.blockers}>
            {assessment.blockers.map((blocker) => (
              <li key={blocker.id}>
                <span className={styles.blockerIcon} aria-hidden="true">
                  !
                </span>
                {blocker.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {assessment.advice.length > 0 && (
        <section className={ui.section} aria-labelledby="readiness-next">
          <h3 id="readiness-next" className={`label ${ui.sectionTitle}`}>
            Next steps
          </h3>
          <ol className={styles.steps}>
            {assessment.advice.slice(0, 4).map((item) => (
              <li key={item.id}>
                <strong>{item.question}</strong>
                <span>{item.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

/* Printable one-page brief ------------------------------------------------------------------ */

function Brief({ state, assessment, date }: { state: State; assessment: Assessment; date: string | null }) {
  return (
    <div className={styles.brief}>
      <p className={styles.briefKicker}>AI use-case brief{date ? ` · ${longDate(date)}` : ""}</p>
      <h1 className={styles.briefTitle}>{state.name || "Untitled use case"}</h1>
      {state.problem && <p className={styles.briefProblem}>{state.problem}</p>}

      <div className={styles.briefScore}>
        <p>
          <strong>{Math.round(assessment.score ?? 0)}</strong> / 100
        </p>
        <div>
          <p className={styles.briefVerdict}>{assessment.verdict?.title}</p>
          <p>{assessment.verdict?.text}</p>
        </div>
      </div>

      <table className={styles.briefTable}>
        <thead>
          <tr>
            <th scope="col">Area</th>
            <th scope="col">Answers</th>
            <th scope="col">Score</th>
          </tr>
        </thead>
        <tbody>
          {areas.map((area, index) => (
            <tr key={area.id}>
              <th scope="row">{area.name}</th>
              <td>
                {area.questions.map((question) => {
                  const value = state.answers[question.id];
                  return (
                    <p key={question.id}>
                      {question.question} <em>{value !== undefined ? question.options[value] : ""}</em>
                    </p>
                  );
                })}
              </td>
              <td>{Math.round(assessment.areaScores[index].score ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {assessment.blockers.length > 0 && (
        <>
          <h2>Blockers</h2>
          <ul>
            {assessment.blockers.map((blocker) => (
              <li key={blocker.id}>{blocker.text}</li>
            ))}
          </ul>
        </>
      )}

      {assessment.advice.length > 0 && (
        <>
          <h2>Next steps</h2>
          <ol>
            {assessment.advice.slice(0, 5).map((item) => (
              <li key={item.id}>{item.text}</li>
            ))}
          </ol>
        </>
      )}

      <p className={styles.briefFooter}>Made with the free AI readiness scorecard at aishwaryashukla.info/tools/ai-readiness-scorecard</p>
    </div>
  );
}
