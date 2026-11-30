/** A generated arithmetic question for the parental gate (type `math_challenge`). */
export interface MathChallenge {
  /** Text shown to the adult, e.g. `14 + 7`. */
  question: string;
  /** Expected answer; never shown. */
  answer: number;
}

/** Source of randomness in [0, 1); injectable so tests are deterministic (Math.random in the app). */
export type RandomSource = () => number;

const MIN_OPERAND = 2;

/** Integer in [min, max] (inclusive) derived from a [0, 1) random source. */
function randomInt(random: RandomSource, min: number, max: number): number {
  return min + Math.min(Math.floor(random() * (max - min + 1)), max - min);
}

/**
 * Creates an addition or subtraction question. Operands are between 2 and `maxOperand`; subtraction never
 * yields a negative result, so the answer is always a small natural number a parent can type quickly but a
 * young child cannot guess.
 */
export function createMathChallenge(random: RandomSource, maxOperand: number): MathChallenge {
  const max = Math.max(MIN_OPERAND, Math.floor(maxOperand));
  const a = randomInt(random, MIN_OPERAND, max);
  const b = randomInt(random, MIN_OPERAND, max);
  if (random() < 0.5) return { question: `${a} + ${b}`, answer: a + b };
  const [big, small] = a >= b ? [a, b] : [b, a];
  return { question: `${big} - ${small}`, answer: big - small };
}

/** Compares the typed text with the expected answer. Whitespace is ignored; anything non-numeric is wrong. */
export function isCorrectAnswer(challenge: MathChallenge, input: string): boolean {
  const text = input.trim();
  return /^\d{1,4}$/.test(text) && Number(text) === challenge.answer;
}
