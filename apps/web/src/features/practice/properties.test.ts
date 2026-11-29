import { describe, expect, it } from "vitest";
import { parseProperties } from "./properties";

describe("parseProperties", () => {
  it("Given a Java properties file, When parsed, Then keys, comments, escapes and continuations follow java.util.Properties", () => {
    const text = "# comment\n! also\ntitle.vi=Phân trang: trang cuối\nkey : value with = sign\n  spaced = a\\\n    b\nesc=a\\nb \\u0041\\\\\nempty=\n";
    expect(parseProperties(text)).toEqual({ "title.vi": "Phân trang: trang cuối", key: "value with = sign", spaced: "ab", esc: "a\nb A\\", empty: "" });
  });
});
