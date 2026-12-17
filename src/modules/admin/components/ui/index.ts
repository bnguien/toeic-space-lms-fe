export { AdminPage, Card, CardGrid, Section, type PageTheme } from "./AdminPage";
export { Badge, type Tone } from "./Badge";
export { Button, ButtonLink, IconButton } from "./Button";
/** Charts and number formats live once in the shared kit; admin keeps importing them from here. */
export {
  BarChart,
  Breakdown,
  ChartLegend,
  DonutChart,
  LineChart,
  SegmentBar,
  TrendChart,
  TrendLegend,
  type BreakdownRow,
  type ChartDatum,
  type ChartSeries,
  type ChartLegendItem as LegendItem,
  type DonutSlice,
  type Segment,
  type TrendSeries,
} from "@/shared/components/ui";
export { formatCompact, formatNumber, withUnit } from "@/shared/utils/numberFormat";
export { collectPages, downloadCsv, type CsvColumn } from "./csv";
export { DataTable, Pagination, type Column } from "@/shared/components/ui";
export { DataToolbar, Segmented, type FilterField, type ToolbarAction } from "./DataToolbar";
export { Drawer, DrawerSection, Facts, Highlights } from "./Drawer";
export { EmptyState } from "./EmptyState";
export { ConfirmDialog, Modal } from "./Modal";
export { ListHero, OverviewHero, type HeroStat, type SummaryItem } from "./Summaries";
export {
  DEFAULT_TIME_RANGE,
  TIME_RANGES,
  timeRangeInfo,
  useTimeRange,
  type TimeRange,
} from "./timeRange";
export { TimeRangeFilter } from "./TimeRangeFilter";
export { useListParams } from "./useListParams";
