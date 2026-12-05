import Link from "next/link";

import Forecast from "@/components/tools/Forecast";
import ToolPage, { toolMetadata } from "@/components/tools/ToolPage";
import guide from "@/components/tools/ToolPage.module.css";
import { getTool } from "@/content/tools";

const tool = getTool("monte-carlo-forecast");

export const metadata = toolMetadata(tool);

export default function MonteCarloForecastPage() {
  return (
    <ToolPage
      tool={tool}
      title={
        <>
          Monte Carlo <em>forecast.</em>
        </>
      }
      lead="Stop asking the team to estimate and look at what they actually deliver. Paste a few weeks of throughput and see when the remaining work is likely to be done, or how much fits before a date, backed by 10,000 simulated futures."
      guide={
        <>
          <h2 id="guide-title">
            How the <em>forecast</em> works
          </h2>
          <p>
            A Monte Carlo simulation answers a question about the future by playing it out many times with realistic
            randomness. Here, the randomness comes from your own history: how many items the team finished in each recent
            week. Each simulated future goes like this:
          </p>
          <div className={guide.formula}>
            <p>
              Pick one of your past weeks at random <span>any week, each equally likely</span>
            </p>
            <p>
              Add its throughput to the work done <span>that&apos;s one week of the future</span>
            </p>
            <p>
              Repeat until the items left are done <span>count the weeks it took</span>
            </p>
          </div>
          <p>
            Do that 10,000 times and you get 10,000 possible finish weeks. If 8,500 of them finish within 11 weeks, you
            have an 85% chance of being done within 11 weeks. The &quot;How many by a date?&quot; question works the same
            way in reverse: replay the weeks until the date, 10,000 times, and count the items finished in each run.
          </p>
          <p>
            Because it replays real weeks, the forecast already includes the things estimates leave out: meetings,
            support work, sick days, holidays and the week everything got blocked. That is why it is usually more
            accurate than adding up estimates, and it takes seconds rather than a planning session.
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
                  <th scope="col">What it means</th>
                  <th scope="col">Use it for</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">50%</th>
                  <td>Half the futures finish by then</td>
                  <td>Never a commitment. It&apos;s a coin toss.</td>
                </tr>
                <tr>
                  <th scope="row">70%</th>
                  <td>Seven in ten finish by then</td>
                  <td>Internal planning and stretch goals.</td>
                </tr>
                <tr>
                  <th scope="row">85%</th>
                  <td>All but about one in seven finish by then</td>
                  <td>Dates you commit to stakeholders. The usual standard.</td>
                </tr>
                <tr>
                  <th scope="row">95%</th>
                  <td>Only one in twenty runs later</td>
                  <td>Contracts, launches and fixed external deadlines.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The tool also shows what the usual shortcut, the work left divided by the average week, would have promised,
            and how often that date actually holds. It is typically close to a coin toss, because averages hide the slow
            weeks.
          </p>

          <h2>
            Tips from <em>practice</em>
          </h2>
          <ol>
            <li>
              Use 8 to 12 recent weeks. Older data describes a team and a process that may no longer exist; much less
              gives the simulation too little to work with.
            </li>
            <li>
              Count &quot;done&quot; the same way in both places. If throughput counts stories that reached production,
              count the items left the same way.
            </li>
            <li>
              Keep the zero weeks. Holidays and blocked weeks happen again, and leaving them out makes the forecast
              optimistic.
            </li>
            <li>
              Items don&apos;t need to be the same size, but split anything much bigger than usual before forecasting,
              or count it as several items.
            </li>
            <li>
              Allow for scope growth. Work is discovered as it is built; 10% to 25% is typical for a product backlog.
            </li>
            <li>
              If the team has changed size or way of working, use only the weeks since the change. A brand-new team
              with no history can start with the{" "}
              <Link href="/tools/three-point-estimator" className="link">
                three-point estimator
              </Link>
              .
            </li>
            <li>
              Re-run it every week with the latest numbers and share the 85% date. Watching how it moves is an early
              warning that beats any status report, and the{" "}
              <Link href="/tools/risk-register" className="link">
                risk register
              </Link>{" "}
              is the place to explain why.
            </li>
          </ol>
          <p>
            Your numbers are saved in this browser only, and nothing you type is sent anywhere. Use Export CSV to take the
            forecast, including the week-by-week odds, into Excel or Google Sheets.
          </p>
        </>
      }
    >
      <Forecast />
    </ToolPage>
  );
}
