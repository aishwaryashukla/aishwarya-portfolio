import Link from "next/link";

import Estimator from "@/components/tools/Estimator";
import ToolPage, { toolMetadata } from "@/components/tools/ToolPage";
import guide from "@/components/tools/ToolPage.module.css";
import { getTool } from "@/content/tools";

const tool = getTool("three-point-estimator");

export const metadata = toolMetadata(tool);

export default function ThreePointEstimatorPage() {
  return (
    <ToolPage
      tool={tool}
      title={
        <>
          Three-point <em>estimator.</em>
        </>
      }
      lead="A single number hides how uncertain an estimate really is. Give each task a best, likely and worst case, and get an expected total, a confidence range and your odds of hitting a deadline."
      guide={
        <>
          <h2 id="guide-title">
            How the <em>estimate</em> works
          </h2>
          <p>
            Three-point estimating comes from PERT, the Program Evaluation and Review Technique. Instead of one number,
            you give each task three:
          </p>
          <ul>
            <li>
              <strong>Optimistic (O):</strong> the best realistic case, if everything goes right.
            </li>
            <li>
              <strong>Most likely (M):</strong> what you&apos;d expect under normal conditions.
            </li>
            <li>
              <strong>Pessimistic (P):</strong> the worst realistic case, if the usual things go wrong. Not a
              disaster scenario.
            </li>
          </ul>
          <p>Each task&apos;s expected duration weights the most likely case four times as heavily as the extremes:</p>
          <div className={guide.formula}>
            <p>
              Expected = (O + 4M + P) ÷ 6 <span>for each task</span>
            </p>
            <p>
              σ = (P − O) ÷ 6 <span>its standard deviation</span>
            </p>
            <p>
              Total = ΣExpected, σ<sub>total</sub> = √(Σσ²) <span>for the whole project</span>
            </p>
          </div>
          <p>
            Expected durations add up directly. Uncertainty doesn&apos;t: some tasks run long while others run short,
            so the project&apos;s spread is the square root of the summed variances. Once you have more than a handful
            of tasks, the total is close to a normal distribution, and that is what gives the confidence levels.
          </p>

          <h2>
            How to read the <em>result</em>
          </h2>
          <div className={guide.tableWrap}>
            <table className={guide.table}>
              <caption>Confidence levels</caption>
              <thead>
                <tr>
                  <th scope="col">Confidence</th>
                  <th scope="col">Formula</th>
                  <th scope="col">Use it for</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">50%</th>
                  <td>Total</td>
                  <td>Planning the team&apos;s work. Half the time you&apos;ll beat it.</td>
                </tr>
                <tr>
                  <th scope="row">80%</th>
                  <td>Total + 0.84σ</td>
                  <td>Internal milestones.</td>
                </tr>
                <tr>
                  <th scope="row">90%</th>
                  <td>Total + 1.28σ</td>
                  <td>Dates you commit to stakeholders.</td>
                </tr>
                <tr>
                  <th scope="row">95%</th>
                  <td>Total + 1.64σ</td>
                  <td>Fixed external deadlines and contracts.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The gap between the 50% and 90% figures is your contingency. Showing it as a range, rather than padding
            each task quietly, makes the buffer visible and easier to defend.
          </p>

          <h2>
            Tips from <em>practice</em>
          </h2>
          <ol>
            <li>Estimate effort with the people who will do the work, and agree the unit (hours, days or weeks) first.</li>
            <li>Break down any task that is bigger than about two weeks. Large tasks hide most of the risk.</li>
            <li>
              If a task&apos;s pessimistic case is more than three times its optimistic case, nobody understands it yet.
              Run a short spike before committing to it.
            </li>
            <li>
              The totals assume tasks happen one after another. For parallel work, enter only the tasks on the critical
              path, the longest chain of dependent work.
            </li>
            <li>
              The model treats tasks as independent. Shared risks, such as a key person leaving or a late vendor, move
              many tasks at once, so keep a{" "}
              <Link href="/tools/risk-register" className="link">
                risk register
              </Link>{" "}
              alongside your estimate.
            </li>
            <li>
              Re-estimate as work completes. Ranges should narrow as the project goes on. Once the team has a few weeks
              of delivery data, a{" "}
              <Link href="/tools/monte-carlo-forecast" className="link">
                Monte Carlo forecast
              </Link>{" "}
              from real throughput is usually more accurate than any estimate.
            </li>
          </ol>
          <p>
            Your tasks are saved in this browser only, and nothing you type is sent anywhere. Use Export CSV to open the
            estimate in Excel or Google Sheets.
          </p>
        </>
      }
    >
      <Estimator />
    </ToolPage>
  );
}
