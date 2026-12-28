<script setup>
import { computed, ref } from 'vue'
import VChart from 'vue-echarts'
import { use, graphic } from 'echarts/core'
import { CandlestickChart, LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, MarkPointComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { LOW, HIGH } from './market.js'

use([LineChart, CandlestickChart, DataZoomComponent, GridComponent, MarkPointComponent, TooltipComponent, SVGRenderer])

const props = defineProps({ points: { type: Array, required: true } })
const chart = ref()
const months = ref(3)
const ranges = [[3, '近3月'], [12, '近1年'], [36, '近3年'], [60, '近5年'], [0, '全部']]
const instruments = [
  { key: 'growth', name: '创业板指', color: '#8940bc' },
  { key: 'dividend', name: '中证红利', color: '#00857d' }
]
const enabled = ref(instruments.map(i => i.key))
const overlays = computed(() => instruments.filter(i => enabled.value.includes(i.key)))
const latest = computed(() => props.points.at(-1))
const visible = computed(() => {
  if (!months.value) return props.points
  const startDate = new Date(latest.value.date)
  startDate.setUTCMonth(startDate.getUTCMonth() - months.value)
  const start = startDate.toISOString().slice(0, 10)
  return props.points.filter(p => p.date >= start)
})
const ratio = n => n?.toFixed(4) ?? '—'

function tooltip(p) {
  if (!p) return ''
  const rank = p.rank === null ? '样本不足' : (p.rank * 100).toFixed(2) + '%'
  return [
    p.date, `创红比         ${ratio(p.ratio)}`, `历史分位     ${rank}`,
    `${LOW * 100}% 分位线  ${ratio(p.low)}`, `${HIGH * 100}% 分位线  ${ratio(p.high)}`,
    ...instruments.map(({ key, name }) => {
      const bar = p[`${key}Bar`]
      if (!enabled.value.includes(key) || !bar) return `${name}  收 ${p[key].toFixed(2)}`
      const [open, close, low, high] = bar.map(n => n.toFixed(2))
      return `${name}  ${bar[1] >= bar[0] ? '↑' : '↓'}\n开 ${open}   收 ${close}\n高 ${high}   低 ${low}`
    })
  ].join('\n')
}

function candleSeries(data, { key, name, color }) {
  const base = data[0][key]
  return {
    name, type: 'candlestick', yAxisIndex: 1, barMaxWidth: 10,
    itemStyle: { color: '#ffffffdd', color0: color, borderColor: color, borderColor0: color },
    data: data.map(p => p[`${key}Bar`]?.map(value => value / base * 100) ?? '-')
  }
}

const option = computed(() => {
  const data = visible.value
  const hasBars = overlays.value.length > 0
  const series = (key, color) => ({
    type: 'line', data: data.map(p => p[key]), showSymbol: false, color,
    lineStyle: key === 'ratio' ? { width: 2 } : { width: 1.5, type: 'dashed' }
  })
  return {
    animation: false,
    grid: { left: 40, right: hasBars ? 44 : 16, top: 28, bottom: 62 },
    dataZoom: [
      { type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseMove: false },
      { type: 'slider', bottom: 2, height: 21, showDetail: false, showDataShadow: false, brushSelect: false }
    ],
    tooltip: {
      trigger: 'axis', confine: true, renderMode: 'richText', textStyle: { fontSize: 13 },
      formatter: ([item]) => tooltip(data[item?.dataIndex])
    },
    xAxis: {
      type: 'category', data: data.map(p => p.date), boundaryGap: hasBars,
      axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { formatter: date => months.value === 3 ? date.slice(5) : date.slice(0, 7), hideOverlap: true, color: '#596b86', margin: 10 }
    },
    yAxis: [{
      type: 'value', scale: true, splitNumber: 7, boundaryGap: ['6%', '4%'],
      axisLabel: { formatter: n => n.toFixed(2), color: '#596b86' },
      splitLine: { lineStyle: { type: 'dashed', color: '#dce4ef' } }
    }, {
      type: 'value', position: 'right', scale: true, show: hasBars,
      splitLine: { show: false }, axisLabel: { color: '#596b86' }
    }],
    series: [
      { ...series('low', '#07806d'), areaStyle: { origin: 'start', color: '#d4f5e9' } },
      { ...series('high', '#b55b15'), areaStyle: { origin: 'end', color: '#fff1df' } },
      {
        ...series('ratio', '#245be4'), z: 5,
        areaStyle: { color: new graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: '#3167ef55' }, { offset: 1, color: '#3167ef00' }
        ]) },
        markPoint: {
          symbol: 'circle', symbolSize: 8, itemStyle: { borderColor: 'white', borderWidth: 2 },
          label: { color: '#152647', fontWeight: 600, formatter: p => ratio(p.value), textBorderColor: 'white', textBorderWidth: 3 },
          data: [
            { type: 'max', label: { position: 'top', offset: [8, 0] } },
            { type: 'min', label: { position: 'bottom', offset: [-8, 0] } },
            { coord: [data.length - 1, latest.value.ratio], symbolSize: 11, label: { show: false } }
          ]
        }
      },
      ...overlays.value.map(index => candleSeries(data, index))
    ]
  }
})

let selected = -1
function inspect(event) {
  const last = visible.value.length - 1
  const current = selected < 0 ? last : selected
  const keys = { Home: 0, End: last, ArrowLeft: current - 1, ArrowRight: current + 1 }
  if (event.key === 'Escape') return chart.value.dispatchAction({ type: 'hideTip' })
  if (!Object.hasOwn(keys, event.key)) return
  event.preventDefault()
  selected = Math.max(0, Math.min(last, keys[event.key]))
  chart.value.dispatchAction({ type: 'showTip', seriesIndex: 2, dataIndex: selected })
}
</script>

<template>
  <section class="panel history">
    <div class="toolbar">
      <h2>创红比与指数走势</h2>
      <div class="ranges" role="group" aria-label="显示范围">
        <button v-for="[n, label] in ranges" :key="n" :aria-pressed="months === n"
                @click="months = n; selected = -1">{{ label }}</button>
      </div>
    </div>
    <div class="legend">
      <span>创红比</span>
      <span class="low">{{ LOW * 100 }}% 分位线 <b>{{ ratio(latest.low) }}</b></span>
      <span class="high">{{ HIGH * 100 }}% 分位线 <b>{{ ratio(latest.high) }}</b></span>
    </div>
    <div class="overlays">
      <label v-for="index in instruments" :key="index.key" :style="{color: index.color}">
        <input v-model="enabled" type="checkbox" :value="index.key" :style="{accentColor: index.color}">
        {{ index.name }}日 K
      </label>
      <span v-if="overlays.length">左轴为比值，右轴以区间首日收盘为 100。空心涨、实心跌。</span>
    </div>
    <div id="plot" tabindex="0" aria-label="创红比历史图，可使用左右方向键查看交易日详情" @keydown="inspect">
      <VChart :key="`${months}:${enabled.join(',')}`" ref="chart" :option="option" autoresize />
    </div>
    <div class="chart-note">
      <span>{{ visible[0].date }} 至 {{ latest.date }} · {{ visible.length.toLocaleString('zh-CN') }} 个共同交易日</span>
      <span>分位始终按截至当日的全部历史计算</span>
    </div>
  </section>
</template>

<style scoped>
.overlays { display: flex; gap: 8px 20px; align-items: center; flex-wrap: wrap; font-size: 13px; color: var(--muted); }
label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 600; }
input { width: 16px; height: 16px; margin: 0; }
@media (max-width: 760px) {
  .toolbar { align-items: stretch; flex-direction: column; gap: 10px; }
  .ranges button { padding: 7px 0; flex: 1; font-size: 12px; }
  .overlays { font-size: 12px; }
}
</style>
