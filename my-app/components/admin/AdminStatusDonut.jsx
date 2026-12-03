'use client'

import { useState } from 'react'
import { Cell, Pie, PieChart } from 'recharts'
import { formatNumber } from '@/lib/format'
import { useLanguage } from '@/components/LanguageContext'

/**
 * Status donut, adapted from the library-dashboard registry's two-ring chart.
 * A thick, lighter body sits under a thin, solid outer rim; hovering a slice
 * swaps the centre value and label. Colours are the app's palette tones passed
 * in from the caller, so the chart never introduces a colour of its own.
 *
 * `data` is [{ name, value, tone }]; `label` is the resting centre caption.
 */
export default function AdminStatusDonut({ data, total, label, size = 190 }) {
  const { lang } = useLanguage()
  const [activeIndex, setActiveIndex] = useState(null)

  const activeDatum = activeIndex !== null ? data[activeIndex] : null
  const displayValue = activeDatum ? activeDatum.value : total
  const displayLabel = activeDatum ? activeDatum.name : label

  const center = size / 2
  // Thin deep outer rim + thicker lighter body.
  const deepOuter = center - 1
  const deepInner = deepOuter - 8
  const lightOuter = deepInner
  const lightInner = deepOuter - 31
  const gap = 2.5

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div aria-hidden="true">
        <PieChart width={size} height={size} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          {/* Lighter inner body */}
          <Pie
            data={data}
            cx={center}
            cy={center}
            dataKey="value"
            innerRadius={lightInner}
            outerRadius={lightOuter}
            paddingAngle={gap}
            startAngle={90}
            endAngle={-270}
            stroke="none"
            isAnimationActive
            animationDuration={800}
            onMouseEnter={(_, index) => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(null)}
          >
            {data.map((entry, index) => (
              <Cell
                key={`light-${entry.name}`}
                fill={entry.tone}
                fillOpacity={0.45}
                opacity={activeIndex === null || activeIndex === index ? 1 : 0.4}
                style={{ transition: 'opacity 200ms ease-in-out' }}
              />
            ))}
          </Pie>

          {/* Solid outer rim */}
          <Pie
            data={data}
            cx={center}
            cy={center}
            dataKey="value"
            innerRadius={deepInner}
            outerRadius={deepOuter}
            paddingAngle={gap}
            startAngle={90}
            endAngle={-270}
            stroke="none"
            isAnimationActive
            animationDuration={800}
            pointerEvents="none"
          >
            {data.map((entry, index) => (
              <Cell
                key={`deep-${entry.name}`}
                fill={entry.tone}
                opacity={activeIndex === null || activeIndex === index ? 1 : 0.4}
                style={{ transition: 'opacity 200ms ease-in-out' }}
              />
            ))}
          </Pie>
        </PieChart>
      </div>

      <div
        className="pointer-events-none absolute flex flex-col items-center justify-center text-center"
        style={{
          width: lightInner * 2,
          height: lightInner * 2,
          top: center - lightInner,
          left: center - lightInner,
        }}
      >
        <div aria-live="polite" className="flex flex-col items-center gap-0.5">
          <span className="text-2xl font-bold leading-none tracking-tight text-ink">
            {formatNumber(displayValue ?? 0, lang)}
          </span>
          <span className="mt-1 max-w-[7rem] text-xs font-medium text-ink/60">{displayLabel}</span>
        </div>
      </div>
    </div>
  )
}
