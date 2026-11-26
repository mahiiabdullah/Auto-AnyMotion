// Word alignment (longest-common-subsequence diff), like Python's difflib opcodes.
export type Op = {type: 'equal' | 'replace' | 'delete' | 'insert'; a0: number; a1: number; b0: number; b1: number};

export const matching = (a: string[], b: string[]): Op[] => {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({length: n + 1}, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  let a0 = 0;
  let b0 = 0;
  const flush = () => {
    if (i > a0 || j > b0) {
      ops.push({type: i > a0 && j > b0 ? 'replace' : i > a0 ? 'delete' : 'insert', a0, a1: i, b0, b1: j});
    }
  };
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      flush();
      ops.push({type: 'equal', a0: i, a1: i + 1, b0: j, b1: j + 1});
      i++;
      j++;
      a0 = i;
      b0 = j;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  i = n;
  j = m;
  flush();
  return ops;
};
