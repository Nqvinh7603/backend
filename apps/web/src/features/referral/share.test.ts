import { describe, expect, it } from "vitest";
import { facebookShareUrl, monthDaysAvailable, threadsShareUrl } from "./share";

const LINK = "https://steelreed.com/?ref=r-abcd2345";

describe("share links", () => {
  it("Given the invite link, Then Threads gets message + link as encoded text", () => {
    expect(threadsShareUrl(LINK, "Ôn phỏng vấn Java cùng mình")).toBe(
      `https://www.threads.net/intent/post?text=${encodeURIComponent(`Ôn phỏng vấn Java cùng mình ${LINK}`)}`,
    );
  });

  it("Given the invite link, Then Facebook gets it as the encoded u parameter", () => {
    expect(facebookShareUrl(LINK)).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fsteelreed.com%2F%3Fref%3Dr-abcd2345");
  });
});

describe("monthDaysAvailable", () => {
  it("Given days and rewards left, Then the days; Given no rewards left, Then 0", () => {
    expect(monthDaysAvailable({ monthDaysLeft: 23, monthRewardsLeft: 9 })).toBe(23);
    expect(monthDaysAvailable({ monthDaysLeft: 30, monthRewardsLeft: 0 })).toBe(0);
  });
});
