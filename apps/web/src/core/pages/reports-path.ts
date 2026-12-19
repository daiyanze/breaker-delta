/** The reports (`reports.tsx`): the overview, a kind's latest report, and one period's. Apart from the pages so `files.ts` can list them. */
export const REPORTS_PATH = "/reports";

/** A kind's latest report, or one period's. */
export const reportPath = (kind: string, period?: string): string =>
  period === undefined ? `${REPORTS_PATH}/${kind}` : `${REPORTS_PATH}/${kind}/${period}`;
