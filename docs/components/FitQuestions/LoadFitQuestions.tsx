"use client";

import dynamic from "next/dynamic";

/**
 * The worked questions, loaded on their page alone. One route serves every MDX page, so
 * a client component one page imports loads on all of them; these import the agent
 * tools' engine, which a docs page loads only when an agent first calls a tool
 * (`e2e/specs/agent-tools.spec.ts`), and the preview's renderer (`DrawnLayout`).
 */
export const FitQuestions = dynamic(
  () => import("./FitQuestions").then((module) => module.FitQuestions),
  { ssr: false },
);
