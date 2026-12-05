/**
 * AI use-case readiness: twelve questions in six areas, each answered on a
 * 0–4 scale whose steps describe what that level looks like in practice.
 * Some answers are blockers: they stop a use case whatever its total score.
 */

export type Question = {
  id: string;
  question: string;
  /** Five answers, from 0 (not ready) to 4 (ready). */
  options: [string, string, string, string, string];
  /** What to do when the answer is low. */
  advice: string;
  /** Shown when the answer is 0 and that alone should stop the build. */
  blocker?: string;
};

export type Area = { id: string; name: string; questions: Question[] };

export const areas: Area[] = [
  {
    id: "value",
    name: "Value",
    questions: [
      {
        id: "value",
        question: "How clearly is the value defined?",
        options: [
          "It's an idea. Nobody has named the problem it solves.",
          "There's a problem, but no measure of how big it is.",
          "We know roughly how much time or money it costs today.",
          "We have a measured baseline, such as hours a week or an error rate.",
          "A measured baseline, a target, and an owner who will sign off the benefit.",
        ],
        advice:
          "Measure today's baseline for two weeks (volume, time per task, error rate) and agree a target. Without it, nobody can show the AI helped.",
      },
      {
        id: "volume",
        question: "How often does the task happen?",
        options: [
          "A few times a year.",
          "A few times a month.",
          "Every week.",
          "Every day, by several people.",
          "Hundreds or thousands of times a week.",
        ],
        advice:
          "Rare tasks seldom repay the cost of building and running an AI system. Look for a higher-volume version of the problem, or solve it with a template or checklist instead.",
      },
    ],
  },
  {
    id: "data",
    name: "Data",
    questions: [
      {
        id: "access",
        question: "Can the AI get the information it needs?",
        options: [
          "No. It's in people's heads or in systems we can't connect to.",
          "Partly. Some of it sits in documents scattered across drives and inboxes.",
          "Mostly, but getting it out needs manual exports.",
          "Yes, through an API or database, with a few gaps.",
          "Yes, through APIs, with permissions that match who may see what.",
        ],
        advice:
          "List the documents and systems each answer depends on, and who is allowed to see them. Data access is the most common reason AI pilots stall.",
        blocker: "The AI can't reach the information it needs.",
      },
      {
        id: "quality",
        question: "How reliable is that information?",
        options: [
          "We don't know, or we know it's out of date.",
          "Often inconsistent or duplicated.",
          "Usable, with known gaps.",
          "Mostly current and consistent.",
          "Owned, current and checked regularly.",
        ],
        advice:
          "Give the source content an owner and fix the worst gaps first. A model repeats out-of-date or contradictory material with complete confidence.",
      },
    ],
  },
  {
    id: "fit",
    name: "Task fit",
    questions: [
      {
        id: "fit",
        question: "What kind of work is it?",
        options: [
          "Exact calculations or decisions that must be right every time, with no one checking.",
          "Open-ended judgement with no agreed right answer.",
          "A mix of judgement and routine language work.",
          "Mostly reading, summarising, drafting or classifying text.",
          "Language work with a clear, checkable answer, such as extracting fields or routing requests.",
        ],
        advice:
          "Split the task: let the model read, draft and classify, keep calculations in ordinary code, and leave final decisions with people.",
      },
      {
        id: "stability",
        question: "How stable is the process?",
        options: [
          "It changes constantly, and nobody documents it.",
          "It changes often, and the rules live in people's heads.",
          "Fairly stable, with undocumented exceptions.",
          "Stable and mostly documented.",
          "Stable and documented, with the exceptions listed.",
        ],
        advice:
          "Write down the process and its exceptions before building. If the experts can't agree how the task is done, there's nothing to test the AI against.",
      },
    ],
  },
  {
    id: "evaluation",
    name: "Evaluation",
    questions: [
      {
        id: "examples",
        question: "Do you have examples of good output?",
        options: [
          "None.",
          "A handful, in people's heads.",
          "Some documented examples.",
          "Dozens of real cases with the correct answer.",
          "A labelled test set of 100 or more real cases, including the hard ones.",
        ],
        advice:
          "Collect 50 to 100 real cases with the correct answer before you build. They become your test set, and they settle \"is it good enough?\" with evidence instead of opinion.",
      },
      {
        id: "measure",
        question: "How will you know it's working once it's live?",
        options: [
          "We'll ask people whether they like it.",
          "We'll spot-check now and then.",
          "We'll track usage and a satisfaction score.",
          "We'll check accuracy on a regular sample against the baseline.",
          "Automated evaluations on every change, plus user feedback reviewed weekly.",
        ],
        advice:
          "Agree an accuracy measure and review a sample of outputs every week. Models, prompts and data all drift, so quality has to be watched, not assumed.",
      },
    ],
  },
  {
    id: "risk",
    name: "Risk",
    questions: [
      {
        id: "impact",
        question: "What happens when the AI gets it wrong?",
        options: [
          "Direct harm to customers or money lost, and nobody checks before it goes out.",
          "Serious harm, caught only sometimes.",
          "A noticeable cost, usually caught by a person.",
          "Minor rework; a person reviews every output.",
          "Trivial and easy to undo.",
        ],
        advice:
          "Keep a person in the loop for every output until accuracy is proven, and limit what the AI can do on its own, such as sending, paying or deleting.",
        blocker: "Mistakes would cause real harm and nobody checks the output.",
      },
      {
        id: "compliance",
        question: "Does it use personal, confidential or regulated data?",
        options: [
          "Yes, and legal or compliance haven't been asked.",
          "Yes, and that conversation has only just started.",
          "Yes, and an approval process is under way.",
          "Yes, approved with conditions we can meet.",
          "No sensitive data, or fully approved.",
        ],
        advice:
          "Bring in legal, compliance and security now, with a one-page description of the data flow and the model provider's terms. Late approval is a common reason launches get cancelled.",
        blocker: "Sensitive data, with no legal or compliance review.",
      },
    ],
  },
  {
    id: "ownership",
    name: "Ownership",
    questions: [
      {
        id: "owner",
        question: "Who owns the outcome?",
        options: [
          "Nobody, yet.",
          "An enthusiast, in their spare time.",
          "A sponsor, but no team or budget.",
          "A named owner with a budget.",
          "A business owner with a budget, plus a product and engineering team.",
        ],
        advice:
          "Find a business owner who feels the problem and will be measured on the result, not only a technical sponsor.",
        blocker: "No one owns the outcome.",
      },
      {
        id: "adoption",
        question: "Will the people affected change how they work?",
        options: [
          "They don't know about it, or they're against it.",
          "They've heard of it but haven't been involved.",
          "They're open to it.",
          "A few of them are helping to design it.",
          "They're co-designing it, and it will sit inside the tools they already use.",
        ],
        advice:
          "Involve two or three of the people who do the task today from the first week, and build the AI into the tools they already use rather than a new screen.",
      },
    ],
  },
];

export const questions = areas.flatMap((area) => area.questions);

/** The score from which an area, or the whole use case, counts as ready. */
export const READY_SCORE = 75;
export const questionIds = questions.map((question) => question.id);

export type Answers = Record<string, number | undefined>;

/** The example: an assistant that sorts customer emails and drafts replies. */
export const exampleUseCase = {
  name: "Customer email triage",
  problem: "Sort incoming customer emails by topic and urgency, and draft replies for agents to approve.",
  answers: {
    value: 3,
    volume: 4,
    access: 3,
    quality: 2,
    fit: 4,
    stability: 3,
    examples: 1,
    measure: 2,
    impact: 3,
    compliance: 2,
    owner: 3,
    adoption: 2,
  } as Answers,
};

export type Verdict = { key: "blocked" | "ready" | "pilot" | "foundations" | "early"; title: string; text: string };

export const verdicts: Record<Verdict["key"], Verdict> = {
  blocked: {
    key: "blocked",
    title: "Fix the blockers first",
    text: "Something on its own would stop this use case, however good the rest looks. Clear it before spending on a build.",
  },
  ready: {
    key: "ready",
    title: "Ready to build",
    text: "The foundations are in place. Build it in small releases, measure against the baseline, and widen the rollout as the evidence comes in.",
  },
  pilot: {
    key: "pilot",
    title: "Pilot with guardrails",
    text: "Worth a time-boxed pilot with a person reviewing every output, while you close the gaps below.",
  },
  foundations: {
    key: "foundations",
    title: "Build the foundations first",
    text: "The idea may be good, but the data, evaluation or ownership isn't there yet. Fix those before choosing a model.",
  },
  early: {
    key: "early",
    title: "Not ready yet",
    text: "This is still an idea. Define the problem and its value, and find an owner, before any technical work.",
  },
};

export type Assessment = {
  answered: number;
  total: number;
  /** 0–100 for each area, or null while any of its questions is unanswered. */
  areaScores: { id: string; name: string; score: number | null }[];
  /** 0–100 over the questions answered so far. */
  score: number | null;
  blockers: { id: string; text: string }[];
  /** Null until every question is answered. */
  verdict: Verdict | null;
  /** The weakest answers (2 or lower), lowest first, with what to do about them. */
  advice: { id: string; question: string; score: number; text: string }[];
};

export function assess(answers: Answers): Assessment {
  const answeredQuestions = questions.filter((question) => answers[question.id] !== undefined);
  const areaScores = areas.map((area) => {
    const values = area.questions.map((question) => answers[question.id]);
    const complete = values.every((value) => value !== undefined);
    const sum = values.reduce<number>((total, value) => total + (value ?? 0), 0);
    return { id: area.id, name: area.name, score: complete ? (sum / (area.questions.length * 4)) * 100 : null };
  });
  const score = answeredQuestions.length
    ? (answeredQuestions.reduce((total, question) => total + (answers[question.id] ?? 0), 0) / (answeredQuestions.length * 4)) * 100
    : null;
  const blockers = questions
    .filter((question) => question.blocker && answers[question.id] === 0)
    .map((question) => ({ id: question.id, text: question.blocker as string }));

  let verdict: Verdict | null = null;
  if (answeredQuestions.length === questions.length && score !== null) {
    if (blockers.length) verdict = verdicts.blocked;
    else if (score >= READY_SCORE) verdict = verdicts.ready;
    else if (score >= 55) verdict = verdicts.pilot;
    else if (score >= 35) verdict = verdicts.foundations;
    else verdict = verdicts.early;
  }

  const advice = answeredQuestions
    .map((question, order) => ({ question, order, value: answers[question.id] ?? 0 }))
    .filter((item) => item.value <= 2)
    .sort((a, b) => a.value - b.value || a.order - b.order)
    .map(({ question, value }) => ({ id: question.id, question: question.question, score: value, text: question.advice }));

  return {
    answered: answeredQuestions.length,
    total: questions.length,
    areaScores,
    score,
    blockers,
    verdict,
    advice,
  };
}
