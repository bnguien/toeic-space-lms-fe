import type { ReactNode } from "react";
import { Layers } from "lucide-react";
import { MediaCard, cardArt } from "@/shared/components/ui";
import { titleParts } from "@/shared/utils/titleParts";
import type { PracticeSet } from "../api/practice-sets.api";
import { kindLabels, levelLabel, partLabel } from "../utils/practice";

/**
 * Practice-set card (teacher's own sets and the learner catalogue): the shared MediaCard.
 * The title stays on its own line; Part, level / kind, size and duration become chips,
 * including the facts packed into generated titles ("Luyện Part 5 · Trung cấp 650+ · 20 câu").
 */
export function PracticeSetCard({
  set,
  index,
  to,
  corner,
  action = "Xem chi tiết",
}: {
  set: PracticeSet & { questionCount?: number };
  index: number;
  to: string;
  corner?: ReactNode;
  action?: string;
}) {
  const { title, facts } = titleParts(set.title);
  const part = partLabel(set.part);
  const level = set.kind === "Level" ? levelLabel(set.level) : kindLabels[set.kind];
  const count = set.questionCount;
  // Facts already in the title are not repeated as chips.
  const known = [part, level, count != null ? `${count} câu` : ""].map((item) =>
    item.toLowerCase(),
  );
  const extra = facts.filter(
    (fact) => !known.some((item) => item && fact.toLowerCase().includes(item.toLowerCase())),
  );
  return (
    <MediaCard
      title={title}
      art={cardArt("exam", index)}
      icon={<Layers />}
      corner={corner}
      to={to}
      chips={[
        part,
        level,
        ...(count != null ? [`${count} câu`] : []),
        `${set.durationMinutes} phút`,
        ...extra,
      ]}
      footer={set.description ? <span>{set.description}</span> : undefined}
      action={action}
    />
  );
}
