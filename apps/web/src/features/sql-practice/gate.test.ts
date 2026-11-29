import { describe, expect, it } from "vitest";
import { normalizeGatePath } from "@/features/access/gate";
import { classifySqlDataRoute } from "./gate";

describe("classifySqlDataRoute", () => {
  it("finds the data and solution JSON of an exercise under any URL variant", () => {
    expect(classifySqlDataRoute(normalizeGatePath("/practice/sql/data/order-id-gaps/"))).toEqual({ kind: "data", slug: "order-id-gaps" });
    expect(classifySqlDataRoute(normalizeGatePath("/en/practice/sql/solution/order-id-gaps/"))).toEqual({ kind: "solution", slug: "order-id-gaps" });
    expect(classifySqlDataRoute(normalizeGatePath("/vi/PRACTICE/sql/%64ata/order-id-gaps.rsc"))).toEqual({ kind: "data", slug: "order-id-gaps" });
  });

  it("leaves the exercise pages and the list alone", () => {
    expect(classifySqlDataRoute("/practice/sql/order-id-gaps")).toBeNull();
    expect(classifySqlDataRoute("/practice/sql")).toBeNull();
    expect(classifySqlDataRoute("/practice/sql/data")).toBeNull();
    expect(classifySqlDataRoute("/practice/java/data/x")).toBeNull();
  });
});
