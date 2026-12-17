import { withUnit } from "@/shared/utils/numberFormat";

/** A dashed horizontal guide, e.g. the class average across the bars. */
export interface ChartReference {
  value: number;
  label: string;
  /** Leave the name off the plot when the caller shows it in a key of its own. */
  hideLabel?: boolean;
}

/** Text of a reference line: "TB lớp 61,7%". */
export const referenceText = (reference: ChartReference, unit?: string) =>
  `${reference.label} ${withUnit(Math.round(reference.value * 10) / 10, unit)}`;
