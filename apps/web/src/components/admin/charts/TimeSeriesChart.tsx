"use client";

import dynamic from "@/components/LazyComponent";
import type { TimeSeriesChartProps } from "./TimeSeriesChart.impl";

export type { TimeSeriesChartProps };

export const TimeSeriesChart = dynamic<TimeSeriesChartProps>(
  () => import("./TimeSeriesChart.impl").then((m) => m.TimeSeriesChart),
  { ssr: false, loading: () => null }
);
