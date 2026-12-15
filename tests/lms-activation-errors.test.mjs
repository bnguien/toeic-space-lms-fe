import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import { createServer } from "vite";

function axiosError(status, data = {}) {
  const error = new axios.AxiosError("request failed", "ERR_BAD_REQUEST");
  error.response = { status, data, statusText: "", headers: {}, config: {} };
  return error;
}

test("first-login password errors distinguish an expired session from a weak password", async () => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-activation-error-tests",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { getActivateAccountErrorMessage } = await server.ssrLoadModule(
      "/src/modules/auth/utils/password-errors.ts",
    );

    const expired = getActivateAccountErrorMessage(axiosError(400, { code: "TOKEN_EXPIRED" }));
    assert.equal(expired.sessionInvalid, true);
    assert.match(expired.message, /hết hạn/);
    assert.match(expired.message, /đăng nhập/);
    assert.doesNotMatch(expired.message, /liên hệ quản trị viên/);

    for (const code of ["TOKEN_INVALID", "TOKEN_USED"]) {
      const invalid = getActivateAccountErrorMessage(axiosError(400, { code }));
      assert.equal(invalid.sessionInvalid, true, code);
      assert.match(invalid.message, /đăng nhập/);
    }

    const unchanged = getActivateAccountErrorMessage(
      axiosError(400, { code: "PASSWORD_UNCHANGED" }),
    );
    assert.equal(unchanged.sessionInvalid, false);
    assert.match(unchanged.message, /khác mật khẩu tạm/);

    const weak = getActivateAccountErrorMessage(axiosError(400, { code: "VALIDATION_ERROR" }));
    assert.equal(weak.sessionInvalid, false);
    assert.match(weak.message, /8–128/);
    assert.match(weak.message, /chữ in hoa/);

    const offline = getActivateAccountErrorMessage(new Error("offline"));
    assert.equal(offline.sessionInvalid, false);
    assert.match(offline.message, /thử lại/);
  } finally {
    await server.close();
  }
});

test("admin resend activation explains 429 without promising a fixed retry window", async () => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-activation-error-tests",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { resendActivationErrorMessage } = await server.ssrLoadModule(
      "/src/modules/admin/utils/userManagement.ts",
    );

    const limited = resendActivationErrorMessage(axiosError(429));
    assert.match(limited, /60 giây/);
    assert.match(limited, /5 lần trong 24 giờ/);
    assert.doesNotMatch(limited, /sau 60 giây (bạn|anh|chị)? ?(có thể|chắc|sẽ)/i);

    const conflict = resendActivationErrorMessage(axiosError(409));
    assert.match(conflict, /chờ kích hoạt/);

    const forbidden = resendActivationErrorMessage(axiosError(403));
    assert.match(forbidden, /Chỉ quản trị viên/);

    const offline = resendActivationErrorMessage(new Error("offline"));
    assert.match(offline, /thử lại/);
  } finally {
    await server.close();
  }
});
