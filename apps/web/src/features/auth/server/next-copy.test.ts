import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProPlan } from "@/features/pro/types";
import { AI_ANSWERS_PER_DAY } from "@/features/pro/limits";
import { checkoutCopy, nextCopy } from "./next-copy";

const content = vi.hoisted(() => ({ access: "free" as string, max: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/features/interview/server/catalog", () => ({ getTopic: async (_: string, topic: string) => (topic === "jvm" ? { questions: [{ slug: "gc", title: "GC dọn vùng nào?", access: content.access, ...(content.max ? { max: true } : {}) }] } : undefined) }));
vi.mock("@/features/posts/server/content", () => ({ getPosts: async () => [{ slug: "kafka-lag", title: "Kafka lag" }], getPostAccess: async () => content.access }));
vi.mock("@/features/pro/server/plans", () => ({ getPublicPricing: async () => null }));

const plan = (code: string, name: string, priceVnd: number): ProPlan => ({ code, name, priceVnd, months: 3 });
const pricing = { plans: [plan("PRO_3M", "Pro 3 tháng", 109000), plan("PRO_12M", "Pro 12 tháng", 199000)], combo: null, deals: [{ planCode: "PRO_3M", priceVnd: 69000, endsAt: "2026-12-27T16:59:59Z" }] };
const during = Date.parse("2026-12-23T00:00:00Z");
const after = Date.parse("2026-12-28T00:00:00Z");
const pick = (code: string, hasVoucher = false) => ({ plan: code, hasVoucher });

describe("nextCopy", () => {
  beforeEach(() => {
    content.access = "free";
    content.max = false;
  });

  it("Given AI grading, Then the free daily quota is the real one", async () => {
    expect((await nextCopy("vi", "/interview/ai/"))?.lead).toContain(`${AI_ANSWERS_PER_DAY.free} câu mỗi ngày`);
  });

  it("Given a question, Then its real title is shown and the promise matches its access", async () => {
    expect((await nextCopy("vi", "/interview/jvm/gc/"))?.lead).toMatch(/GC dọn vùng nào\?.*miễn phí khi có tài khoản/);
    content.access = "pro";
    expect((await nextCopy("vi", "/interview/jvm/gc/"))?.lead).toContain("mở thử vài câu Pro mỗi ngày");
    content.max = true;
    expect((await nextCopy("vi", "/interview/jvm/gc/"))?.lead).toContain("chỉ mở với gói Pro Max");
  });

  it("Given a Pro-only post, Then the screen does not say an account opens it", async () => {
    content.access = "pro_only";
    expect((await nextCopy("en", "/en/posts/kafka-lag/"))?.lead).toContain("opens with Pro only");
  });

  it("Given a question, post or plan that does not exist, Then the general text stays", async () => {
    expect(await nextCopy("vi", "/interview/jvm/nope/")).toBeNull();
    expect(await nextCopy("vi", "/interview/nope/gc/")).toBeNull();
    expect(await nextCopy("vi", "/posts/nope/")).toBeNull();
    expect(await nextCopy("vi", "/me/pro/?plan=PRO_3M")).toBeNull();
  });
});

describe("checkoutCopy", () => {
  it("Given a running deal on the plan, Then the price to pay and its end are shown", () => {
    const copy = checkoutCopy("vi", pick("PRO_3M"), pricing, during);
    expect(copy?.title).toBe("Tạo tài khoản để mua Pro 3 tháng");
    expect(copy?.lead).toContain("69.000đ");
    expect(copy?.lead).toMatch(/27\/12/);
  });

  it("Given the deal has ended or is on another plan, Then the regular price is shown without an end", () => {
    expect(checkoutCopy("vi", pick("PRO_3M"), pricing, after)?.lead).toContain("109.000đ. ");
    expect(checkoutCopy("vi", pick("PRO_12M"), pricing, during)?.lead).toContain("199.000đ. ");
  });

  it("Given a voucher in the link, Then no price is claimed", () => {
    const copy = checkoutCopy("vi", pick("PRO_3M", true), pricing, during);
    expect(copy?.title).toContain("Pro 3 tháng");
    expect(copy?.lead).not.toMatch(/\d\.000đ/);
  });

  it("Given prices are unavailable or the plan is not sold, Then the general text stays", () => {
    expect(checkoutCopy("vi", pick("PRO_3M"), null, during)).toBeNull();
    expect(checkoutCopy("vi", pick("PRO_99M"), pricing, during)).toBeNull();
  });
});
