import { readFile, rename, writeFile } from 'node:fs/promises'
import { updatePrices } from './src/market.js'

const file = 'public/history.json'
try {
  const rows = JSON.parse(await readFile(file, 'utf8'))
  const updated = await updatePrices(rows, 'https://web.ifzq.gtimg.cn')
  await writeFile(`${file}.tmp`, JSON.stringify(updated))
  await rename(`${file}.tmp`, file)
  console.log(`共 ${updated.length} 个交易日，截至 ${updated.at(-1)[0]}`)
} catch (error) {
  console.error(`更新失败，原快照未变：${error.message}`)
  process.exitCode = 1
}
