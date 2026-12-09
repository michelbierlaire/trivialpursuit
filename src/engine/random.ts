/** Inject a source of uniform unsigned 32-bit integer words.
 * The application will provide the source; tests can supply scripted words.
 */
export type RandomSource = () => number;
const WORD_COUNT = 2 ** 32;
const ACCEPT_LIMIT = WORD_COUNT - (WORD_COUNT % 6);

export function rollDie(nextWord: RandomSource): number {
  for (;;) {
    const word = nextWord();
    if (!Number.isInteger(word) || word < 0 || word >= WORD_COUNT) {
      throw new RangeError(
        "Random source must produce unsigned 32-bit integers",
      );
    }
    // Rejection eliminates modulo bias (2^32 is not divisible by six).
    if (word < ACCEPT_LIMIT) return (word % 6) + 1;
  }
}
