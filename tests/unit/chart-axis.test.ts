import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  axisLabelWidth,
  axisTicks,
  estimateTextWidth,
  formatTick,
  layoutCategoryLabels,
  wrapLabel,
} from '../../src/shared/chartAxis'

describe('chartAxis – vạch trục', () => {
  it('đề IELTS Task 1 max 1.6: vạch đều 0.4, không làm tròn lệch (d-en-productive-01)', () => {
    expect(axisTicks(1.6)).toEqual([0, 0.4, 0.8, 1.2, 1.6])
    expect(axisTicks(1.6).map(formatTick)).toEqual(['0', '0.4', '0.8', '1.2', '1.6'])
  })

  it('chọn bộ vạch có vạch cuối sát max, hòa thì gần 5 đoạn', () => {
    expect(axisTicks(100)).toEqual([0, 20, 40, 60, 80, 100])
    expect(axisTicks(140)).toEqual([0, 20, 40, 60, 80, 100, 120, 140])
    expect(axisTicks(7)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(axisTicks(600)).toEqual([0, 100, 200, 300, 400, 500, 600])
    expect(axisTicks(12)).toEqual([0, 2, 4, 6, 8, 10, 12])
    expect(axisTicks(45).at(-1)).toBe(50)
  })

  it('giới hạn số đoạn và miền rỗng', () => {
    expect(axisTicks(140, { maxTicks: 5 }).length - 1).toBeLessThanOrEqual(5)
    expect(axisTicks(0)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(axisTicks(Number.NaN)[0]).toBe(0)
  })

  it('nhãn vạch là số sạch', () => {
    expect(formatTick(0.30000000000000004)).toBe('0.3')
    expect(formatTick(2.5)).toBe('2.5')
    expect(formatTick(40)).toBe('40')
  })

  it('mọi biểu đồ cột/đường của bộ đề: vạch phủ số liệu, mỗi nhãn đúng giá trị vạch, bước đều', () => {
    const raw = JSON.parse(
      readFileSync(resolve(__dirname, '../../src/content/packs/ielts-bandready/writing.json'), 'utf8'),
    ) as { prompts: { chart?: Record<string, unknown> }[] }
    type C = {
      kind: string
      y_axis?: { max?: number; min?: number }
      series?: { values: number[] }[]
      x_axis?: { categories?: string[] }
      panels?: C[]
    }
    const charts: C[] = []
    const walk = (c?: C) => {
      if (!c) return
      if (c.kind === 'mixed') c.panels?.forEach(walk)
      else if (/bar|line/.test(c.kind)) charts.push(c)
    }
    raw.prompts.forEach((p) => walk(p.chart as C | undefined))
    expect(charts.length).toBeGreaterThan(10)
    for (const c of charts) {
      const series = c.series ?? []
      const n = c.x_axis?.categories?.length ?? 0
      const dataMax =
        c.kind === 'stacked_bar'
          ? Math.max(...Array.from({ length: n }, (_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0)))
          : Math.max(...series.flatMap((s) => s.values))
      const ticks = axisTicks(Math.max(c.y_axis?.max ?? 0, dataMax), { min: c.y_axis?.min ?? 0 })
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(dataMax)
      const step = (ticks[1] as number) - (ticks[0] as number)
      ticks.forEach((t, i) => {
        expect(Number(formatTick(t))).toBeCloseTo(t, 9)
        if (i > 0) expect(t - (ticks[i - 1] as number)).toBeCloseTo(step, 9)
      })
    }
  })
})

describe('chartAxis – nhãn', () => {
  it('ước bề rộng chữ tăng theo cỡ và độ dài', () => {
    expect(estimateTextWidth('Walking', 12)).toBeGreaterThan(estimateTextWidth('Car', 12))
    expect(estimateTextWidth('Walking', 16)).toBeGreaterThan(estimateTextWidth('Walking', 12))
    expect(axisLabelWidth([0, 0.4, 1.6])).toBeGreaterThan(20)
  })

  it('xuống dòng theo khoảng trắng, trả null khi một từ quá rộng', () => {
    expect(wrapLabel('Laptop or desktop computer', 110)).toEqual(['Laptop or desktop', 'computer'])
    expect(wrapLabel('Supercalifragilistic', 40)).toBeNull()
  })

  it('đặt nhãn: một dòng khi vừa, hai dòng khi chia được, xoay khi không chia được; không cắt chữ', () => {
    expect(layoutCategoryLabels(['2010', '2012'], 80).mode).toBe('flat')
    const wrap = layoutCategoryLabels(['Cooking and food', 'Childcare'], 70)
    expect(wrap.mode).toBe('wrap')
    const tilt = layoutCategoryLabels(['Car', 'Bus', 'Metro', 'Bicycle', 'Walking', 'Taxi'], 40)
    expect(tilt.mode).toBe('tilt')
    expect(tilt.lines.map((l) => l[0])).toEqual(['Car', 'Bus', 'Metro', 'Bicycle', 'Walking', 'Taxi'])
    expect(tilt.height).toBeGreaterThan(wrap.height - 20)
  })
})
