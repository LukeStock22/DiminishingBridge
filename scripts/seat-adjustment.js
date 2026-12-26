// Fit a small adjustment to the log odds of each seat, using only its own
// public record. Softmax keeps the table normalized. No CPU type or seat ID.
export function personal(row, coefs) {
  const raw = row.live.map(
    (p, i) => p * Math.exp(coefs.reduce((s, w, j) => s + w * row.history[i][j], 0)),
  )
  const total = raw.reduce((a, b) => a + b, 0)
  return raw.map((x) => x / total)
}
export function fitHistory(rows) {
  const w = Array(rows[0].history[0].length).fill(0)
  for (let epoch = 0; epoch < 150; epoch++) {
    const gradient = w.map(() => 0)
    for (const row of rows) {
      personal(row, w).forEach((p, i) => {
        const error = Number(i === row.winningSeat) - p
        for (let j = 0; j < w.length; j++) gradient[j] += error * row.history[i][j]
      })
    }
    for (let j = 0; j < w.length; j++) w[j] += 2 * (gradient[j] / rows.length - 0.01 * w[j])
  }
  return w
}
