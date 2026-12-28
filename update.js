import { readFile, rename, writeFile } from 'node:fs/promises'
import { updateSnapshot } from './src/market.js'
import { fetchValuations } from './src/valuation.js'

async function save(file, rows) {
  await writeFile(`${file}.tmp`, JSON.stringify(rows))
  await rename(`${file}.tmp`, file)
  console.log(`${file}：共 ${rows.length} 条，截至 ${rows.at(-1)[0]}`)
}

const history = 'public/history.json'
const valuation = 'public/valuation.json'
const backfill = process.argv.includes('--backfill')
try {
  const rows = JSON.parse(await readFile(history, 'utf8'))
  const updated = await updateSnapshot(rows, backfill)
  await save(history, updated)
  try {
    const samples = await fetchValuations(updated.at(-1)[0])
    const previous = await readFile(valuation, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (previous && JSON.parse(previous).at(-1)[0] > samples.at(-1)[0]) throw new Error('估值日期倒退')
    await save(valuation, samples)
  } catch (error) {
    console.warn(`::warning::估值更新失败，保留此前估值：${error.message}`)
    if (backfill) process.exitCode = 1
  }
} catch (error) {
  console.error(`更新失败，原快照未变：${error.message}`)
  process.exitCode = 1
}
