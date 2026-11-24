import { describe, expect, it } from "vitest";
import { shareTargets } from "./share-links";

describe("shareTargets", () => {
  it("encodes the URL and title for every network", () => {
    const targets = Object.fromEntries(shareTargets("https://backend.vinhnq.com/posts/a b/", "Câu hỏi & đáp", "Mô tả").map((target) => [target.key, target.href]));
    expect(targets.facebook).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fbackend.vinhnq.com%2Fposts%2Fa%20b%2F");
    expect(targets.linkedin).toContain("share-offsite/?url=https%3A%2F%2F");
    expect(targets.x).toContain("&text=C%C3%A2u%20h%E1%BB%8Fi%20%26%20%C4%91%C3%A1p");
    expect(targets.email).toBe("mailto:?subject=C%C3%A2u%20h%E1%BB%8Fi%20%26%20%C4%91%C3%A1p&body=M%C3%B4%20t%E1%BA%A3%0A%0Ahttps%3A%2F%2Fbackend.vinhnq.com%2Fposts%2Fa%20b%2F");
  });
});
