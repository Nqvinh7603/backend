import { describe, expect, it } from "vitest";
import { canSave, EMPTY_OWNER, ownerRows, parseSiteOwner } from "./site-owner";

const owner = { name: "Nguyễn Văn Mẫu", address: "Cần Thơ", taxCode: "000000000000", phone: "" };

describe("site owner", () => {
  it("Given a missing tax code, Then nothing is shown", () => {
    expect(parseSiteOwner({ ...owner, taxCode: " " })).toBeNull();
    expect(parseSiteOwner(null)).toBeNull();
  });

  it("Given no phone, Then the phone row is left out", () => {
    expect(ownerRows(parseSiteOwner(owner)!, "vi").map((row) => row.label)).toEqual(["Chủ sở hữu website", "Địa chỉ", "Mã số thuế"]);
  });

  it("Given a half-filled form, Then it cannot be saved; complete or fully empty can", () => {
    expect(canSave({ ...owner, address: "" })).toBe(false);
    expect(canSave(owner)).toBe(true);
    expect(canSave(EMPTY_OWNER)).toBe(true);
  });
});
