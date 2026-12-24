import { writeFileSync, renameSync } from 'node:fs'

export function writeNotes(folder, records, baseline) {
  const { seed, model, metrics } = records[0]
  const lines = [
    '# Card policy experiment',
    '',
    `Seed ${seed}. Base policy: ${baseline}. ${model.inputs ?? 32} inputs × ${model.width ?? 16} tanh units. Each generation adds ${model.samples.toLocaleString('en-US')} matched training pairs. Each comparison uses ${metrics.overall.n.toLocaleString('en-US')} fresh paired rounds across 3–10 seats.`,
    '',
    (model.inputs === 44
      ? 'Includes public bid imbalance, remaining demand, rival targets, overtakes and retained trump control. '
      : 'Uses the original actor and card features. ') +
      'Each generation initializes from the preceding generation and trains against a refreshed mix of parent and archived policies. The reward stays fixed. Each row compares against the champion entering that test. Deltas are not additive. These comparisons cannot isolate the cause of a gain.',
    '',
    '| Gen | Parent | Tested against | Training deals | Relative points ± 95% margin | Own points | Exact call Δ (pp) | Advanced |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |',
  ]
  for (const { generation, model, metrics, against, passed } of records) {
    const m = metrics.overall
    lines.push(
      `| ${generation} | ${generation - 1} | ${against} | ${model.deals} | ${m.gain.toFixed(4)} ± ${m.margin.toFixed(4)} | ${m.points.toFixed(4)} | ${(100 * m.hitGain).toFixed(2)} | ${passed ? 'Yes' : 'No'} |`,
    )
  }
  const temp = new URL('history.tmp', folder)
  writeFileSync(temp, lines.join('\n') + '\n')
  renameSync(temp, new URL('history.md', folder))
}
