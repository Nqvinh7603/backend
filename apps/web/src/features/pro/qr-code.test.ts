import { describe, expect, it } from "vitest";
import { isAppleTouch } from "./qr-code";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

describe("isAppleTouch: máy nào lưu ảnh QR qua bảng chia sẻ", () => {
  it.each([
    ["iPhone, Safari", `${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`, 5, true],
    ["iPhone, trong app Threads", `${IPHONE} Mobile/22B83 Barcelona 360.0.0.30.109`, 5, true],
    ["iPad tự xưng là Mac", MAC, 5, true],
    ["Mac", MAC, 0, false],
    ["Android", "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36", 5, false],
  ])("%s", (_name, userAgent, maxTouchPoints, expected) => {
    expect(isAppleTouch({ userAgent, maxTouchPoints })).toBe(expected);
  });
});
