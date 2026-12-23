import { describe, expect, it } from "vitest";
import { postLook } from "./post-look";

describe("màu và hình của bài", () => {
  it("màu theo chặng, không có chặng thì theo khu vực, không có gì thì màu chung", () => {
    expect(postLook({ slug: "x", area: "database" }, "spring").cover).toBe("spring");
    expect(postLook({ slug: "x", area: "database" }).cover).toBe("database");
    expect(postLook({ slug: "x" })).toEqual({ cover: "all", art: "post" });
  });

  it.each([
    ["kafka-producer-ben-trong", "distributed"],
    ["rabbitmq-ack-prefetch", "queue"],
    ["luong-mong-muon", "talk"],
    ["idempotency-kafka-va-ipn-thanh-toan", "money"],
    ["thiet-ke-news-feed-threads", "chat"],
    ["test-spring-boot-slice-va-testcontainers", "qa"],
    ["phong-van-bi-hoi-transactional-khong-chay", "spring"],
    ["cte-de-quy-window-function-va-bang-tam", "database"],
  ])("%s → %s", (slug, art) => expect(postLook({ slug, area: "spring" }).art).toBe(art));

  it("chỉ khớp từ nguyên: không có từ khoá thì theo khu vực", () => {
    expect(postLook({ slug: "storage-va-digest", area: "java-core" }).art).toBe("java");
  });
});
