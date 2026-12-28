<script setup>
import { computed, ref } from 'vue'
import VChart from 'vue-echarts'
import { use, graphic } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, MarkPointComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'

use([LineChart, GridComponent, MarkPointComponent, TooltipComponent, SVGRenderer])

const props = defineProps({ points: { type: Array, required: true } })
const chart = ref()
const years = ref(0)
const latest = computed(() => props.points.at(-1))
const visible = computed(() => {
  if (!years.value) return props.points
  const end = latest.value.date
  const start = `${Number(end.slice(0, 4)) - years.value}${end.slice(4)}`
  return props.points.filter(p => p.date >= start)
})
const ratio = n => n?.toFixed(4) ?? '—'

function tooltip(p) {
  if (!p) return ''
  const rank = p.rank === null ? '样本不足' : (p.rank * 100).toFixed(2) + '%'
  return [
    p.date, `创红比         ${ratio(p.ratio)}`, `历史分位     ${rank}`,
    `创业板指     ${p.growth.toFixed(2)}`, `中证红利     ${p.dividend.toFixed(2)}`,
    `20% 分位线  ${ratio(p.low)}`, `80% 分位线  ${ratio(p.high)}`
  ].join('\n')
}

const option = computed(() => {
  const data = visible.value
  const series = (key, color) => ({
    type: 'line', data: data.map(p => p[key]), showSymbol: false, color,
    lineStyle: key === 'ratio' ? { width: 2 } : { width: 1.5, type: 'dashed' }
  })
  return {
    animation: false,
    grid: { left: 40, right: 16, top: 30, bottom: 30 },
    tooltip: {
      trigger: 'axis', confine: true, renderMode: 'richText', textStyle: { fontSize: 13 },
      formatter: ([item]) => tooltip(data[item.dataIndex])
    },
    xAxis: {
      type: 'category', data: data.map(p => p.date), boundaryGap: false,
      axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { formatter: date => date.slice(0, 7), hideOverlap: true, color: '#596b86', margin: 12 }
    },
    yAxis: {
      type: 'value', scale: true, splitNumber: 7, boundaryGap: ['6%', '4%'],
      axisLabel: { formatter: n => n.toFixed(2), color: '#596b86' },
      splitLine: { lineStyle: { type: 'dashed', color: '#dce4ef' } }
    },
    series: [
      { ...series('low', '#07806d'), areaStyle: { origin: 'start', color: '#d4f5e9' } },
      { ...series('high', '#b55b15'), areaStyle: { origin: 'end', color: '#fff1df' } },
      {
        ...series('ratio', '#245be4'),
        areaStyle: { color: new graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: '#3167ef55' }, { offset: 1, color: '#3167ef00' }
        ]) },
        markPoint: {
          symbol: 'circle', symbolSize: 8, itemStyle: { borderColor: 'white', borderWidth: 2 },
          label: { color: '#152647', fontWeight: 600, formatter: p => ratio(p.value), textBorderColor: 'white', textBorderWidth: 3 },
          data: [
            { type: 'max', label: { position: 'top' } },
            { type: 'min', label: { position: 'bottom' } },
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
        <button v-for="n in [1, 3, 5, 0]" :key="n" :aria-pressed="years === n"
                @click="years = n; selected = -1">{{ n ? `近${n}年` : '全部' }}</button>
      </div>
    </div>
    <div class="legend">
      <span>创红比</span>
      <span class="low">20% 分位线 <b>{{ ratio(latest.low) }}</b></span>
      <span class="high">80% 分位线 <b>{{ ratio(latest.high) }}</b></span>
    </div>
    <div id="plot" tabindex="0" aria-label="创红比历史图，可使用左右方向键查看交易日详情" @keydown="inspect">
      <VChart :key="years" ref="chart" :option="option" autoresize />
    </div>
    <div class="chart-note">
      <span>{{ visible[0].date }} 至 {{ latest.date }} · {{ visible.length.toLocaleString('zh-CN') }} 个共同交易日</span>
      <span>分位始终按截至当日的全部历史计算</span>
    </div>
  </section>
</template>
