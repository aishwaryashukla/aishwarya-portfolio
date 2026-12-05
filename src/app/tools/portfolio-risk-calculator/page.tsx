import Link from "next/link";

import PortfolioRisk from "@/components/tools/PortfolioRisk";
import ToolPage, { toolMetadata } from "@/components/tools/ToolPage";
import guide from "@/components/tools/ToolPage.module.css";
import { getTool } from "@/content/tools";

const tool = getTool("portfolio-risk-calculator");

export const metadata = toolMetadata(tool);

export default function PortfolioRiskPage() {
  return (
    <ToolPage
      tool={tool}
      title={
        <>
          Portfolio risk <em>explainer.</em>
        </>
      }
      lead="Where does a portfolio's risk really come from? Enter holdings, volatilities and correlations to see how much it could lose, which holdings drive that risk and how much diversification helps. It's built for learning, and it isn't investment advice."
      guide={
        <>
          <h2 id="guide-title">
            How the risk is <em>measured</em>
          </h2>
          <p>
            This is the variance–covariance model, the textbook starting point for portfolio risk. Each holding has a
            weight, a yearly volatility and a correlation with every other holding.
          </p>
          <div className={guide.formula}>
            <p>
              Volatility = √(a² + b² + 2 × correlation × a × b){" "}
              <span>for two holdings, where a and b are each one&apos;s weight × volatility</span>
            </p>
            <p>
              VaR = z × volatility × √(days ÷ 252) × value <span>z = 1.645 at 95%, 2.326 at 99%</span>
            </p>
            <p>
              Expected shortfall = volatility × √(days ÷ 252) × value × φ(z) ÷ (1 − confidence){" "}
              <span>the average loss beyond VaR; φ(z) is the bell curve&apos;s height at z</span>
            </p>
            <p>
              Share of risk = weight × covariance with the portfolio ÷ portfolio variance <span>adds up to 100%</span>
            </p>
          </div>
          <p>
            With more holdings, the volatility formula adds the same term for every pair. Volatilities only add up in
            full when correlations are 1. Anything less and the ups of one holding partly offset the downs of another,
            which is the diversification benefit: the gap between the weighted average of the volatilities and the
            portfolio&apos;s own.
          </p>

          <h2>
            How to read the <em>result</em>
          </h2>
          <div className={guide.tableWrap}>
            <table className={guide.table}>
              <caption>The measures</caption>
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  <th scope="col">What it tells you</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Volatility</th>
                  <td>How much the value typically swings in a year, as a percentage.</td>
                </tr>
                <tr>
                  <th scope="row">Value at risk</th>
                  <td>A loss you shouldn&apos;t exceed in 19 periods out of 20 (at 95%). It says nothing about the 20th.</td>
                </tr>
                <tr>
                  <th scope="row">Expected shortfall</th>
                  <td>The average loss in that bad 20th period: the question VaR leaves unanswered.</td>
                </tr>
                <tr>
                  <th scope="row">Share of risk</th>
                  <td>How much of the portfolio&apos;s volatility each holding is responsible for.</td>
                </tr>
                <tr>
                  <th scope="row">Diversification benefit</th>
                  <td>How much risk the mix removes compared with holding the same volatilities with nothing offsetting.</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2>
            Where the model <em>falls short</em>
          </h2>
          <ul>
            <li>
              <strong>Fat tails:</strong> real markets have far more extreme days than a bell curve predicts, so VaR from
              this model understates the worst losses.
            </li>
            <li>
              <strong>Unsteady correlations:</strong> correlations tend to rise in a sell-off, just when diversification
              is needed most. The crisis column shows what that does.
            </li>
            <li>
              <strong>Square-root-of-time scaling:</strong> it assumes each day is independent of the last, which breaks
              down when markets trend or panic.
            </li>
            <li>
              <strong>What it leaves out:</strong> expected returns, currency, liquidity, leverage and options, which
              behave very differently from a straight holding.
            </li>
          </ul>
          <p>
            That&apos;s why risk teams use this model alongside historical simulation, Monte Carlo methods and stress
            tests, rather than on its own.
          </p>

          <h2>
            Tips from <em>practice</em>
          </h2>
          <ol>
            <li>
              Look at the share of risk, not the share of money. In a typical 60/40 portfolio, equities carry around 90%
              of the risk.
            </li>
            <li>
              Take volatilities and correlations from a long history that includes at least one crisis, not just the
              calm years.
            </li>
            <li>Always read value at risk together with expected shortfall and a stress scenario.</li>
            <li>Compare 95% with 99%, and a month with a year, to see how quickly the numbers grow.</li>
            <li>
              The same idea, that risks add up to less than their sum unless they move together, is behind the project
              total in the{" "}
              <Link href="/tools/three-point-estimator" className="link">
                three-point estimator
              </Link>
              .
            </li>
          </ol>
          <p>
            This tool is for education only. It doesn&apos;t know your circumstances and isn&apos;t investment advice, a
            recommendation or a forecast. Your portfolio is saved in this browser only, and nothing you type is sent
            anywhere.
          </p>
        </>
      }
    >
      <PortfolioRisk />
    </ToolPage>
  );
}
