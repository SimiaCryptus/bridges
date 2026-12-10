const STATS_KEY = 'bridges.stats';

function emptyBucket() {
  return { games: 0, wins: 0, bestMoves: null };
}

function loadAll() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    return {
      signature: { ...emptyBucket(), ...(raw.signature || {}) },
      classic: { ...emptyBucket(), ...(raw.classic || {}) },
    };
  } catch {
    return { signature: emptyBucket(), classic: emptyBucket() };
  }
}

function saveAll(data) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(data));
  } catch {
    /* private mode / quota */
  }
}

export function bucketKey(isClassic) {
  return isClassic ? 'classic' : 'signature';
}

export function getStats(isClassic) {
  return loadAll()[bucketKey(isClassic)];
}

export function recordResult({ classic, wonByHuman, moves }) {
  const all = loadAll();
  const key = bucketKey(classic);
  const b = all[key];
  b.games += 1;
  if (wonByHuman) {
    b.wins += 1;
    if (Number.isInteger(moves) && moves > 0 && (b.bestMoves === null || moves < b.bestMoves)) {
      b.bestMoves = moves;
    }
  }
  saveAll(all);
  return b;
}
