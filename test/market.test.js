import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculate, mergePrices, closedThrough, updateSnapshot, ratioStats, recentPoints, buyGap } from '../src/market.js'
import { valuationStats, valuationHistory } from '../src/valuation.js'

test('按未舍入比值判区，0.36 和 0.70 含边界，首个交易日即可判区', () => {
  const rows = [35000, 36000, 36001, 69999, 70000, 71000].map((v, i) => [i, v, 100000])
  assert.deepEqual(calculate(rows).map(p => p.zone),
    ['growth', 'growth', 'neutral', 'neutral', 'dividend', 'dividend'])
})

test('红利不变时，用未舍入的买点计算创业板所需跌幅和点数', () => {
  const gap = buyGap({ growth: 2189.33, dividend: 5581.91 })
  assert.equal(gap.target.toFixed(4), '2009.4876')
  assert.equal(gap.points.toFixed(2), '179.84')
  assert.equal((gap.drop * 100).toFixed(2), '8.21')
  assert.ok(buyGap({ growth: 2009.49, dividend: 5581.91 }).points > 0)
})

test('触及或低于买点线时无需再跌，红利变动会改变对应点位', () => {
  for (const growth of [1800, 1700]) {
    assert.deepEqual(buyGap({ growth, dividend: 5000 }), { target: 1800, points: 0, drop: 0 })
  }
  assert.equal(buyGap({ growth: 1800, dividend: 4500 }).points, 180)
})

test('用共同收盘价复算比值，前日比较跳过休市日', () => {
  const points = calculate([['2026-12-23', 2227.33, 5593.15], ['2026-12-24', 2238.04, 5561.79],
    ['2026-12-28', 2189.33, 5581.91]])
  assert.equal(points[0].change, null)
  assert.equal(points[0].ratio.toFixed(4), '0.3982')
  assert.equal(points[1].ratio.toFixed(4), '0.4024')
  assert.equal(points[1].change.toFixed(4), '0.0042')
  assert.equal(points[2].change.toFixed(4), '-0.0102')
  assert.equal(points[1].zone, 'neutral')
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

test('近十年统计含起始日和并列值，不以时间分位判区', () => {
  const points = calculate([['2016-12-23', 1, 100], ['2016-12-24', 30, 100],
    ['2019-12-20', 40, 100], ['2021-03-11', 90, 100], ['2026-12-24', 40, 100]])
  const recent = recentPoints(points, 120)
  assert.equal(recent.length, 4)
  assert.deepEqual(ratioStats(recent), { min: 0.3, max: 0.9, mean: 0.5, rank: 0.75 })
  assert.equal(points.at(-1).zone, 'neutral')
})

test('闰日往前十年取二月末，全部区间保留所有记录', () => {
  const points = calculate([['2014-02-27', 1, 5], ['2014-02-28', 2, 5], ['2024-02-29', 3, 5]])
  assert.deepEqual(recentPoints(points, 120), points.slice(1))
  assert.deepEqual(recentPoints(points, 0), points)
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
