import { describe, expect, it, vi } from "vitest";
import type { OverrideRow } from "../status";
import type { SnapshotResult } from "./api";
import { contentTarget } from "./preview-access";
import type { SourceItem } from "./source";
import { createContentWatcher, markStatusMapDegraded } from "./watch";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const source = async (): Promise<SourceItem[]> => [{ type: "post", slug: "draft", lang: "vi", title: "Draft", group: "x", groupLabel: "X", frontmatter: { status: "hidden" } }];

function setup(results: SnapshotResult[]) {
  let time = 1_000;
  const fetchSnapshot = vi.fn(async () => results.shift() ?? { kind: "unchanged" as const });
  const revalidate = vi.fn(async () => ({ catalogHash: "local" }));
  const watcher = createContentWatcher({ fetchSnapshot, source, revalidate, now: () => time, ttlMs: 3_000 });
  return { watcher, fetchSnapshot, revalidate, advance: (ms: number) => (time += ms) };
}

const fresh = (version: string, items: OverrideRow[] = [], catalogHash = "local"): SnapshotResult => ({ kind: "fresh", snapshot: { version, catalogHash, items }, etag: `"${version}"` });

describe("content watcher", () => {
  it("given the API is down from the start, when resolving, then the Markdown frontmatter decides (fail safe)", async () => {
    const { watcher, revalidate } = setup([{ kind: "failed" }]);
    expect((await watcher.resolve("post", "draft", "vi")).status).toBe("hidden");
    expect((await watcher.resolve("post", "other", "vi")).status).toBe("published");
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("given a first snapshot, when seen, then revalidates once; an unchanged version within the TTL is not refetched", async () => {
    const { watcher, fetchSnapshot, revalidate, advance } = setup([fresh("1.0", [{ type: "post", slug: "a", lang: "*", status: "hidden" }])]);
    expect((await watcher.resolve("post", "a", "vi")).status).toBe("hidden");
    await flush();
    expect(revalidate).toHaveBeenCalledTimes(1);
    await watcher.resolve("post", "a", "vi");
    expect(fetchSnapshot).toHaveBeenCalledTimes(1);
    advance(3_000);
    await watcher.touch();
    await flush();
    expect(fetchSnapshot).toHaveBeenCalledTimes(2);
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("given a new version from the admin, when the TTL passes, then the change applies and the cache is revalidated again", async () => {
    const { watcher, revalidate, advance } = setup([fresh("1.0"), fresh("2.0", [{ type: "post", slug: "a", lang: "*", status: "members" }])]);
    await watcher.touch();
    await flush();
    advance(3_000);
    await watcher.touch();
    await flush();
    expect((await watcher.resolve("post", "a", "en")).status).toBe("members");
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  it("given the API fails after a snapshot, when resolving, then the last snapshot is kept", async () => {
    const { watcher, advance } = setup([fresh("1.0", [{ type: "post", slug: "a", lang: "*", status: "hidden" }]), { kind: "failed" }]);
    await watcher.touch();
    advance(3_000);
    await watcher.touch();
    await flush();
    expect((await watcher.resolve("post", "a", "vi")).status).toBe("hidden");
  });

  it("given a render could not read the map, when the API answers again, then revalidates even with the same version", async () => {
    const { watcher, revalidate, advance } = setup([fresh("1.0"), { kind: "unchanged" }]);
    await watcher.touch();
    await flush();
    markStatusMapDegraded();
    advance(3_000);
    await watcher.touch();
    await flush();
    expect(revalidate).toHaveBeenCalledTimes(2);
  });
});

describe("contentTarget", () => {
  it("maps normalized paths to the item they show", () => {
    expect(contentTarget("/posts/abc")).toEqual({ type: "post", slug: "abc" });
    expect(contentTarget("/interview/jvm/gc-roots")).toEqual({ type: "question", slug: "gc-roots" });
    expect(contentTarget("/interview/answers/jvm")).toBeNull();
    expect(contentTarget("/posts")).toBeNull();
    expect(contentTarget("/interview/jvm")).toBeNull();
  });
});
