import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ArrowRight, ArrowUpRight } from "@/components/Icons";
import { site } from "@/content/site";
import { categories, toolPath, tools, type Tool } from "@/content/tools";
import styles from "./ToolPage.module.css";

/** Page metadata for a tool, with its own canonical URL and share card text. */
export function toolMetadata(tool: Tool): Metadata {
  const path = toolPath(tool);
  return {
    title: tool.seoTitle,
    description: tool.description,
    keywords: [...tool.tags, categories[tool.category].keyword, "free tool", tool.name],
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      siteName: site.name,
      title: tool.seoTitle,
      description: tool.description,
      locale: "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: tool.seoTitle,
      description: tool.description,
    },
  };
}

function jsonLd(tool: Tool) {
  const url = `${site.url}${toolPath(tool)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: tool.name,
        url,
        description: tool.description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        creator: { "@type": "Person", name: site.name, url: site.url },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          { "@type": "ListItem", position: 2, name: `${categories[tool.category].label} tools`, item: `${site.url}/#tools` },
          { "@type": "ListItem", position: 3, name: tool.name, item: url },
        ],
      },
    ],
  };
}

const promises = ["Free", "No sign-up", "Saves in your browser", "Exports to CSV"];

type Props = {
  tool: Tool;
  title: ReactNode;
  lead: ReactNode;
  /** The interactive tool. */
  children: ReactNode;
  /** "How it works" article shown under the tool. */
  guide: ReactNode;
};

export default function ToolPage({ tool, title, lead, children, guide }: Props) {
  const number = tools.indexOf(tool) + 1;
  const category = categories[tool.category];
  // Tools from the same area first, then the rest.
  const others = [
    ...tools.filter((item) => item !== tool && item.category === tool.category),
    ...tools.filter((item) => item.category !== tool.category),
  ].slice(0, 4);

  return (
    <main id="main" className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(tool)).replace(/</g, "\\u003c") }}
      />

      <header className={`container ${styles.hero}`}>
        <nav aria-label="Breadcrumb">
          <ol className={styles.crumbs}>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href="/#tools">{category.label}</Link>
            </li>
            <li aria-current="page">{tool.name}</li>
          </ol>
        </nav>

        <div className={styles.heroGrid}>
          <div>
            <p className={`label ${styles.kicker}`}>
              <span>Tool {String(number).padStart(2, "0")}</span> {category.label}
            </p>
            <h1 className={`display ${styles.title}`}>{title}</h1>
          </div>
          <div className={styles.heroSide}>
            <p className={styles.lead}>{lead}</p>
            <ul className={styles.promises} aria-label="About this tool">
              {promises.map((item) => (
                <li key={item} className="chip">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </header>

      <section className={`container ${styles.tool}`} aria-label={tool.name}>
        {children}
      </section>

      <div className={`container ${styles.guide}`}>
        <article className={styles.prose}>{guide}</article>

        <aside className={styles.aside} aria-label="More from Aishwarya">
          <div className={styles.asideCard}>
            <p className="label">More tools</p>
            <ul className={styles.otherTools}>
              {others.map((item) => (
                <li key={item.slug}>
                  <Link href={toolPath(item)} className={styles.otherTool}>
                    <span className={`display ${styles.otherName}`}>{item.name}</span>
                    <span className={styles.otherSummary}>{item.summary}</span>
                    <span className={styles.otherCta}>
                      Open the tool
                      <ArrowRight />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={`${styles.asideCard} ${styles.helpCard}`}>
            <p className={`label ${styles.helpLabel}`}>Need a hand?</p>
            <p className={`display ${styles.helpTitle}`}>
              Planning a data, AI or product delivery? <em>Let&apos;s talk.</em>
            </p>
            <p className={styles.helpText}>
              I&apos;ve spent 15+ years delivering data platforms, analytics and AI for investment teams, and I take on
              select projects and advisory work.
            </p>
            <div className={styles.helpActions}>
              <Link href="/#contact" className="btn btn-accent">
                Get in touch
                <ArrowRight />
              </Link>
              <a href={site.linkedin} className={`link ${styles.helpLink}`} target="_blank" rel="noreferrer">
                LinkedIn
                <ArrowUpRight />
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
