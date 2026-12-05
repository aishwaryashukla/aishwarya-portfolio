import Link from "next/link";

import LlmCost from "@/components/tools/LlmCost";
import ToolPage, { toolMetadata } from "@/components/tools/ToolPage";
import guide from "@/components/tools/ToolPage.module.css";
import { getTool } from "@/content/tools";
import { PRICES_AS_OF } from "@/lib/llmCost";

const tool = getTool("llm-cost-calculator");

export const metadata = toolMetadata(tool);

export default function LlmCostCalculatorPage() {
  return (
    <ToolPage
      tool={tool}
      title={
        <>
          LLM cost &amp; <em>ROI.</em>
        </>
      }
      lead="Most AI business cases argue about the model price, which is rarely what decides them. Put in the workload, the model and the people time involved to see the monthly bill, the payback period and which assumption matters most."
      guide={
        <>
          <h2 id="guide-title">
            How the <em>calculation</em> works
          </h2>
          <p>
            Language models charge per token, a chunk of text about three-quarters of a word long. Input tokens (your
            instructions, the documents and the question) and output tokens (the answer) have different prices, and input
            the provider has cached from an earlier call costs a fraction of the normal rate.
          </p>
          <div className={guide.formula}>
            <p>
              Model cost per task = calls × (input × price + cached input × cached price + output × price) ÷ 1,000,000{" "}
              <span>plus the retries and checks allowance</span>
            </p>
            <p>
              Saving per task = automated share × (manual cost − review cost) − model cost{" "}
              <span>manual cost = minutes × hourly cost</span>
            </p>
            <p>
              Net benefit a month = tasks × saving per task − platform cost <span>at full volume</span>
            </p>
          </div>
          <p>
            Every task goes through the model. The share the AI handles needs only a short review; the rest still need
            the full manual effort, so their model cost is spent without a saving. After launch, volume grows in a
            straight line over the ramp-up months, and the build cost is paid back from the monthly net benefit.
          </p>

          <h2>
            Tokens in <em>practice</em>
          </h2>
          <div className={guide.tableWrap}>
            <table className={`${guide.table} ${guide.wrapRows}`}>
              <caption>Rough token counts for English text</caption>
              <thead>
                <tr>
                  <th scope="col">Content</th>
                  <th scope="col">Tokens</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">A short email</th>
                  <td>200–400</td>
                </tr>
                <tr>
                  <th scope="row">A page of text, about 500 words</th>
                  <td>about 700</td>
                </tr>
                <tr>
                  <th scope="row">Instructions, policies and examples in a prompt</th>
                  <td>1,000–5,000</td>
                </tr>
                <tr>
                  <th scope="row">A 20-page contract</th>
                  <td>about 15,000</td>
                </tr>
                <tr>
                  <th scope="row">A drafted reply or summary</th>
                  <td>200–500</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Agents need more care. Each step re-sends the conversation so far, so input per call grows as the task goes
            on. Measure tokens per completed task from your logs rather than estimating per call.
          </p>

          <h2>
            Tips from <em>practice</em>
          </h2>
          <ol>
            <li>
              Time a sample of real tasks before you build. Guesses of &ldquo;minutes per task&rdquo; are often out by a
              factor of two, and that one number can carry the whole business case.
            </li>
            <li>
              The share of tasks automated usually matters more than the model price. Use the share you can show on a
              test set of real cases, not the one you hope for.
            </li>
            <li>
              Review time isn&apos;t free. A one-minute check on a four-minute task removes a quarter of the saving, so
              design the review screen as carefully as the prompt.
            </li>
            <li>
              Put the parts of the prompt that repeat (instructions, policies, examples) first, so the provider can cache
              them. Cached input costs 90% or more less than fresh input.
            </li>
            <li>
              Budget for evaluation and monitoring in the platform cost. Quality drifts as data and models change, and
              someone has to watch it.
            </li>
            <li>
              Model prices fall quickly. The presets are list prices from {PRICES_AS_OF}; re-run the numbers with your
              provider&apos;s current prices before you commit a budget.
            </li>
            <li>
              Cost is only half the question. Before building, check the use case is ready with the{" "}
              <Link href="/tools/ai-readiness-scorecard" className="link">
                AI readiness scorecard
              </Link>
              .
            </li>
          </ol>
          <p>
            Your numbers are saved in this browser only, and nothing you type is sent anywhere. Use Export CSV to take the
            business case into Excel or Google Sheets.
          </p>
        </>
      }
    >
      <LlmCost />
    </ToolPage>
  );
}
