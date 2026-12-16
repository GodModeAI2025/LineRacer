export const POINTS = [25, 18, 15, 12, 10, 8];
export const STORAGE_KEY = 'lineracer.championship.v1';
export const fresh = () => ({ level: 1, points: Array(6).fill(0), wins: Array(6).fill(0) });
export function validCareer(c) {
  return (
    Number.isSafeInteger(c?.level) &&
    c.level > 0 &&
    ['points', 'wins'].every(
      (key) =>
        Array.isArray(c[key]) &&
        c[key].length === 6 &&
        c[key].every((n) => Number.isSafeInteger(n) && n >= 0),
    )
  );
}
export function loadCareer() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (validCareer(data)) return data;
  } catch {}
  return fresh();
}
export function saveCareer(c) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    return true;
  } catch {
    return false;
  }
}
export function standings(c) {
  return c.points
    .map((_, id) => id)
    .sort((a, b) => c.points[b] - c.points[a] || c.wins[b] - c.wins[a] || a - b);
}
export function award(c, r) {
  if (!r.finished || c.level !== r.level) return c;
  const next = { level: c.level + 1, points: c.points.slice(), wins: c.wins.slice() };
  r.order.forEach((b, i) => {
    next.points[b.id] += POINTS[i];
  });
  next.wins[r.order[0].id]++;
  return next;
}
