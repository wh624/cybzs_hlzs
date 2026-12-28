import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculate, mergePrices, closedThrough, updateSnapshot } from '../src/market.js'
import { valuationStats, valuationHistory } from '../src/valuation.js'

test('不满 250 日不判区；30%、70% 时间分位边界计入两端', () => {
  for (const [position, zone] of [[75, 'growth'], [76, 'neutral'], [174, 'neutral'], [175, 'dividend']]) {
    const values = Array.from({ length: 250 }, (_, i) => i + 1)
    values.push(values.splice(position - 1, 1)[0])
    const points = calculate(values.map((v, i) => [i, v, 100]))
    assert.equal(points[248].rank, null)
    assert.equal(points[248].zone, 'pending')
    const last = points.at(-1)
    assert.deepEqual([last.rank, last.zone, last.low, last.high], [position / 250, zone, 0.75, 1.75])
  }
})

test('K 线按开收低高保存，缺失时不虚构蜡烛', () => {
  const previous = [['2026-12-23', 100, 200]]
  const rows = mergePrices(previous, [['2026-12-24', 101, 108, 110, 99]],
    [['2026-12-24', 200, 190, 201, 188]], '2026-12-24')
  const [old, recent] = calculate(rows)
  assert.equal(old.growthBar, null)
  assert.deepEqual(recent.growthBar, [101, 108, 99, 110])
  assert.deepEqual(recent.dividendBar, [200, 190, 188, 201])
  assert.equal(recent.ratio, 108 / 190)
})

test('估值空间用极差，时间分位包含相等样本，极差为零时不显示空间', () => {
  const stats = valuationStats([10, 20, 50, 20])
  assert.equal(stats.space, 0.25)
  assert.equal(stats.rank, 0.75)
  assert.equal(valuationStats([3, 3]).space, null)
})

test('估值仅对齐有效、已收盘且同时有 PE 和 PB 的日期', () => {
  const quote = (day, data) => ({ ts: Date.parse(`2026-12-${day}T00:00:00+08:00`), ...data })
  const pe = [quote(22, { pe: 1 }), quote(23, { pe: 0 }), quote(24, { pe: 30 }), quote(25, { pe: 31 })]
  const pb = [quote(23, { pb: 2 }), quote(24, { pb: 3 }), quote(25, { pb: 4 })]
  assert.deepEqual(valuationHistory(pe, pb, '2026-12-24'), [['2026-12-24', 30, 3]])
})

test('并列值全部计入，新增日期不改变旧分位', () => {
  const rows = Array.from({ length: 250 }, (_, i) => [i, i < 80 || i === 249 ? 10 : 30, 100])
  const result = calculate(rows)
  assert.equal(result.at(-1).rank, 81 / 250)
  assert.deepEqual(calculate([...rows, [250, 99, 100]]).slice(0, -1), result)
})

test('以北京时间 15:00 为界，仅保留有效共同收盘日', () => {
  assert.equal(closedThrough(new Date('2026-12-28T06:59:59Z')), '2026-12-27')
  assert.equal(closedThrough(new Date('2026-12-28T07:00:00Z')), '2026-12-28')
  const rows = [['2026-12-21', 1, 2]]
  const growth = [21, 22, 23, 24, 25, 28].map(d => [`2026-12-${d}`, 0, '10'])
  const dividend = [21, 22, 24, 25, 28].map(d => [`2026-12-${d}`, 0, '20'])
  dividend[1][2] = 'NaN'
  dividend[2][2] = 0
  assert.deepEqual(mergePrices(rows, growth, dividend, '2026-12-27'),
    [['2026-12-21', 10, 20], ['2026-12-25', 10, 20]])
  assert.throws(() => mergePrices(rows, [], [], '2026-12-27'))
})

test('腾讯不可用时按共同日期追加备用日线，不改写已有价格', async t => {
  const rows = [['2024-01-02', 1800, 5000]]
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('gtimg.cn')) return new Response(null, { status: 501 })
    if (url.includes('sina.com.cn')) return Response.json([
      { day: '2024-01-02', close: '1800.004' },
      { day: '2024-01-03', close: '1802.436' },
      { day: '2024-01-04', close: '1810.000' }
    ])
    assert.match(url, /indexCode=000922&startDate=20240102/)
    return Response.json({ data: [
      { tradeDate: '20240102', indexCode: '000922', close: 5000.01 },
      { tradeDate: '20240103', indexCode: '000922', close: 5002 },
      { tradeDate: '20240104', indexCode: '000001', close: 3000 }
    ] })
  })
  assert.deepEqual(await updateSnapshot(rows), [...rows, ['2024-01-03', 1802.44, 5002]])
})

test('主备行情均失败时不生成空快照', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  await assert.rejects(updateSnapshot([['2024-01-02', 1800, 5000]]), /503/)
})
