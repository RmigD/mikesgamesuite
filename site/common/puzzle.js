// Seeded random numbers, so a puzzle ID always produces the same puzzle on every device.
const Puzzle = (() => {
  const MAX_ID = 999999;

  // Small fast PRNG (mulberry32). Same seed, same sequence, in every browser.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A new puzzle ID from 1 to 999999, short enough to read out or type.
  function newId() {
    return 1 + Math.floor(Math.random() * MAX_ID);
  }

  // The id from a URL, or null if missing or not a valid ID.
  function idFromUrl(params) {
    const v = Number(params.get('id'));
    return Number.isInteger(v) && v >= 1 && v <= MAX_ID ? v : null;
  }

  return { mulberry32, newId, idFromUrl };
})();
