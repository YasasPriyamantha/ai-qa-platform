/** Playwright colours its error text; the ANSI escape sequences are removed before storing or printing it. */
export const stripAnsi = (text: string) => text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');
