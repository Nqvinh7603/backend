import { describe, expect, it } from "vitest";
import { communityHref, DISCORD_INVITE_URL, type CommunitySurface } from "@/lib/community";
import { communityStrings } from "./community";

describe("communityHref", () => {
  it("given each placement, when the Discord link is rendered, then it points at the counted API redirect with that placement", () => {
    const surfaces: CommunitySurface[] = ["footer", "home", "pro", "fab", "sidebar"];
    expect(surfaces.map(communityHref)).toEqual(["/api/go/discord?from=footer", "/api/go/discord?from=home", "/api/go/discord?from=pro", "/api/go/discord?from=fab", "/api/go/discord?from=sidebar"]);
  });

  it("never links straight to Discord (the click would not be counted)", () => {
    expect(communityHref("footer")).not.toContain("discord.gg");
  });
});

describe("community config and strings", () => {
  it("keeps the one public invite URL", () => {
    expect(DISCORD_INVITE_URL).toBe("https://discord.gg/SxdnzMqgVD");
  });

  it("has the owner-approved copy in both languages, with three comparison cells", () => {
    const vi_ = communityStrings("vi");
    const en = communityStrings("en");
    expect(vi_.title).toBe("Cộng đồng ôn phỏng vấn Java");
    expect(vi_.body).toBe("Hỏi đáp Java/Spring, SQL, system design, chia sẻ kinh nghiệm đi phỏng vấn — miễn phí.");
    expect(vi_.join).toBe("Vào Discord");
    expect(vi_.proPerk).toBe("Khu riêng trên Discord: hỏi đáp ưu tiên, nhờ review code");
    expect(en.title).toBe("Java interview community");
    expect(en.proPerk).toBe("Private Discord area: priority Q&A, code reviews");
    expect([vi_.cta, en.cta]).toEqual(["Cộng đồng Discord", "Discord community"]);
    for (const text of [vi_, en]) expect(text.proCells).toHaveLength(3);
  });
});
