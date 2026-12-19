"use client"

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { PracticeWeek } from "@/lib/practice-trend"
import type { Section } from "@/types"

// Extracted so it can be lazy-loaded — recharts (~97KB gz) is the single
// heaviest dependency on /analytics (the app's largest route). Keeping it in
// its own chunk means the rest of the analytics page (topic tables, pacing,
// calibration) renders and hydrates before the chart library arrives.
export default function ScoreTrajectoryChart({
  data, section,
}: {
  data: PracticeWeek[]
  section: "Overall" | Section
}) {
  const secondary = (key: Section) => ({
    hide: section !== "Overall" && section !== key,
    strokeWidth: section === key ? 2.5 : 1.5,
    strokeDasharray: section === key ? undefined : "4 4",
    dot: section === key ? { r: 3 } : false as const,
    isAnimationActive: false,
  })
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 10, right: 22, bottom: 0, left: -15 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis
          dataKey="weekLabel"
          minTickGap={18}
          tick={{ fill: "#b5b3ae", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          domain={[0, 100]}
          unit="%"
          tick={{ fill: "#b5b3ae", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "#0A0A0A",
            border: "1px solid rgba(201,168,76,0.2)",
            borderRadius: 6,
            fontSize: 12,
          }}
          labelStyle={{ color: "#C0C0C0" }}
          formatter={(value, name) => {
            const label = String(name)
            if (value === null || value === undefined) return ["—", label]
            return [`${value}%`, label]
          }}
        />
        <Line
          type="linear"
          dataKey="overallAccuracy"
          hide={section !== "Overall"}
          isAnimationActive={false}
          stroke="#C9A84C"
          strokeWidth={2.5}
          dot={{ fill: "#C9A84C", r: 3 }}
          name="Overall"
        />
        <Line
          type="linear"
          dataKey="quant"
          stroke="#c0c0c0"
          name="Quant"
          {...secondary("Quant")}
        />
        <Line
          type="linear"
          dataKey="di"
          stroke="#3ECF8E"
          name="Data Insights"
          {...secondary("DI")}
        />
        <Line
          type="linear"
          dataKey="verbal"
          stroke="#e8c97a"
          name="Verbal"
          {...secondary("Verbal")}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
