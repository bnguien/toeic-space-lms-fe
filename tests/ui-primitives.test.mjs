import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { titleParts } from "../src/shared/utils/titleParts.ts";
import {
  dateTimeText,
  dayText,
  dayTitle,
  dueText,
  sessionText,
  timeText,
} from "../src/shared/utils/datetime.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("titleParts keeps the name on its own line and turns the rest into chips", () => {
  assert.deepEqual(titleParts("Luyện Part 5 · Trung cấp 650+ · 20 câu"), {
    title: "Luyện Part 5",
    facts: ["Trung cấp 650+", "20 câu"],
  });
  assert.deepEqual(titleParts("Part 5 – Luyện tập (20 câu)"), {
    title: "Part 5 – Luyện tập",
    facts: ["20 câu"],
  });
  assert.deepEqual(titleParts("Part 1 Luyện Tập Căn bản (Mục tiêu 450+)"), {
    title: "Part 1 Luyện Tập Căn bản",
    facts: ["Mục tiêu 450+"],
  });
  assert.deepEqual(titleParts("Crack TOEIC Vol 1 - Test 01"), {
    title: "Crack TOEIC Vol 1 - Test 01",
    facts: [],
  });
  // A title that is only a bracket stays whole.
  assert.deepEqual(titleParts("(Nháp)"), { title: "(Nháp)", facts: [] });
});

test("datetime speaks one format: 24 h, T2…CN, day/month, Hôm nay", () => {
  const now = new Date(2026, 11, 16, 9, 0); // Wednesday 16/12/2026
  const tonight = new Date(2026, 11, 16, 18, 30);
  const friday = new Date(2026, 11, 18, 21, 0);
  assert.equal(timeText(tonight), "18:30");
  assert.equal(dayText(tonight, now), "Hôm nay");
  assert.equal(dayText(new Date(2026, 11, 17, 8), now), "Ngày mai");
  assert.equal(dayText(friday, now), "T6 18/12");
  assert.equal(dayText(new Date(2026, 11, 20), now), "CN 20/12");
  assert.equal(dayText(new Date(2025, 0, 6), now), "T2 06/01/2025");
  assert.equal(dayTitle(tonight, now), "Thứ Tư, 16/12");
  assert.equal(dateTimeText(friday, now), "21:00 · T6 18/12");
  assert.equal(dueText(friday, now), "Hạn 21:00 · T6 18/12");
  assert.equal(dueText(null, now), "Không hạn");
  assert.equal(sessionText(tonight, new Date(2026, 11, 16, 20, 0), now), "Hôm nay · 18:30–20:00");
});

test("the shared table, pagination and card live once in src/shared and admin re-exports them", () => {
  const adminUi = read("src/modules/admin/components/ui/index.ts");
  assert.match(adminUi, /DataTable, Pagination, type Column \} from "@\/shared\/components\/ui"/);
  const shared = read("src/shared/components/ui/index.ts");
  for (const name of ["DataTable", "Pagination", "MediaCard", "MediaCardGrid"])
    assert.match(shared, new RegExp(`\\b${name}\\b`));
});

test("buttons are flat: primary, secondary, ghost and danger carry no shadow", () => {
  const css = read("src/shared/components/ui/Button/Button.module.css");
  for (const variant of ["primary", "secondary", "ghost", "danger"]) {
    const blocks = [
      ...css.matchAll(new RegExp(`data-variant="${variant}"\\][^{]*\\{([^}]*)\\}`, "g")),
    ];
    assert.ok(blocks.length > 0, `${variant} is styled`);
    for (const [, body] of blocks) assert.doesNotMatch(body, /--btn-shadow:\s*0/);
  }
  assert.match(css, /\[data-surface="dark"\]/, "buttons adapt inside the dark page bar");
});
