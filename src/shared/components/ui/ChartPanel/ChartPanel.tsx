import type { ReactNode } from "react";
import { ChartColumn, ChartLine } from "lucide-react";

import { Select } from "@/shared/components/Select";
import { useStoredState } from "@/shared/hooks/useStoredState";

import { BarChart, LineChart, type ChartDatum, type ChartSeries } from "../Charts/Charts";
import { referenceText, type ChartReference } from "../Charts/chartText";
import { Segmented } from "../Segmented/Segmented";
import { EmptyState } from "../StatusView/EmptyState";
import { cx } from "../types";
import styles from "./ChartPanel.module.css";

export type ChartKind = "bar" | "line";

/** One measure the panel can draw: what the metric select lists. */
export interface ChartPanelMetric {
  key: string;
  /** Option label in the metric select, e.g. "Điểm TB theo bài". */
  label: string;
  series: ChartSeries[];
  data: ChartDatum[];
  /** Unit of the values: "%", "lượt", "học viên"… */
  unit?: string;
  /** Fixed top of the value axis when the data fit under it (100 for percentages). */
  max?: number;
  /** Dashed guide across the plot, e.g. the class average; named in the key above the plot. */
  reference?: ChartReference;
  /** A distribution: wide bars that read as a histogram. */
  histogram?: boolean;
  /** The one figure that sums the metric up, e.g. { label: "TB lớp", value: "61,7%" }. */
  headline?: { label: string; value: string; tone?: "danger" };
  /** One muted line under the headline: what the axis shows, caveats. */
  note?: string;
}

export interface ChartPanelProps {
  title: string;
  metrics: ChartPanelMetric[];
  /** Remembers the metric and the chart type per browser under this key. */
  storageKey?: string;
  defaultMetric?: string;
  defaultKind?: ChartKind;
  /** Extra controls in the header, before the bar/line switch (e.g. a class select). */
  controls?: ReactNode;
  /** Plot height in px. */
  height?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

const KINDS = [
  { value: "bar" as const, label: "Cột", icon: <ChartColumn size={15} aria-hidden="true" /> },
  { value: "line" as const, label: "Đường", icon: <ChartLine size={15} aria-hidden="true" /> },
];

const isKind = (value: unknown): value is ChartKind => value === "bar" || value === "line";
const isString = (value: unknown): value is string => typeof value === "string";

const hasValues = (metric: ChartPanelMetric) =>
  metric.data.some((point) =>
    metric.series.some((item) => typeof point.values[item.key] === "number"),
  );

/**
 * One flat chart card that switches between measures and between bars and lines: a title, a
 * metric select, optional scope controls and the bar/line switch on one row, then the headline
 * figure of the chosen metric and its chart. Metric and chart type are remembered.
 */
export function ChartPanel({
  title,
  metrics,
  storageKey,
  defaultMetric,
  defaultKind = "bar",
  controls,
  height = 220,
  emptyTitle = "Chưa có dữ liệu để vẽ",
  emptyDescription,
  className,
}: ChartPanelProps) {
  const [storedMetric, setMetric] = useStoredState(
    storageKey && `chartPanel.${storageKey}.metric`,
    defaultMetric ?? metrics[0]?.key ?? "",
    isString,
  );
  const [kind, setKind] = useStoredState(
    storageKey && `chartPanel.${storageKey}.kind`,
    defaultKind,
    isKind,
  );
  const metric = metrics.find((item) => item.key === storedMetric) ?? metrics[0];
  if (!metric) return null;

  const chartProps = {
    series: metric.series,
    data: metric.data,
    unit: metric.unit,
    max: metric.max,
    reference: metric.reference && { ...metric.reference, hideLabel: true },
    height,
    label: `${title}: ${metric.label}`,
  };

  return (
    <section className={cx(styles.panel, className)} aria-label={title}>
      <header className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        <div className={styles.controls}>
          <div className={styles.metricSelect}>
            <Select
              aria-label="Dữ liệu biểu đồ"
              value={metric.key}
              options={metrics.map((item) => ({ value: item.key, label: item.label }))}
              onChange={setMetric}
            />
          </div>
          {controls}
          <Segmented
            variant="subtle"
            size="sm"
            label="Kiểu biểu đồ"
            value={kind}
            options={KINDS}
            onChange={setKind}
          />
        </div>
      </header>

      {(metric.headline || metric.note || metric.reference) && (
        <div className={styles.summary}>
          {metric.headline && (
            <p className={styles.headline}>
              <span>{metric.headline.label}</span>
              <strong data-tone={metric.headline.tone}>{metric.headline.value}</strong>
            </p>
          )}
          {metric.note && <p className={styles.note}>{metric.note}</p>}
          {metric.reference && hasValues(metric) && (
            <p className={styles.referenceKey}>
              <i aria-hidden="true" />
              {referenceText(metric.reference, metric.unit)}
            </p>
          )}
        </div>
      )}

      <div className={styles.body} style={{ minHeight: height + 30 }}>
        {!hasValues(metric) ? (
          <EmptyState size="sm" title={emptyTitle} description={emptyDescription} />
        ) : kind === "line" ? (
          <LineChart {...chartProps} points="band" />
        ) : (
          <BarChart {...chartProps} barWidth={metric.histogram ? "wide" : "thin"} />
        )}
      </div>
    </section>
  );
}
