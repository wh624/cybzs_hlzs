<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import { calculate, updatePrices, LOW, HIGH } from './market.js'
import RatioChart from './RatioChart.vue'
import ValuationPanel from './ValuationPanel.vue'

const dev = import.meta.env.DEV
const logo = `${import.meta.env.BASE_URL}mark.svg`
const points = shallowRef([])
const samples = shallowRef([])
const valuationError = ref(false)
const latest = computed(() => points.value.at(-1))
const loading = ref(false)
const warning = ref('')
const indices = [
  { key: 'growth', name: '创业板指', code: '399006' },
  { key: 'dividend', name: '中证红利', code: '000922' }
]
const zones = {
  growth: ['低分位区', '关注分批定投创业板'],
  neutral: ['中性区', '维持原定投计划'],
  dividend: ['高分位区', '关注分批买入中证红利'],
  pending: ['样本不足', '未满 250 个共同交易日，暂无信号']
}
const price = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

async function load() {
  loading.value = true
  warning.value = ''
  try {
    const [response, valuations] = await Promise.all([
      fetch('./history.json', { cache: 'no-store' }),
      fetch('./valuation.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
    ])
    if (!response.ok) throw new Error('快照下载失败')
    let rows = await response.json()
    if (!rows.length) throw new Error('暂无行情数据')
    if (dev) {
      try {
        rows = await updatePrices(rows)
      } catch {
        warning.value = '行情更新失败，显示已有收盘数据。'
      }
    }
    if (!latest.value || rows.at(-1)[0] >= latest.value.date) points.value = calculate(rows)
    else warning.value = '快照早于当前数据，已保留较新的收盘日。'
    const valid = Array.isArray(valuations) && valuations.length &&
      valuations.every(r => Array.isArray(r) && typeof r[0] === 'string' && r.length === 3 &&
        r.slice(1).every(n => Number.isFinite(n) && n > 0))
    valuationError.value = !valid || valuations.at(-1)[0] < (samples.value.at(-1)?.[0] ?? '')
    if (!valuationError.value) samples.value = valuations.filter(r => r[0] <= latest.value.date)
  } catch {
    warning.value = '行情快照加载失败，请检查网络后重试。'
  } finally {
    loading.value = false
  }
}
onMounted(load)

function trend(key) {
  const values = points.value.slice(-60).map(p => p[key])
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  return values.map((v, i) => `${200 * i / (values.length - 1 || 1)},${29 - (v - min) / span * 26}`).join(' ')
}
</script>

<template>
  <main>
    <header>
      <h1><img :src="logo" alt="" width="40" height="40">创红比</h1>
      <span class="subtitle">创业板指 / 中证红利</span>
      <span class="date">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>
        </svg>
        {{ dev ? '共同收盘日' : '收盘快照' }} <time>{{ latest?.date ?? '—' }}</time>
      </span>
      <button id="refresh" :disabled="loading" @click="load">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M20 10a8.3 8.3 0 1 0-1 7M20 4v6h-6"/>
        </svg>
        {{ loading ? '加载中' : dev ? '刷新' : '重载快照' }}
      </button>
    </header>
    <div v-if="warning || !latest" id="notice" role="status" :data-kind="loading ? 'loading' : 'warning'">
      {{ warning || '正在加载历史行情…' }}
      <button v-if="!loading" id="retry" @click="load">重试</button>
    </div>

    <template v-if="latest">
      <section class="summary" aria-label="最新共同收盘数据">
        <div id="reference" class="metric panel" :data-zone="latest.zone">
          <div class="metric-title">最新创红比 <span id="zone">{{ zones[latest.zone][0] }}</span></div>
          <strong id="ratio">{{ latest.ratio.toFixed(4) }}</strong>
          <span id="signal">{{ zones[latest.zone][1] }}</span>
        </div>
        <div class="metric panel">
          <div class="metric-title">时间分位</div>
          <strong id="rank">{{ latest.rank === null ? '—' : (latest.rank * 100).toFixed(2) + '%' }}</strong>
          <div v-if="latest.rank !== null" id="gauge" :style="{
            '--rank': latest.rank * 100 + '%', '--low': LOW * 100 + '%', '--high': HIGH * 100 + '%'
          }"></div>
        </div>
        <div v-for="index in indices" :key="index.key" class="metric panel">
          <div class="metric-title">
            {{ index.name }} <small>{{ index.code }}</small>
            <small class="period">近{{ Math.min(60, points.length) }}日</small>
          </div>
          <strong>{{ price.format(latest[index.key]) }}</strong>
          <svg class="spark" :data-series="index.key" viewBox="0 0 200 32" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient :id="index.key" x2="0" y2="1">
                <stop stop-color="currentColor" stop-opacity=".2"/>
                <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <polygon :points="`0,32 ${trend(index.key)} 200,32`" :fill="`url(#${index.key})`"/>
            <polyline :points="trend(index.key)" fill="none" stroke="currentColor" stroke-width="1.6"
                      stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
          </svg>
        </div>
      </section>

      <RatioChart :points="points" />
    </template>

    <section class="guide panel" aria-label="定投区间参考">
      <ul>
        <li class="low">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 7 7 4-4 7 8m-7 0h7v-7"/></svg>
          <div><b>低分位区 · ≤ {{ LOW * 100 }}%</b>{{ zones.growth[1] }}</div>
        </li>
        <li class="neutral">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg>
          <div><b>中性区 · {{ LOW * 100 }}% 至 {{ HIGH * 100 }}% 之间</b>{{ zones.neutral[1] }}</div>
        </li>
        <li class="high">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 18 7-7 4 4 7-8m-7 0h7v7"/></svg>
          <div><b>高分位区 · ≥ {{ HIGH * 100 }}%</b>{{ zones.dividend[1] }}</div>
        </li>
      </ul>
    </section>
    <ValuationPanel v-if="latest" :samples="samples" :price-date="latest.date" :failed="valuationError" />
    <footer>
      <details>
        <summary>计算方法与参考线</summary>
        <p>创红比 = 创业板指收盘点位 ÷ 中证红利收盘点位。自 2010-06-01 起仅统计共同收盘日。</p>
        <p>时间分位 = 截至当日创红比不高于当日比值的交易日数 ÷ 同期共同交易日总数。未满 250 个共同交易日不判区。</p>
        <p>参考线为当时样本升序排列后第 ⌈样本数 × {{ LOW * 100 }}%⌉ 和第 ⌈样本数 × {{ HIGH * 100 }}%⌉ 个值。区间按未舍入的分位判断。</p>
      </details>
      <span>数据来源：腾讯行情、新浪财经、中证指数 · 不含分红再投资</span>
      <span>分位仅反映相对强弱，不代表估值或反转信号，不构成投资建议。</span>
    </footer>
  </main>
</template>
