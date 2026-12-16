import assert from "node:assert/strict";
import test from "node:test";
import { isGenericStep, waitingHint } from "../src/modules/teacher/assistant/utils/waitingHint.ts";

test("waiting hint climbs with time and never leaves the screen stuck", () => {
  assert.equal(waitingHint(1_000), null);
  assert.match(waitingHint(5_000), /chờ em chút/);
  assert.match(waitingHint(12_000), /sắp có kết quả/);
  assert.match(waitingHint(25_000), /Gần xong/);
  assert.match(waitingHint(40_000), /sắp xong/);
  assert.match(waitingHint(90_000), /lâu hơn thường lệ/);
});

test("only the generic busy steps are replaced by the hint", () => {
  assert.equal(isGenericStep("Đang suy nghĩ"), true);
  assert.equal(isGenericStep("Đang soạn thẻ xác nhận"), false);
});
