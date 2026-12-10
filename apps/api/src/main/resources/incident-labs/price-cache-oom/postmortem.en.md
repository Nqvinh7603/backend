## Summary

On 03/12 at 05:12 UTC pricing-service v2.14.0 (PROMO-482, promo prices per customer segment) went live. The release added `customerId` to the key of the in-memory quote cache, a `ConcurrentHashMap` with no size limit whose expired entries were never removed. Each pod gained about 15 000 entries a minute, old gen grew 29 MB/min until the 1.5 GB heap was full, and after ~39 minutes of growing Full GCs the pods died of `OutOfMemoryError` (two were OOMKilled by the kernel first). They restarted and died again 40 minutes later. In each restart wave 4–7% of price requests failed; between waves p99 reached 2 s. A rollback to 2.13.4 at 06:41 ended it.

## Timeline (UTC)

| Time | Event |
| --- | --- |
| 02/12 16:20 | Platform lowers `MaxRAMPercentage` 80 → 75 for all JVM services (heap 1638 → 1536 MB); 2.13.4 runs 12 h with a flat 420 MB old gen |
| 05:12 | v2.14.0 deployed; quote cache hit rate falls from 94% to 22%, price-engine calls from 120/s to ~1 600/s |
| 05:15 | Old gen after GC starts climbing ~29 MB/min; price-engine p99 rises 40 → 95 ms (`Slow call` warnings) |
| 05:45 | Heap 85% full: G1 Full GCs of 1–3 s, GC time 10–30%, p99 above 1.5 s |
| 05:49–05:54 | First wave: 4 pods `OutOfMemoryError: Java heap space` (heap dump, exit 3), 2 pods OOMKilled (exit 137); 5xx up to 7% |
| 05:56 | Alert PricingPodsRestarting (SEV2) fires |
| 05:58 | On-call acknowledges INC-2457 |
| 06:02–06:07 | Ruled out: traffic +2% week over week; yesterday's JVM flag (2.13.4 was flat with it); price-engine p99 92 ms is within SLO |
| 06:09 | Heap dump of pod 2xkq (written 05:51) opened in Eclipse MAT |
| 06:24 | MAT: one `ConcurrentHashMap` in `PriceService.cache` retains 1.12 GB, 589 214 entries, 452 870 distinct `customerId` in the key, 63% expired |
| 06:29–06:34 | Second wave of restarts, as predicted from the growth rate |
| 06:38 | Rollback to 2.13.4 started (PROMO-482 prices off) |
| 06:41 | 6/6 pods on 2.13.4; hit rate back to 94% within 5 min, old gen flat |
| 06:52 | Alert resolves |
| +1 day | v2.14.1: key (sku, currency, segment) + LRU bound of 10 000 entries; PROMO-482 re-enabled |

## Root cause

A quote depends on `(sku, currency, segment)` only: that is the whole signature of `PriceEngineClient.quote()`. To make sure a GOLD promo price was never shown to another customer, PROMO-482 put `customerId` in `PriceKey` instead of the segment. The cache went from one entry per (SKU, currency), about 58 000 per pod, to one per (SKU, currency, customer): with 2.1 M customers the key space is effectively unbounded.

The cache had always been unbounded: `ConcurrentHashMap` with a TTL checked on read, never on write, so an expired entry stays until the same key is asked again. That was harmless while the catalog bounded the keys. With per-customer keys most entries are written once and never read again: hit rate 22%, about 250 new entries per second per pod, 1.9 KB each (quote with 8 breakdown lines, key, map node). 15 000 entries/min × 1.9 KB ≈ 29 MB/min; from a 330 MB baseline the 1536 MB heap is full in about 40 minutes, the exact restart period.

The red herrings each had a reason to look guilty: the JVM flag shrank the heap a day earlier (but only moves the OOM by ~4 minutes), price-engine was slower (because we called it 13 times more), and two pods were OOMKilled by the kernel rather than throwing (RSS crossed 2 GiB during back-to-back Full GCs).

## Fix

Key the cache by what the price depends on, and bound it:

```java
record PriceKey(String sku, String currency, Segment segment) { }

private final Map<PriceKey, CachedQuote> cache = new LinkedHashMap<>(1024, 0.75f, true) {
    @Override protected boolean removeEldestEntry(Map.Entry<PriceKey, CachedQuote> eldest) {
        return size() > MAX_ENTRIES;            // 10 000 ≈ 17 MB
    }
};
// get/put under synchronized (cache); the price-engine call stays outside the lock; TTL still checked on read
```

The segment key alone brings the hit rate back (4 segments instead of 2.1 M customers) but is still unbounded: 48 000 SKUs × 3 currencies × 4 segments × 1.9 KB ≈ 1.1 GB if the catalog is ever crawled. The bound alone stops the OOM but leaves a 3% hit rate and price-engine at 13× load. Both are needed. In production a library does this better (Caffeine: `maximumSize(10_000).expireAfterWrite(60s)`, W-TinyLFU, metrics).

## Prevention

- Rule: every in-process cache has a maximum size and an expiry, and exports size, hit rate and evictions; review checks that the key holds only what the value depends on.
- Alert on old gen after GC rising for 15 min and on cache hit rate dropping below 80%: both moved within 3 minutes of the deploy, 44 minutes before the first OOM.
- Canary releases watch heap after GC and hit rate, not only error rate: the canary looked healthy for its 10 minutes.
- Keep `HeapDumpOnOutOfMemoryError` and a writable `/dumps`: the dump settled the root cause in 15 minutes.

## Interview: "Tell me about an incident you handled"

**Situation**: after a promo release our pricing service started dying of OutOfMemoryError every 40 minutes, with price pages failing in each restart wave. **Task**: I was on call; stop the restarts and find what was filling the heap. **Action**: old gen after GC rose linearly from the deploy and never came back down, which pointed to live data, not GC tuning; the JVM flag changed the day before and the slower downstream were red herrings. I opened the heap dump written at the first OOM in MAT: one ConcurrentHashMap held 1.12 GB, keyed by customer id. We rolled back, then fixed the key to the customer's segment and bounded the cache with an LRU. **Result**: heap flat at about 430 MB, hit rate back to 94%, price-engine load down 13×; we added cache-size and hit-rate alerts and a rule that every cache has a bound and a TTL.

## What interviewers ask next

- *Why not just raise -Xmx?* Growth was linear at 29 MB/min; a 3 GB heap dies after 90 minutes instead of 40, with longer Full GC pauses on the way.
- *Why didn't the TTL protect you?* It was checked only on read; an entry nobody asks for again is never removed. Expiry needs eviction on write or a cleanup pass, which a real cache library does.
- *Why not WeakHashMap or SoftReference?* Weak keys vanish at every GC, so the hit rate collapses; soft references are cleared only under memory pressure, after long Full GCs, and their timing is not predictable. A size bound is explicit and testable.
- *How do you pick the size?* From the hot set and the memory budget: ~10 000 entries covers the popular SKUs per currency and segment (hit rate > 90%) for about 17 MB; measure entry size with a heap histogram, not a guess.
- *Why did two pods get exit 137 instead of OutOfMemoryError?* The container limit counts RSS (heap + metaspace + threads + GC structures); during back-to-back Full GCs RSS crossed 2 GiB before the JVM decided to throw.
