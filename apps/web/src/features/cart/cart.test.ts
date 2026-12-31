import { legalDoc } from "@/features/legal/content";
import { orderRows } from "@/features/pro/order-history";
import type { ProOrder } from "@/features/pro/types";
import { orderPolicies } from "./policies";
import { describe, expect, it } from "vitest";
import type { VoucherQuote } from "@/features/pro/voucher";
import { cartHref, isCartEntry, notebookCartHref, paymentHref } from "./href";
import { compareFor, nearest, priceGap } from "./compare";
import { buildProducts, entryOf, findProduct, type CartCatalog } from "./products";
import { cartFromQuery, parseCart } from "./store";

const catalog: CartCatalog = {
  plans: [
    { code: "MAX_3M", name: "Max 3 tháng", priceVnd: 349_000, months: 3, tier: "MAX" },
    { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 149_000, months: 3, tier: "PRO" },
    { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7, tier: "PRO" },
  ],
  deals: [{ planCode: "PRO_3M", priceVnd: 119_000, endsAt: null }],
  combo: { code: "COMBO", name: "Combo", priceVnd: 179_000, months: 3, savingVnd: 0 },
  courses: [{ slug: "ewallet", plan: "COURSE_EWALLET", name: "Ví điện tử", priceVnd: 99_000, listPriceVnd: 149_000 }],
  notebooks: [{ id: "all", plan: "NB_ALL", name: "Trọn bộ", priceVnd: 99_000 }, { id: "spring", plan: "NB_SPRING", name: "Spring", priceVnd: 29_000 }],
};
const quote: VoucherQuote = {
  code: "TET20",
  plans: [
    { plan: "PRO_3M", regularVnd: 149_000, promoVnd: null, voucherVnd: 99_000, finalVnd: 99_000, applied: "voucher", error: null },
    { plan: "MAX_3M", regularVnd: 349_000, promoVnd: null, voucherVnd: null, finalVnd: 349_000, applied: "none", error: "voucher_plan" },
  ],
};

describe("cart links", () => {
  it("Given an old buy link, Then it goes through the cart; gift links and placed orders do not", () => {
    const entry = (path: string, query: string) => isCartEntry(path, new URLSearchParams(query));
    expect(entry("/me/pro/", "plan=PRO_3M&voucher=TET20")).toBe(true);
    expect(entry("/me/pro", "plan=PRO_3M")).toBe(true);
    expect(entry("/me/pro/", "voucher=TET20")).toBe(false);
    expect(entry("/me/pro/", "gift=THREADS20&plan=PRO_3M")).toBe(false);
    expect(entry("/me/orders/", "plan=PRO_3M")).toBe(false);
    const placed = new URL(paymentHref("vi", "PRO_3M"), "https://steelreed.com");
    expect(isCartEntry(placed.pathname, placed.searchParams)).toBe(false);
  });
  it("Given each language, Then the link stays in it", () => {
    expect(cartHref("vi", "PRO_3M", "TET20")).toBe("/cart/?plan=PRO_3M&voucher=TET20");
    expect(notebookCartHref("en", "spring")).toBe("/en/cart/?notebook=spring");
  });
});

describe("cart storage", () => {
  it("Given a link, Then only well-formed values are kept", () => {
    expect(cartFromQuery(new URLSearchParams("plan=PRO_3M&voucher=tet20"))).toEqual({ plan: "PRO_3M", voucher: "TET20" });
    expect(cartFromQuery(new URLSearchParams("notebook=java-core"))).toEqual({ notebook: "java-core" });
    expect(cartFromQuery(new URLSearchParams("plan=<script>"))).toBeNull();
    expect(cartFromQuery(new URLSearchParams("voucher=TET20"))).toBeNull();
  });
  it("Given broken storage, Then the cart is empty", () => {
    for (const raw of [null, "", "{", "null", "[]", '{"plan":1}']) expect(parseCart(raw)).toBeNull();
  });
});

describe("cart products", () => {
  it("Given a guest, Then every kind is there, short plans first, with the public deal already taken off", () => {
    const products = buildProducts("vi", catalog);
    expect(products.map((item) => item.key)).toEqual(["PRO_7D", "PRO_3M", "MAX_3M", "COMBO", "COURSE_EWALLET", "notebook:all", "notebook:spring"]);
    expect(findProduct(products, { plan: "PRO_3M" })).toMatchObject({ price: 119_000, regular: 149_000, voucher: undefined });
    expect(findProduct(products, { plan: "COURSE_EWALLET" })).toMatchObject({ price: 99_000, regular: 149_000, isForever: true, takesVoucher: false });
  });
  it("Given a member's code, Then only the plans it covers get cheaper", () => {
    const products = buildProducts("vi", { ...catalog, deals: [] }, quote);
    expect(findProduct(products, { plan: "PRO_3M" })).toMatchObject({ price: 99_000, voucher: "TET20" });
    expect(findProduct(products, { plan: "MAX_3M" })).toMatchObject({ price: 349_000, voucher: undefined });
    expect(findProduct(products, { plan: "COMBO" })).toMatchObject({ price: 179_000 });
  });
  it("Given an item that is not sold, Then nothing is found", () => {
    expect(findProduct(buildProducts("en", catalog), { plan: "PRO_LIFE" })).toBeNull();
    expect(findProduct(buildProducts("en", catalog), null)).toBeNull();
  });
  it("Given a product, Then its entry finds it again", () => {
    const products = buildProducts("en", catalog);
    for (const product of products) expect(findProduct(products, entryOf(product))).toBe(product);
  });
});

describe("order terms", () => {
  it("Given the terms of sale linked in the cart, Then each one is a real section of the purchase policy", () => {
    for (const locale of ["vi", "en"] as const) for (const { heading } of orderPolicies(locale)) expect(legalDoc(locale, "purchase").body).toContain(`\n## ${heading}\n`);
  });

  it("Given a placed order, Then its detail repeats everything agreed in the cart (Law on E-commerce 2025, art. 12.3)", () => {
    const order = { code: "SR1", plan: "PRO_3M", planName: "Pro 3 tháng", amountVnd: 119_000, regularPriceVnd: 149_000, months: 3, status: "PENDING", createdAt: "2026-12-31T05:00:00Z", voucherCode: "TET20" } as ProOrder;
    const rows = Object.fromEntries(orderRows("vi", order));
    expect(rows).toMatchObject({ "Hàng hoá, dịch vụ": "Pro 3 tháng", "Số lượng": "1", "Thời hạn sử dụng": "3 tháng", "Khuyến mãi": "Mã TET20", "Đơn giá": "149.000đ", "Giảm giá": "-30.000đ", "Thuế": "Đã gồm trong giá", "Phí giao hàng": "0đ", "Tổng cộng": "119.000đ" });
    for (const label of ["Cách giao hàng", "Thời gian giao hàng", "Cách thanh toán"]) expect(rows[label]).toBeTruthy();
  });
});

describe("comparison in the cart", () => {
  const products = buildProducts("vi", catalog);
  const item = (plan: string) => findProduct(products, { plan })!;
  const columns = (plan: string | null) => compareFor("vi", products, plan ? item(plan) : null)?.columns.map((column) => column.key);

  it("Given a plan, Then the other tier with the closest length stands next to it", () => {
    expect(columns("PRO_3M")).toEqual(["PRO_3M", "MAX_3M"]);
    expect(columns("PRO_7D")).toEqual(["PRO_7D", "MAX_3M"]);
    expect(columns("MAX_3M")).toEqual(["PRO_3M", "MAX_3M"]);
    expect(columns(null)).toEqual(["PRO_3M", "MAX_3M"]);
    expect(nearest(products, "pro", 12)?.key).toBe("PRO_3M");
  });
  it("Given a course, a notebook or the combo, Then the items people hesitate between are shown", () => {
    expect(columns("COURSE_EWALLET")).toEqual(["COURSE_EWALLET", "MAX_3M"]);
    expect(columns("NB_SPRING")).toEqual(["notebook:spring", "notebook:all", "COMBO"]);
    expect(columns("NB_ALL")).toEqual(["notebook:all", "COMBO"]);
    expect(columns("COMBO")).toEqual(["COMBO", "PRO_3M", "notebook:all"]);
  });
  it("Given the combo, Then its saving is the real sum of the two prices on sale", () => {
    expect(compareFor("vi", products, item("COMBO"))?.lead).toContain("218.000đ");
    expect(compareFor("vi", products, item("COMBO"))?.lead).toContain("39.000đ");
  });
  it("Given a member who owns some notebooks, Then no price per notebook is shown", () => {
    const labels = (isFullSet: boolean) => compareFor("vi", products, item("NB_SPRING"), isFullSet)!.rows.map((row) => row.label);
    expect(labels(true)).toContain("Tính ra mỗi cuốn");
    expect(labels(false)).not.toContain("Tính ra mỗi cuốn");
  });
  it("Given only one item to show, Then there is no table", () => {
    const onlyPro = buildProducts("en", { ...catalog, plans: catalog.plans.filter((plan) => plan.tier === "PRO"), combo: null, notebooks: [] });
    expect(compareFor("en", onlyPro, onlyPro[0])).toBeNull();
  });
  it("Given two prices, Then the gap says more or less; every row has a cell per column", () => {
    expect(priceGap("vi", item("MAX_3M"), item("PRO_3M"))).toBe("Thêm 230.000đ");
    expect(priceGap("vi", item("PRO_7D"), item("PRO_3M"))).toBe("Bớt 100.000đ");
    expect(priceGap("vi", item("PRO_3M"), item("PRO_3M"))).toBeNull();
    for (const product of products) {
      const table = compareFor("en", buildProducts("en", catalog), product)!;
      for (const row of table.rows) expect(row.cells).toHaveLength(table.columns.length);
    }
  });
});
