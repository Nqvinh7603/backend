The product detail page accounts for 70% of DB reads (p95 180 ms). This PR adds a Redis cache-aside layer.

**Changes**
- `ProductQueryService.getProduct`: reads Redis first; on a miss it reads the DB and writes the JSON back to Redis.
- Missing products are cached as a marker value, so junk ids do not hit the DB directly.
- `ProductAdminService.updatePrice`: deletes the cache key on a price change so users see the new price.

**Testing**
- Local: first read 160 ms, later reads 3 ms. After a price change the next read shows the new price.
