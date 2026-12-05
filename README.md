# aishwaryashukla.info

Personal portfolio of Aishwarya Shukla, a technology and AI leader in Hong Kong. It is built for two audiences: recruiters (experience, credentials, résumé) and prospective clients (live product work, services, contact).

Built with Next.js 16 (App Router), React 19 and CSS Modules, with no UI framework and no runtime dependencies beyond Next.

## Editing the site

Almost everything lives in **`src/content/site.ts`**:

| What | Where in `site.ts` |
| --- | --- |
| Name, headline, availability line, LinkedIn | `site`, `hero` |
| Headline numbers (15+, 40%, 3×, 6) | `highlights` |
| Featured case studies and client websites | `featuredProjects`, `moreProjects` |
| Career timeline | `experience` |
| Awards, education, certification | `credentials` |
| Services and engagement steps | `services`, `engagementSteps` |
| About text, facts and toolkit | `about` |
| Google Analytics measurement ID | `site.googleAnalyticsId` |

Other things you may want to change:

- **Screenshots**: `src/assets/work/`. Replace a file with the same name, keeping a 16:10 image about 1920×1200.
- **Portrait**: `src/assets/portrait.jpg` (4:5).
- **Résumé**: `public/Aishwarya-Shukla-Resume.pdf`. Set `site.resume` to `null` to hide every résumé button.
- **Contact form topics**: `src/content/contact.ts`.
- **Free tools** (project management, AI, and finance and risk): names, categories, descriptions and page titles are in `src/content/tools.ts`. Each tool has a page in `src/app/tools/<slug>/page.tsx` (the guide text lives there) and a component in `src/components/tools/`.
- **Colours, type and spacing**: the tokens at the top of `src/app/globals.css`, with a light and a dark theme.
- **Social share image and icons**: `src/app/opengraph-image.png`, `twitter-image.png`, `icon.png`, `apple-icon.png` and `favicon.ico`.

## Development

```bash
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm run lint
npm run build
```

## Environment variables

Copy `.env.example` to `.env.local`:

- `BREVO_API_KEY` sends contact form messages through Brevo (`src/app/api/contact/route.ts`).
- `NEXT_PUBLIC_GA_ID` is optional. It overrides `site.googleAnalyticsId` and is read at build time.

## Analytics

Google Analytics 4 loads on every page in production builds only, so `npm run dev` never counts as traffic. Besides page views, the site sends these events (never anything a visitor types):

| Event | When |
| --- | --- |
| `generate_lead` | The contact form is sent (with the chosen topic) |
| `pm_tool_use` | A visitor first edits a tool during a visit |
| `pm_tool_export` | A tool is exported (`format` is `csv`, or `print` for the AI readiness brief) |
| `pm_tool_example` / `pm_tool_clear` | "Load example" or "Start blank" is used |

Each `pm_tool_*` event has a `tool` parameter: `three_point_estimator`, `risk_register`, `monte_carlo_forecast`, `llm_cost_calculator`, `ai_readiness_scorecard` or `portfolio_risk`. The events keep their `pm_` names for every tool so the history in GA stays continuous. In GA these are reported as the custom dimensions "Tool" (`tool`) and "Enquiry topic" (`topic`).

### Leaving out your own visits

Open any page with `?exclude-me` (for example `https://aishwaryashukla.info/?exclude-me`) once in each browser and phone you use. From then on that browser's hits are tagged `traffic_type=internal`, which GA's active "Internal Traffic" data filter drops, whatever network you are on. A small notice confirms it. `?include-me` undoes it, and so does clearing the browser's site data. The logic is in `src/lib/analyticsExclusion.ts`.

## Deployment

The site builds as a standalone Docker image. See [DEPLOY.md](DEPLOY.md).
