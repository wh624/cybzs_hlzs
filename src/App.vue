<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import { calculate, updatePrices, LOW, HIGH, zones, recentPoints, ratioStats, buyGap } from './market.js'
import RatioChart from './RatioChart.vue'
import ValuationPanel from './ValuationPanel.vue'

const dev = import.meta.env.DEV
const logo = `${import.meta.env.BASE_URL}mark.svg`
const points = shallowRef([])
const samples = shallowRef([])
const valuationError = ref(false)
const latest = computed(() => points.value.at(-1))
const gap = computed(() => latest.value && buyGap(latest.value))
const previous = computed(() => points.value.at(-2))
const decade = computed(() => ratioStats(recentPoints(points.value, 120)))
const loading = ref(false)
const warning = ref('')
const indices = [
  { key: 'growth', name: '创业板指', code: '399006' },
  { key: 'dividend', name: '中证红利', code: '000922' }
]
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
          <span v-if="previous" id="change">
            前收 {{ previous.ratio.toFixed(4) }}
            <b>{{ latest.change > 0 ? '+' : '' }}{{ latest.change.toFixed(4) }}</b>
          </span>
          <span v-else>暂无前收</span>
        </div>
        <div class="metric panel">
          <div class="metric-title">近10年时间分位</div>
          <strong id="rank">{{ (decade.rank * 100).toFixed(2) }}%</strong>
          <div id="gauge" :style="{ '--rank': decade.rank * 100 + '%' }"></div>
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

      <section class="buy-gap panel" aria-label="创业板买点测算">
        <div>
          <b>{{ LOW.toFixed(2) }} 买点线</b>
          <span v-if="gap.points > 0">
            创业板指还需下跌
            <strong>{{ gap.drop < 0.0001 ? '不足 0.01%' : (gap.drop * 100).toFixed(2) + '%' }}</strong>
            <span>（{{ gap.points < 0.01 ? '不足 0.01' : '约 ' + price.format(gap.points) }} 点）</span>
          </span>
          <strong v-else>已进入买点区，无需再跌</strong>
        </div>
        <small>若中证红利维持 {{ price.format(latest.dividend) }} 点，<span>买点线对应创业板指约 {{ price.format(gap.target) }} 点</span></small>
      </section>

      <RatioChart :points="points" :decade="decade" />
    </template>

    <section class="guide panel" aria-label="风格轮动参考">
      <ul>
        <li class="low">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 7 7 4-4 7 8m-7 0h7v-7"/></svg>
          <div><b>创业板买点 · 比值 ≤ {{ LOW.toFixed(2) }}</b>{{ zones.growth[1] }}</div>
        </li>
        <li class="neutral">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg>
          <div><b>中枢区 · {{ LOW.toFixed(2) }} &lt; 比值 &lt; {{ HIGH.toFixed(2) }}</b>{{ zones.neutral[1] }}</div>
        </li>
        <li class="high">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 18 7-7 4 4 7-8m-7 0h7v7"/></svg>
          <div><b>创业板卖点 · 比值 ≥ {{ HIGH.toFixed(2) }}</b>{{ zones.dividend[1] }}</div>
        </li>
      </ul>
    </section>
    <ValuationPanel v-if="latest" :samples="samples" :price-date="latest.date" :failed="valuationError" />
    <footer>
      <details>
        <summary>计算方法与参考线</summary>
        <p>创红比 = 创业板指收盘点位 ÷ 中证红利收盘点位。自 2010-06-01 起仅统计共同收盘日。</p>
        <p>比值越低，创业板相对红利的价格越低，反之越高。按未舍入的比值和固定参考线 {{ LOW.toFixed(2) }}、{{ HIGH.toFixed(2) }} 判区，不使用 PE、PB 或时间分位。</p>
        <p>买点对应点位 = 中证红利收盘点位 × {{ LOW.toFixed(2) }}。所需跌幅以创业板指当前收盘点位为基准，假设红利指数不变，不是行情预测。</p>
        <p>近 10 年统计以最新共同收盘日为终点。时间分位是比值不高于最新值的交易日占比，均值为每日比值的算术平均。切换图表范围不改变这组统计。</p>
      </details>
      <span>数据来源：腾讯行情、新浪财经、中证指数 · 不含分红再投资</span>
      <span>价格比值不代表绝对估值。仅供风格轮动参考，不构成投资建议。</span>
    </footer>
  </main>
</template>
