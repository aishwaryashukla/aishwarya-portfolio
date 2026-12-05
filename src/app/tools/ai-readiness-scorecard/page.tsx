import Link from "next/link";

import AiReadiness from "@/components/tools/AiReadiness";
import ToolPage, { toolMetadata } from "@/components/tools/ToolPage";
import guide from "@/components/tools/ToolPage.module.css";
import { getTool } from "@/content/tools";

const tool = getTool("ai-readiness-scorecard");

export const metadata = toolMetadata(tool);

export default function AiReadinessScorecardPage() {
  return (
    <ToolPage
      tool={tool}
      title={
        <>
          AI readiness <em>scorecard.</em>
        </>
      }
      lead="Most AI pilots that stall do so for reasons that have nothing to do with the model: no data access, no way to measure quality, no owner. Twelve questions show whether an idea is ready, what would block it and what to do next."
      guide={
        <>
          <h2 id="guide-title">
            How the <em>score</em> works
          </h2>
          <p>
            There are twelve questions, two in each of six areas. Every answer describes what that level looks like in
            practice and scores from 0 to 4. Each area&apos;s score is its two answers as a share of the maximum, and the
            overall score is the same across all twelve, from 0 to 100.
          </p>
          <div className={guide.tableWrap}>
            <table className={guide.table}>
              <caption>Verdicts</caption>
              <thead>
                <tr>
                  <th scope="col">Score</th>
                  <th scope="col">Verdict</th>
                  <th scope="col">What it means</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">75–100</th>
                  <td>Ready to build</td>
                  <td>Build in small releases and measure against the baseline.</td>
                </tr>
                <tr>
                  <th scope="row">55–74</th>
                  <td>Pilot with guardrails</td>
                  <td>A time-boxed pilot, with a person reviewing every output.</td>
                </tr>
                <tr>
                  <th scope="row">35–54</th>
                  <td>Build the foundations first</td>
                  <td>Fix data, evaluation or ownership before choosing a model.</td>
                </tr>
                <tr>
                  <th scope="row">0–34</th>
                  <td>Not ready yet</td>
                  <td>Still an idea: define the problem and find an owner.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Four answers are <strong>blockers</strong>: no access to the data, serious harm with nobody checking,
            sensitive data with no legal review, and no owner. Any one of them sets the verdict to &ldquo;Fix the
            blockers first&rdquo;, however high the total, because each would stop the project on its own.
          </p>

          <h2>
            Why these six <em>areas</em>
          </h2>
          <ul>
            <li>
              <strong>Value:</strong> without a measured baseline and enough volume, nobody can show the AI was worth it.
            </li>
            <li>
              <strong>Data:</strong> a model can only be as good as the information it can reach, and access is the most
              common reason pilots stall.
            </li>
            <li>
              <strong>Task fit:</strong> today&apos;s models are strong at reading, summarising, drafting and classifying,
              and weak where an exact answer is needed every time with no check.
            </li>
            <li>
              <strong>Evaluation:</strong> real examples with known answers turn &ldquo;is it good enough?&rdquo; from a
              debate into a measurement.
            </li>
            <li>
              <strong>Risk:</strong> the cost of a wrong answer decides how much human review you need, and sensitive data
              decides who has to approve it.
            </li>
            <li>
              <strong>Ownership:</strong> AI changes how people work. Without an owner and users who want it, a working
              system still goes unused.
            </li>
          </ul>

          <h2>
            Tips from <em>practice</em>
          </h2>
          <ol>
            <li>
              Score it together with the business owner and two or three people who do the task today. Where you disagree
              is where the risk is.
            </li>
            <li>Be strict with yourself: a 3 or a 4 needs evidence, such as a measured baseline or a test set that exists.</li>
            <li>
              Score several candidate use cases and compare them. Start with the one that is most ready and valuable, not
              the most exciting.
            </li>
            <li>Score again after each piece of groundwork. The weakest areas should move first.</li>
            <li>
              A high score means the conditions are right, not that a model can do the task. The test set and a pilot
              prove that.
            </li>
            <li>
              Once it looks ready, check the business case with the{" "}
              <Link href="/tools/llm-cost-calculator" className="link">
                LLM cost &amp; ROI calculator
              </Link>{" "}
              and track what could go wrong in a{" "}
              <Link href="/tools/risk-register" className="link">
                risk register
              </Link>
              .
            </li>
          </ol>
          <p>
            Your answers are saved in this browser only, and nothing you type is sent anywhere. Use Print brief to save a
            one-page summary as a PDF, or Export CSV for a spreadsheet.
          </p>
        </>
      }
    >
      <AiReadiness />
    </ToolPage>
  );
}
