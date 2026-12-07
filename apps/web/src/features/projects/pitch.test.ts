import { describe, expect, it } from "vitest";
import { emptyData, normalizeData, shortName, storyFilled, type DossierData } from "./document";
import { assemblePitch, countWords, pitchText, secondsFor } from "./pitch";

// ShopFlow, đúng sáu ô trong wireframe.
const SHOPFLOW: DossierData = {
  ...emptyData(),
  story: {
    problem: "API đặt hàng cho shop nhỏ bán qua mạng xã hội: nhận đơn, giữ tồn kho, báo shop khi có đơn mới.",
    architecture: "Spring Boot modular monolith, PostgreSQL, Redis giữ tồn kho nóng, Kafka đẩy sự kiện đơn sang service thông báo.",
    mine: "Phần đặt hàng và giữ tồn kho: thiết kế bảng, API, test, deploy bằng Docker Compose.",
    team: "Service thông báo (Minh làm), trang quản trị.",
    ai: "Controller, DTO, mapper. Em đã đọc lại và sửa phần validate.",
    situation: "50 người cùng đặt món cuối thì bán quá tồn: kho âm 7 lần trong tuần chạy thử.",
    task: "Em giữ luồng trừ tồn kho.",
    action: "So khoá bi quan (SELECT … FOR UPDATE) với UPDATE có điều kiện stock >= qty; chọn cách sau vì không giữ khoá suốt request.",
    result: "Test 50 luồng song song: không còn âm tồn; test chạy trong CI bằng Testcontainers.",
    users: "Chưa có user thật",
    rps: "220 (test tải)",
    p99: "120 ms",
    data: "1,2 triệu đơn sinh giả",
    measure: "k6, Micrometer + Prometheus",
    hindsight: "Tách thông báo thành service riêng quá sớm: lúc đó muốn học Kafka. Giờ em để nó là một module, đỡ dual write.",
  },
};

describe("assemblePitch", () => {
  it("Given all six fields, Then six parts in order, opening with the project name and keeping tech names capitalised", () => {
    const pitch = assemblePitch(SHOPFLOW, "ShopFlow: API đặt hàng");
    expect(pitch.parts.map((part) => part.key)).toEqual(["problem", "architecture", "role", "challenge", "scale", "hindsight"]);
    expect(pitch.parts[0].text).toBe("ShopFlow là API đặt hàng cho shop nhỏ bán qua mạng xã hội: nhận đơn, giữ tồn kho, báo shop khi có đơn mới.");
    expect(pitch.parts[1].text).toBe("Kiến trúc là Spring Boot modular monolith, PostgreSQL, Redis giữ tồn kho nóng, Kafka đẩy sự kiện đơn sang service thông báo.");
    expect(pitch.parts[2].text).toBe("Em tự làm phần đặt hàng và giữ tồn kho: thiết kế bảng, API, test, deploy bằng Docker Compose. Người khác trong team làm service thông báo (Minh làm), trang quản trị. Phần AI viết: controller, DTO, mapper. Em đã đọc lại và sửa phần validate.");
    expect(pitch.parts[4].text).toBe("Người dùng chưa có user thật, RPS cao điểm 220 (test tải), p99 120 ms, dữ liệu 1,2 triệu đơn sinh giả; đo bằng k6, Micrometer + Prometheus.");
    expect(pitch.parts[5].text.startsWith("Nếu làm lại, tách thông báo")).toBe(true);
  });

  it("Then seconds follow 150 words per minute and the four checks pass for a good pitch", () => {
    const pitch = assemblePitch(SHOPFLOW, "ShopFlow: API đặt hàng");
    expect(pitch.words).toBe(countWords(pitchText(pitch)));
    expect(pitch.seconds).toBe(Math.round((pitch.words / 150) * 60));
    expect(pitch.words).toBeGreaterThan(150);
    expect(pitch.checks.filter((check) => !check.ok).map((check) => check.key)).toEqual(pitch.seconds <= 90 ? [] : ["underLimit"]);
  });

  it("Given an empty dossier, Then no parts, zero seconds, and the checks fail", () => {
    const pitch = assemblePitch(emptyData(), "Dự án mới");
    expect(pitch).toMatchObject({ parts: [], words: 0, seconds: 0 });
    expect(pitch.checks.map((check) => check.ok)).toEqual([false, true, false, false]);
  });

  it("Given 'bọn em', a tech name in the problem and no numbers, Then those checks fail", () => {
    const data = { ...emptyData(), story: { problem: "Hệ thống Kafka xử lý đơn", mine: "Bọn em làm hết", rps: "khá cao" } };
    const checks = Object.fromEntries(assemblePitch(data, "X").checks.map((check) => [check.key, check.ok]));
    expect(checks).toEqual({ numbers: false, firstPerson: false, problemFirst: false, underLimit: true });
  });

  it("Given a problem that already starts with the name, Then the name is not repeated", () => {
    const data = { ...emptyData(), story: { problem: "ShopFlow nhận đơn cho shop nhỏ" } };
    expect(assemblePitch(data, "ShopFlow").parts[0].text).toBe("ShopFlow nhận đơn cho shop nhỏ.");
  });

  it("Given 300 words, Then 120 seconds (over the limit)", () => {
    const data = { ...emptyData(), story: { problem: Array.from({ length: 300 }, () => "chữ").join(" ") } };
    const pitch = assemblePitch(data, "");
    expect(pitch.seconds).toBe(120);
    expect(pitch.checks.find((check) => check.key === "underLimit")?.ok).toBe(false);
    expect(secondsFor(150)).toBe(60);
  });
});

describe("document", () => {
  it("counts a field as filled when any of its boxes has text", () => {
    expect(storyFilled(SHOPFLOW)).toBe(6);
    expect(storyFilled({ ...emptyData(), story: { team: "x", rps: " ", hindsight: "y" } })).toBe(2);
  });

  it("normalizes unknown or broken documents", () => {
    expect(normalizeData(null)).toEqual(emptyData());
    expect(normalizeData({ v: 1, stack: [{ id: "kafka", ver: 3 }, { nope: 1 }], story: { problem: "x", bogus: "y" }, answers: { "a/b": "ok", "c/d": "maybe" } })).toEqual({
      v: 1,
      stack: [{ id: "kafka", ver: "3" }],
      story: { problem: "x" },
      answers: { "a/b": "ok" },
    });
  });

  it("takes the short name before the colon", () => {
    expect(shortName("ShopFlow: API đặt hàng")).toBe("ShopFlow");
    expect(shortName("MiniWallet (bài tập SteelReed)")).toBe("MiniWallet (bài tập SteelReed)");
  });
});
