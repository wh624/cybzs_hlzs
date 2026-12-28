// 蛋卷基金历史曲线按周采样，末尾可能另有最新交易日。
export function valuationHistory(pe, pb, cutoff) {
  function series(items, key) {
    const values = new Map()
    for (const item of items) {
      const value = item[key]
      if (!Number.isFinite(item.ts) || !Number.isFinite(value) || value <= 0) continue
      const date = new Date(item.ts + 8 * 3600000).toISOString().slice(0, 10)
      if (date >= '2010-06-01' && date <= cutoff) values.set(date, value)
    }
    return values
  }
  const earnings = series(pe, 'pe')
  const book = series(pb, 'pb')
  return [...earnings.keys()].filter(date => book.has(date)).sort()
    .map(date => [date, earnings.get(date), book.get(date)])
}

export function valuationStats(values) {
  const current = values.at(-1)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const count = values.filter(value => value <= current).length
  return {
    current, min, max, count,
    space: max === min ? null : (current - min) / (max - min),
    rank: count / values.length
  }
}

export async function fetchValuations(cutoff) {
  async function load(key) {
    const url = `https://danjuanfunds.com/djapi/index_eva/${key}_history/SZ399006?day=all`
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw new Error(`估值接口返回 ${response.status}`)
    return (await response.json()).data[`index_eva_${key}_growths`]
  }
  const [pe, pb] = await Promise.all([load('pe'), load('pb')])
  const rows = valuationHistory(pe, pb, cutoff)
  if (rows.length < 450) throw new Error('近十年的估值样本不完整')
  return rows
}
