<script setup>
import { computed } from 'vue'
import { valuationStats } from './valuation.js'

const props = defineProps({ samples: Array, priceDate: String, failed: Boolean })
const date = computed(() => props.samples.at(-1)?.[0])
const percent = n => n === null ? '—' : `${(n * 100).toFixed(2)}%`
const metrics = computed(() => ['市盈率 PE', '市净率 PB'].map((name, index) => {
  const values = props.samples.map(row => row[index + 1])
  const stats = valuationStats(values)
  const at = value => props.samples[values.indexOf(value)][0]
  return { name, ...stats, minDate: at(stats.min), maxDate: at(stats.max) }
}))
</script>

<template>
  <section class="panel valuation" aria-label="创业板指历史估值">
    <div class="heading">
      <h2>创业板指估值</h2>
      <span v-if="date">{{ samples[0][0] }} 至 {{ date }} · {{ samples.length }} 个样本</span>
    </div>
    <p v-if="!date">暂无有效估值数据，请稍后重试。</p>
    <template v-else>
      <p v-if="failed || date < priceDate" class="stale">估值尚未同步，以下数据截至 {{ date }}。</p>
      <div class="metrics">
        <article v-for="m in metrics" :key="m.name">
          <h3>{{ m.name }} <strong>{{ m.current.toFixed(2) }} 倍</strong></h3>
          <div class="measure">
            空间位置
            <div class="track"><i v-if="m.space !== null" :style="{ width: percent(m.space) }"></i></div>
            <b>{{ percent(m.space) }}</b>
          </div>
          <div class="measure">
            时间分位
            <div class="track"><i :style="{ width: percent(m.rank) }"></i></div>
            <b>{{ percent(m.rank) }}</b>
          </div>
          <div class="limits">
            <span>最低 {{ m.min.toFixed(2) }} 倍（{{ m.minDate }}）</span>
            <span>最高 {{ m.max.toFixed(2) }} 倍（{{ m.maxDate }}）</span>
          </div>
          <p>{{ samples.length }} 个样本中，有 {{ m.count }} 个不高于当前值。</p>
        </article>
      </div>
      <p>蛋卷基金 · 创业板指 399006，近十年以周采样为主。空间位置 =（当前值 − 最低值）÷（最高值 − 最低值）；时间分位按样本占比计算。两项均不参与创红比判区。</p>
    </template>
  </section>
</template>

<style scoped>
.valuation { margin-bottom: 18px; padding: 20px 26px; color: var(--muted); font-size: 13px; }
.heading, h3 { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; }
h2, strong, b { color: var(--ink); }
h3 { margin: 0 0 14px; font-size: 15px; }
strong { font-size: 22px; }
.metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 16px 0; }
article { padding: 14px 18px; background: #f6f9fd; border-radius: 12px; }
.measure { display: grid; grid-template-columns: 4em 1fr 4.6em; gap: 12px; align-items: center; margin-bottom: 10px; }
b { text-align: right; }
.track, i { display: block; height: 7px; border-radius: 6px; background: #dfe7f4; }
i { background: var(--blue); }
.measure + .measure i { background: #0b9a83; }
.limits { display: flex; flex-wrap: wrap; gap: 3px 12px; }
p { margin: 5px 0 0; }
.stale { color: var(--high); }
@media (max-width: 720px) {
  .valuation { padding: 16px 12px; font-size: 12px; }
  .metrics { grid-template-columns: 1fr; gap: 10px; }
  article { padding: 12px; }
}
</style>
