import { describe, expect, it, vi } from "vitest";
import { DISCORD_INVITE_URL } from "@/lib/community";
import { communityStrings, trackCommunityClick } from "./community";

describe("trackCommunityClick", () => {
  it("given a signed-in member, when the Discord link is clicked, then reports community_clicked with the surface and keepalive", () => {
    const report = vi.fn();
    expect(trackCommunityClick("footer", true, report)).toBe(true);
    expect(report).toHaveBeenCalledWith("community_clicked", "footer", { keepalive: true });
  });

  it("given a guest, when the Discord link is clicked, then reports nothing (the API only counts members)", () => {
    const report = vi.fn();
    expect(trackCommunityClick("home", false, report)).toBe(false);
    expect(report).not.toHaveBeenCalled();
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
    for (const text of [vi_, en]) expect(text.proCells).toHaveLength(3);
  });
});
