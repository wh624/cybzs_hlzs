import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculate, mergePrices, closedThrough, updateSnapshot } from '../src/market.js'

test('不满 250 日不判区；20%、80% 边界计入两端', () => {
  for (const [position, zone] of [[50, 'growth'], [51, 'neutral'], [199, 'neutral'], [200, 'dividend']]) {
    const values = Array.from({ length: 250 }, (_, i) => i + 1)
    values.push(values.splice(position - 1, 1)[0])
    const points = calculate(values.map((v, i) => [i, v, 100]))
    assert.equal(points[248].rank, null)
    assert.equal(points[248].zone, 'pending')
    const last = points.at(-1)
    assert.deepEqual([last.rank, last.zone, last.low, last.high], [position / 250, zone, 0.5, 2])
  }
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
