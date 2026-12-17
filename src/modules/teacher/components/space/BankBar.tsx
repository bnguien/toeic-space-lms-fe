import type { ReactNode } from "react";
import { BarActions, BarTabs, BarTitle } from "@/shared/components/Space";

export type BankView = "exams" | "parts" | "sets";

/** Page bar of "Ngân hàng đề": the same three tabs on the exams, parts and own practice-set views. */
export function BankBar({
  view,
  context,
  actions,
}: {
  view: BankView;
  context?: ReactNode;
  /** Right end: the view's primary action. */
  actions?: ReactNode;
}) {
  return (
    <>
      <BarTitle title="Ngân hàng đề" context={context} />
      <BarActions>
        <BarTabs
          label="Xem ngân hàng"
          value={view}
          tabs={[
            { value: "exams", label: "Đề thi", to: "/teacher/bank" },
            { value: "parts", label: "Theo part", to: "/teacher/bank?view=parts&part=1" },
            { value: "sets", label: "Bộ luyện tập của tôi", to: "/teacher/practice-sets" },
          ]}
        />
        {actions}
      </BarActions>
    </>
  );
}
