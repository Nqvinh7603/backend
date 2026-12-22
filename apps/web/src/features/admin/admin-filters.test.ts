import { describe, expect, it } from "vitest";
import { currentPeopleSort, inboxPath, nextPeopleSort, mergePinned, moderationSources, peopleRequest, readModerationView, readOrdersView, readPeopleView, statusesFor } from "./admin-filters";

const params = (query: string) => new URLSearchParams(query);

describe("People table URL state", () => {
  it("Given no query, Then All everywhere, page 1 of 50, newest first", () => {
    const view = readPeopleView(params(""));
    expect(view).toEqual({ query: "", plan: "all", source: "all", consent: "all", role: "all", activity: "all", sort: null, size: 50, page: 1 });
    expect(peopleRequest(view).toString()).toBe("size=50&offset=0");
  });

  it("Given plan, consent, role, search and page 3, Then every API parameter with the page offset", () => {
    const view = readPeopleView(params("q=%20an%20&plan=lifetime&consent=no&role=ADMIN&page=3"));
    expect(view).toMatchObject({ query: " an ", plan: "lifetime", consent: "no", role: "ADMIN", page: 3 });
    expect(Object.fromEntries(peopleRequest(view))).toEqual({ query: "an", plan: "LIFETIME", consent: "no", role: "ADMIN", size: "50", offset: "100" });
  });

  it("Given role=staff (old Staff tab), Then the admins filter instead of a role key", () => {
    expect(Object.fromEntries(peopleRequest(readPeopleView(params("role=staff"))))).toMatchObject({ filter: "admins" });
    expect(peopleRequest(readPeopleView(params("role=staff"))).has("role")).toBe(false);
  });

  it("Given each plan, Then the API gets its own value (active = any plan, pro = Pro running today)", () => {
    const sent = (plan: string) => peopleRequest(readPeopleView(params(`plan=${plan}`))).get("plan");
    expect(["active", "max", "pro", "lifetime", "notebook", "free"].map(sent)).toEqual(["PRO", "MAX", "PRO_TIER", "LIFETIME", "NOTEBOOK", "FREE"]);
    expect(peopleRequest(readPeopleView(params("plan=all"))).has("plan")).toBe(false);
  });

  it("Given a source, alone or with a plan, Then source is sent upper-case next to the plan", () => {
    expect(Object.fromEntries(peopleRequest(readPeopleView(params("plan=max&source=paid&page=2"))))).toEqual({ plan: "MAX", source: "PAID", size: "50", offset: "50" });
    expect(peopleRequest(readPeopleView(params("source=earned"))).get("source")).toBe("EARNED");
    expect(readPeopleView(params("source=vip")).source).toBe("all");
  });

  it("Given an old link ?plan=paid or ?plan=gifted, Then it becomes the source filter with any plan", () => {
    expect(readPeopleView(params("plan=paid"))).toMatchObject({ plan: "all", source: "paid" });
    const gifted = peopleRequest(readPeopleView(params("plan=gifted&page=2")));
    expect(Object.fromEntries(gifted)).toEqual({ source: "GIFTED", size: "50", offset: "50" });
    expect(readPeopleView(params("plan=paid&source=earned")).source).toBe("earned");
  });

  it("Given a column header is clicked, Then it sorts descending first, flips on the next click and reaches the API", () => {
    const view = readPeopleView(params("sort=active_desc&page=2"));
    expect(Object.fromEntries(peopleRequest(view))).toEqual({ sort: "active_desc", size: "50", offset: "50" });
    expect(nextPeopleSort(currentPeopleSort(view), "active")).toBe("active_asc");
    expect(nextPeopleSort("active_asc", "active")).toBe("active_desc");
    expect(nextPeopleSort("active_asc", "learned")).toBe("learned_desc");
  });

  it("Given no sort or an unknown one, Then the API default applies and the arrow still names it", () => {
    const unknown = readPeopleView(params("sort=email_desc"));
    expect(peopleRequest(unknown).has("sort")).toBe(false);
    expect(currentPeopleSort(unknown)).toBe("joined_desc");
    expect(currentPeopleSort(readPeopleView(params("activity=online")))).toBe("active_desc");
  });

  it("Given activity=online, Then only people online now are asked for (API sorts most recent first)", () => {
    const view = readPeopleView(params("activity=online&page=2"));
    expect(view.activity).toBe("online");
    expect(Object.fromEntries(peopleRequest(view))).toEqual({ online: "true", size: "50", offset: "50" });
    expect(peopleRequest(readPeopleView(params(""))).has("online")).toBe(false);
  });

  it("Given unknown values from a hand-typed link, Then they fall back to All", () => {
    expect(readPeopleView(params("plan=gold&consent=maybe&activity=away&page=-2&size=7"))).toMatchObject({ plan: "all", source: "all", consent: "all", activity: "all", page: 1, size: 50 });
  });
});

describe("Orders table URL state", () => {
  it("Given no query, Then All kinds and statuses", () => {
    const view = readOrdersView(params(""));
    expect(view).toEqual({ kind: "all", status: "all", query: "", noise: false, from: "", to: "", paging: { size: 50, page: 1 } });
    expect(inboxPath(view)).toBe("/admin/pro/inbox?kind=ALL&status=ALL&page=0&size=50");
  });

  it("Given the default view, Then replaced / expired orders are not asked for; When the toggle is on, Then they are", () => {
    expect(inboxPath(readOrdersView(params("")))).not.toContain("noise");
    const shown = readOrdersView(params("noise=1"));
    expect(shown.noise).toBe(true);
    expect(inboxPath(shown)).toBe("/admin/pro/inbox?kind=ALL&status=ALL&page=0&size=50&noise=true");
    expect(readOrdersView(params("noise=yes")).noise).toBe(false);
  });

  it("Given a date range, Then the inbox API gets it; malformed days are dropped", () => {
    const view = readOrdersView(params("from=2026-12-01&to=2026-12-08&status=CONFIRMED"));
    expect(inboxPath(view)).toBe("/admin/pro/inbox?kind=ALL&status=CONFIRMED&page=0&size=50&from=2026-12-01&to=2026-12-08");
    expect(readOrdersView(params("from=01/12/2026&to=2026-13-45"))).toMatchObject({ from: "", to: "" });
  });

  it("Given needs-action requests, a search and page 3 of 25, Then the inbox API query (page 0-based)", () => {
    const view = readOrdersView(params("kind=request&status=action&q=SRAB25Z&page=3&size=25"));
    expect(inboxPath(view)).toBe("/admin/pro/inbox?kind=REQUEST&status=ACTION&page=2&size=25&q=SRAB25Z");
  });

  it("Given an order status from an old link, Then it is kept", () => {
    expect(readOrdersView(params("status=PAID_CLAIMED")).status).toBe("PAID_CLAIMED");
    expect(readOrdersView(params("status=nope&kind=x"))).toMatchObject({ status: "all", kind: "all" });
  });

  it("Status choices follow the type: no Approved for orders, no Confirmed for requests", () => {
    expect(statusesFor("order")).not.toContain("APPROVED");
    expect(statusesFor("order")).toContain("PAID_CLAIMED");
    expect(statusesFor("request")).not.toContain("CONFIRMED");
    expect(statusesFor("request")).toContain("APPROVED");
    expect(statusesFor("all")).toEqual(expect.arrayContaining(["all", "action", "PENDING", "CONFIRMED", "APPROVED"]));
  });
});

describe("Content table", () => {
  it("Given no query, Then All types and statuses", () => {
    expect(readModerationView(params(""))).toEqual({ type: "all", status: "all" });
    expect(readModerationView(params("type=comment&status=action"))).toEqual({ type: "comment", status: "action" });
  });

  it("Only loads the kinds the viewer may moderate and the filter keeps", () => {
    const both = { comments: true, contributions: true };
    expect(moderationSources({ type: "all", status: "all" }, both)).toEqual({ comments: true, contributions: true });
    expect(moderationSources({ type: "comment", status: "all" }, both)).toEqual({ comments: true, contributions: false });
    expect(moderationSources({ type: "all", status: "all" }, { comments: true, contributions: false })).toEqual({ comments: true, contributions: false });
  });

  it("Given two lists, Then pinned rows first, then newest first, ties keep input order", () => {
    const rows = mergePinned(
      [
        { id: "c-reported-old", pinned: true, createdAt: "2026-12-01T00:00:00Z" },
        { id: "c-new", pinned: false, createdAt: "2026-12-06T00:00:00Z" },
      ],
      [
        { id: "k-pending", pinned: true, createdAt: "2026-12-03T00:00:00Z" },
        { id: "k-done", pinned: false, createdAt: "2026-12-05T00:00:00Z" },
        { id: "k-tie", pinned: false, createdAt: "2026-12-06T00:00:00Z" },
      ],
    );
    expect(rows.map((row) => row.id)).toEqual(["k-pending", "c-reported-old", "c-new", "k-tie", "k-done"]);
  });
});
