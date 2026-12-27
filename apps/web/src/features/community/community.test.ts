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

  it("speaks to learners, not only to people preparing for interviews, and promises no private Pro area (the server has none, 14/12)", () => {
    const vi_ = communityStrings("vi");
    const en = communityStrings("en");
    expect(vi_.title).toBe("Cộng đồng học Java backend");
    expect(vi_.body).toBe("Hỏi khi học bị kẹt, từ Java, SQL tới Spring và system design. Có cả kinh nghiệm đi phỏng vấn. Miễn phí.");
    expect(vi_.join).toBe("Vào Discord");
    expect(en.title).toBe("Java backend community");
    expect([vi_.cta, en.cta]).toEqual(["Cộng đồng Discord", "Discord community"]);
    for (const text of [vi_, en]) expect(Object.values(text).join(" ")).not.toMatch(/khu Pro|Pro area|riêng|private/i);
  });
});
