import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getStrings } from "@/lib/i18n";
import { keyOf, searchItems } from "../search-filter";
import { stripLocale } from "../strip-locale";
import { searchDestinations } from "./destinations";

const APP = path.join(__dirname, "../../../app/[lang]");

// Mọi mục từng nằm trên menu trước 22/12/2026.
const OLD_MENU = ["/roadmap/", "/roadmap/interview/", "/courses/", "/notebooks/", "/level-test/", "/architecture/", "/project/", "/resources/", "/vocab/", "/me/", "/me/plan/", "/me/saved/", "/me/boards/", "/me/projects/", "/me/invite/", "/me/contributions/", "/leaderboard/", "/book/"];

describe("search destinations", () => {
  it("Given an entry that left the menu, When searching, Then its page is still a result", () => {
    const hrefs = searchDestinations("vi").map((item) => item.href);
    expect(hrefs).toEqual(expect.arrayContaining(OLD_MENU));
  });

  it("Given every destination, Then its route exists in both languages", () => {
    for (const locale of ["vi", "en"] as const) {
      for (const item of searchDestinations(locale)) {
        const route = stripLocale(item.href).replace(/[?#].*$/, "");
        expect(fs.existsSync(path.join(APP, route, "page.tsx")), route).toBe(true);
      }
    }
  });

  it("Given a member typing without accents, Then hidden pages are found by name", () => {
    const all = searchDestinations("vi").map((item) => ({ ...item, key: keyOf(item) }));
    expect(searchItems(all, "so tay")[0].href).toBe("/notebooks/");
    expect(searchItems(all, "phong van thu")[0].href).toBe("/interview/mock/");
    expect(searchItems(all, getStrings("vi").web.menu.leaderboard)[0].href).toBe("/leaderboard/");
  });
});
