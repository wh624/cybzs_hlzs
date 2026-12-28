<script setup>
import { computed, ref } from 'vue'
import VChart from 'vue-echarts'
import { use, graphic } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, MarkPointComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { LOW, HIGH, zones, recentPoints } from './market.js'

use([LineChart, DataZoomComponent, GridComponent, MarkPointComponent, TooltipComponent, SVGRenderer])

const props = defineProps({
  points: { type: Array, required: true },
  decade: { type: Object, required: true }
})
const chart = ref()
const months = ref(120)
const ranges = [[3, '近3月'], [12, '近1年'], [36, '近3年'], [60, '近5年'], [120, '近10年'], [0, '全部']]
const latest = computed(() => props.points.at(-1))
const visible = computed(() => recentPoints(props.points, months.value))
const ratio = n => n?.toFixed(4) ?? '—'

function tooltip(p) {
  if (!p) return ''
  return [
    p.date, `创红比  ${ratio(p.ratio)}  ·  ${zones[p.zone][0]}`,
    `较前收  ${p.change > 0 ? '+' : ''}${ratio(p.change)}`,
    `创业板指收盘  ${p.growth.toFixed(2)}`, `中证红利收盘  ${p.dividend.toFixed(2)}`
  ].join('\n')
}

const option = computed(() => {
  const data = visible.value
  const threshold = (value, color, origin, fill) => ({
    type: 'line', data: Array(data.length).fill(value), showSymbol: false, color,
    lineStyle: { width: 1.5, type: 'dashed' },
    areaStyle: { origin, color: fill }
  })
  return {
    animation: false,
    grid: { left: 40, right: 16, top: 28, bottom: 62 },
    dataZoom: [
      { type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseMove: false },
      { type: 'slider', bottom: 2, height: 21, showDetail: false, showDataShadow: false, brushSelect: false }
    ],
    tooltip: {
      trigger: 'axis', confine: true, renderMode: 'richText', textStyle: { fontSize: 13 },
      formatter: ([item]) => tooltip(data[item?.dataIndex])
    },
    xAxis: {
      type: 'category', data: data.map(p => p.date), boundaryGap: false,
      axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { formatter: date => months.value === 3 ? date.slice(5) : date.slice(0, 7), hideOverlap: true, color: '#596b86', margin: 10 }
    },
    yAxis: {
      type: 'value', scale: true, splitNumber: 7, boundaryGap: ['6%', '4%'],
      axisLabel: { formatter: n => n.toFixed(2), color: '#596b86' },
      splitLine: { lineStyle: { type: 'dashed', color: '#dce4ef' } }
    },
    series: [
      threshold(LOW, '#07806d', 'start', '#d4f5e9'),
      threshold(HIGH, '#b55b15', 'end', '#fff1df'),
      {
        type: 'line', data: data.map(p => p.ratio), showSymbol: false,
        color: '#245be4', lineStyle: { width: 2 }, z: 5,
        areaStyle: { color: new graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: '#3167ef55' }, { offset: 1, color: '#3167ef00' }
        ]) },
        markPoint: {
          symbol: 'circle', symbolSize: 8, itemStyle: { borderColor: 'white', borderWidth: 2 },
          label: { color: '#152647', fontWeight: 600, formatter: p => ratio(p.value), textBorderColor: 'white', textBorderWidth: 3 },
          data: [
            { type: 'max', label: { position: 'top', offset: [-6, 0] } },
            { type: 'min', label: { position: 'bottom', offset: [-8, 0] } },
            { coord: [data.length - 1, latest.value.ratio], symbolSize: 11, label: { show: false } }
          ]
        }
      }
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
      <h2>创红比走势</h2>
      <div class="ranges" role="group" aria-label="显示范围">
        <button v-for="[n, label] in ranges" :key="n" :aria-pressed="months === n"
                @click="months = n; selected = -1">{{ label }}</button>
      </div>
    </div>
    <div class="legend">
      <span>创红比</span>
      <span class="low">买点线 <b>{{ LOW.toFixed(2) }}</b></span>
      <span class="high">卖点线 <b>{{ HIGH.toFixed(2) }}</b></span>
    </div>
    <div id="plot" tabindex="0" aria-label="创红比历史图，可使用左右方向键查看交易日详情" @keydown="inspect">
      <VChart :key="months" ref="chart" :option="option" autoresize />
    </div>
    <div class="chart-note">
      <span>{{ visible[0].date }} 至 {{ latest.date }} · {{ visible.length.toLocaleString('zh-CN') }} 个共同交易日</span>
      <span class="decade">
        近10年
        <span>最低 <b>{{ ratio(decade.min) }}</b></span>
        <span>均值 <b>{{ ratio(decade.mean) }}</b></span>
        <span>最高 <b>{{ ratio(decade.max) }}</b></span>
      </span>
    </div>
  </section>
</template>

<style scoped>
.decade { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.decade b { color: var(--ink); font-weight: 600; }
@media (max-width: 760px) {
  .toolbar { align-items: stretch; flex-direction: column; gap: 10px; }
  .ranges button { padding: 7px 0; flex: 1; font-size: 12px; white-space: nowrap; }
  .ranges button:nth-last-child(2) { flex: 1.2; }
  .decade { width: 100%; justify-content: space-between; gap: 4px; }
}
</style>
