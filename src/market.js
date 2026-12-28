// 只将当前及之前的比值放入有序样本，插在并列值之后。
export function calculate(rows) {
  const sorted = []
  return rows.map(([date, growth, dividend]) => {
    const ratio = growth / dividend
    let left = 0, right = sorted.length
    while (left < right) {
      const mid = Math.floor((left + right) / 2)
      if (sorted[mid] <= ratio) left = mid + 1
      else right = mid
    }
    sorted.splice(left, 0, ratio)
    const n = sorted.length
    const rank = n < 250 ? null : (left + 1) / n
    const zone = rank === null ? 'pending' : rank <= 0.2 ? 'growth' : rank >= 0.8 ? 'dividend' : 'neutral'
    const percentile = q => n < 250 ? null : sorted[Math.ceil(n * q / 5) - 1]
    return { date, growth, dividend, ratio, rank, zone, low: percentile(1), high: percentile(4) }
  })
}

// 北京时间 15:00 即 UTC 07:00；减去 7 小时得到最近可用的收盘日期上限。
export function closedThrough(now = new Date()) {
  return new Date(now.getTime() - 7 * 3600000).toISOString().slice(0, 10)
}

export function mergePrices(rows, growth, dividend, cutoff) {
  const merged = new Map(rows.map(row => [row[0], row]))
  const closes = new Map(dividend.map(([date, , close]) => [date, Number(close)]))
  let latest = ''
  for (const [date, , close] of growth) {
    const a = Number(close), b = closes.get(date)
    if (date > cutoff || date < '2010-06-01' || !/^\d{4}-\d\d-\d\d$/.test(date)) continue
    if (![a, b].every(value => Number.isFinite(value) && value > 0)) continue
    merged.set(date, [date, a, b])
    if (date > latest) latest = date
  }
  if (!latest || latest < rows.at(-1)[0]) throw new Error('未取得最新共同收盘数据')
  const result = [...merged.values()].sort((a, b) => a[0].localeCompare(b[0]))
  if (result.some(([date], i) => i && Date.parse(date) - Date.parse(result[i - 1][0]) > 18 * 86400000)) {
    throw new Error('日线有缺口，已保留原数据')
  }
  return result
}

export async function updatePrices(rows, origin = '') {
  const end = closedThrough()
  const start = rows.at(-20)?.[0] ?? rows[0][0]
  async function quotes(symbol) {
    const url = `${origin}/appstock/app/fqkline/get?param=${symbol},day,${start},${end},640,qfq`
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error(`行情接口返回 ${response.status}`)
    return (await response.json()).data[symbol].day
  }
  const [growth, dividend] = await Promise.all([quotes('sz399006'), quotes('sh000922')])
  return mergePrices(rows, growth, dividend, end)
}
