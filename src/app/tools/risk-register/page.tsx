import Link from "next/link";

import RiskRegister from "@/components/tools/RiskRegister";
import ToolPage, { toolMetadata } from "@/components/tools/ToolPage";
import guide from "@/components/tools/ToolPage.module.css";
import { getTool } from "@/content/tools";
import { impactScale, probabilityScale, ratings, responses } from "@/lib/risk";

const tool = getTool("risk-register");

export const metadata = toolMetadata(tool);

export default function RiskRegisterPage() {
  return (
    <ToolPage
      tool={tool}
      title={
        <>
          Risk register <em>&amp; heat map.</em>
        </>
      }
      lead="A risk nobody owns is a risk nobody manages. Score each one by probability and impact, see where they cluster, and make sure every risk has an owner and a response."
      guide={
        <>
          <h2 id="guide-title">
            How the <em>scoring</em> works
          </h2>
          <p>
            Each risk gets two ratings from 1 to 5: how likely it is to happen, and how much damage it would do if it
            did. Multiply them for a score from 1 to 25, which places the risk on the 5×5 heat map.
          </p>
          <div className={guide.formula}>
            <p>
              Score = Probability × Impact <span>1 to 25</span>
            </p>
          </div>

          <div className={guide.tableWrap}>
            <table className={guide.table}>
              <caption>Probability</caption>
              <thead>
                <tr>
                  <th scope="col">Rating</th>
                  <th scope="col">Chance it happens</th>
                </tr>
              </thead>
              <tbody>
                {probabilityScale.map((item) => (
                  <tr key={item.value}>
                    <th scope="row">
                      {item.value} · {item.label}
                    </th>
                    <td>{item.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={guide.tableWrap}>
            <table className={guide.table}>
              <caption>Impact</caption>
              <thead>
                <tr>
                  <th scope="col">Rating</th>
                  <th scope="col">If it happens</th>
                </tr>
              </thead>
              <tbody>
                {impactScale.map((item) => (
                  <tr key={item.value}>
                    <th scope="row">
                      {item.value} · {item.label}
                    </th>
                    <td>{item.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            These definitions are a starting point. Agree your own with the project sponsor, ideally in numbers: what
            a &ldquo;major&rdquo; delay or overspend means for this project.
          </p>

          <div className={guide.tableWrap}>
            <table className={guide.table}>
              <caption>What the score means</caption>
              <thead>
                <tr>
                  <th scope="col">Rating</th>
                  <th scope="col">Score</th>
                  <th scope="col">What to do</th>
                </tr>
              </thead>
              <tbody>
                {[...ratings].reverse().map((item) => (
                  <tr key={item.key}>
                    <th scope="row">{item.label}</th>
                    <td>{item.range}</td>
                    <td>{item.advice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>
            Choosing a <em>response</em>
          </h2>
          <ul>
            {responses.map((item) => (
              <li key={item.value}>
                <strong>{item.value}:</strong> {item.detail}
              </li>
            ))}
          </ul>

          <h2>
            Tips from <em>practice</em>
          </h2>
          <ol>
            <li>
              Write risks as cause, event and effect: &ldquo;Because the vendor hasn&apos;t confirmed a date, the API
              may arrive late, delaying integration testing.&rdquo; Vague risks get vague responses.
            </li>
            <li>Give every risk exactly one owner: a named person, not a team.</li>
            <li>
              Review the register on a fixed rhythm, weekly or at each sprint review, and re-score what has changed.
            </li>
            <li>
              Close risks rather than deleting them. Closed risks are the raw material for lessons learned.
            </li>
            <li>
              The heat map starts a conversation; it doesn&apos;t end one. A low-probability, severe-impact risk can
              deserve more attention than its score suggests.
            </li>
            <li>
              Uncertainty in the schedule belongs in the estimate too: the{" "}
              <Link href="/tools/three-point-estimator" className="link">
                three-point estimator
              </Link>{" "}
              turns it into a confidence range.
            </li>
          </ol>
          <p>
            Your register is saved in this browser only, and nothing you type is sent anywhere. Use Export CSV to share
            it or open it in Excel or Google Sheets.
          </p>
        </>
      }
    >
      <RiskRegister />
    </ToolPage>
  );
}
