import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { usePopover } from "@/shared/hooks/usePopover";
import type { PracticePool } from "../types/assignment.types";
import { LEVEL_NAMES, levelsLabel } from "../utils/practiceLevels";
import styles from "./AssignmentForm.module.css";

/** Mức độ: a combobox of checkboxes; none ticked means every level. */
export function LevelPicker({
  levels,
  value,
  onChange,
}: {
  levels: PracticePool["levels"];
  value: number[];
  onChange: (levels: number[]) => void;
}) {
  const { open, toggle, anchorRef, triggerRef } = usePopover();
  const listId = useId();
  const pick = (level: number) =>
    onChange(value.includes(level) ? value.filter((item) => item !== level) : [...value, level]);

  return (
    <div
      className={styles.combo}
      ref={anchorRef}
      // Escape closes the list, not the dialog around it.
      onKeyDown={(event) => open && event.key === "Escape" && event.preventDefault()}
    >
      <button
        ref={triggerRef}
        type="button"
        className={styles.comboButton}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        disabled={levels.length === 0}
        onClick={toggle}
      >
        <span>{levels.length === 0 ? "Part này chưa chia mức độ" : levelsLabel(value)}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.comboList} id={listId} role="group" aria-label="Mức độ">
          {levels.map((item) => (
            <label key={item.level} className={styles.comboItem}>
              <input
                type="checkbox"
                checked={value.includes(item.level)}
                onChange={() => pick(item.level)}
              />
              <span>
                {LEVEL_NAMES[item.level - 1]}
                {item.targetScore && <small>{item.targetScore}+</small>}
              </span>
              <em>{item.available.toLocaleString("vi-VN")}</em>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
