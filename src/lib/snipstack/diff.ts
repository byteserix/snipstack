export interface DiffLine {
  kind: "same" | "add" | "remove";
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffSummary {
  added: number;
  removed: number;
  unchanged: number;
}

/**
 * Pure LCS line-by-line diff used to compare snippet revisions in History view and CLI.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split(/\r?\n/);
  const b = newText.split(/\r?\n/);

  const m = a.length;
  const n = b.length;

  // Guard against extreme pathological files with a simple fallback
  if (m * n > 250_000) {
    const out: DiffLine[] = [];
    const max = Math.max(m, n);
    for (let i = 0; i < max; i += 1) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ kind: "same", text: a[i], oldLine: i + 1, newLine: i + 1 });
      } else {
        if (i < m) out.push({ kind: "remove", text: a[i], oldLine: i + 1 });
        if (i < n) out.push({ kind: "add", text: b[i], newLine: i + 1 });
      }
    }
    return out;
  }

  // Build DP table bottom-up
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ kind: "same", text: a[i], oldLine: i + 1, newLine: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ kind: "remove", text: a[i], oldLine: i + 1 });
      i += 1;
    } else {
      lines.push({ kind: "add", text: b[j], newLine: j + 1 });
      j += 1;
    }
  }
  while (i < m) {
    lines.push({ kind: "remove", text: a[i], oldLine: i + 1 });
    i += 1;
  }
  while (j < n) {
    lines.push({ kind: "add", text: b[j], newLine: j + 1 });
    j += 1;
  }

  return lines;
}

export function summarizeDiff(lines: DiffLine[]): DiffSummary {
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const line of lines) {
    if (line.kind === "add") added += 1;
    else if (line.kind === "remove") removed += 1;
    else unchanged += 1;
  }
  return { added, removed, unchanged };
}
