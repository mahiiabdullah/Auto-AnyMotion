// Calculations shown on screen by templates. Pure, so the numbers are always computed, never typed.

export type Matrix = number[][];

export const softmax = (values: number[]) => {
  if (!values.length) return [];
  const max = Math.max(...values);
  const exps = values.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
};

export const shape = (m: Matrix) => [m.length, m[0]?.length ?? 0] as const;

export type MatrixOp = 'none' | 'multiply' | 'add' | 'subtract' | 'transpose' | 'softmax' | 'relu';
export const BINARY_OPS: MatrixOp[] = ['multiply', 'add', 'subtract'];

/** The result of a matrix operation, or an error message a viewer could understand. */
export const matrixResult = (op: MatrixOp, a: Matrix, b: Matrix): {result: Matrix | null; error: string | null} => {
  const [ar, ac] = shape(a);
  const [br, bc] = shape(b);
  if (!ar || !ac) return {result: null, error: 'Matrix A is empty'};
  switch (op) {
    case 'none':
      return {result: null, error: null};
    case 'transpose':
      return {result: Array.from({length: ac}, (_, c) => a.map((row) => row[c])), error: null};
    case 'softmax':
      return {result: a.map(softmax), error: null};
    case 'relu':
      return {result: a.map((row) => row.map((v) => Math.max(0, v))), error: null};
    case 'multiply':
      if (ac !== br) return {result: null, error: `Can't multiply ${ar}×${ac} by ${br}×${bc}: inner sizes differ`};
      return {
        result: a.map((row) => Array.from({length: bc}, (_, c) => row.reduce((s, v, k) => s + v * b[k][c], 0))),
        error: null,
      };
    case 'add':
    case 'subtract':
      if (ar !== br || ac !== bc) return {result: null, error: `Sizes must match: ${ar}×${ac} vs ${br}×${bc}`};
      return {result: a.map((row, r) => row.map((v, c) => (op === 'add' ? v + b[r][c] : v - b[r][c]))), error: null};
  }
};

export type BitOp = 'show' | 'shl' | 'shr' | 'and' | 'or' | 'xor' | 'not';

export const bitResult = (op: BitOp, value: number, operand: number, width: number) => {
  const mask = width >= 32 ? 0xffffffff : (1 << width) - 1;
  const a = value & mask;
  const b = operand & mask;
  switch (op) {
    case 'show': return a;
    case 'shl': return (a << Math.min(operand, width)) & mask;
    case 'shr': return a >>> Math.min(operand, width);
    case 'and': return a & b;
    case 'or': return (a | b) & mask;
    case 'xor': return (a ^ b) & mask;
    case 'not': return ~a & mask;
  }
};

export const toBits = (value: number, width: number) =>
  Array.from({length: width}, (_, i) => (value >>> (width - 1 - i)) & 1);

/** Short label for a number: integers as is, others to 2 decimals. */
export const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) >= 10 ? 1 : 2));
