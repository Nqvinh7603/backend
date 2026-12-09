# `size` has no upper bound

`size` comes straight from the query string into `PageRequest.of`. `size=1000000` runs one query that returns 400,000 `OrderSummary` rows, keeps them all on the heap and serializes hundreds of MB of JSON: a few such requests (a frontend bug, a merchant's export script, or on purpose) push the JVM into constant GC or `OutOfMemoryError`. `size=0` makes `PageRequest.of` throw `IllegalArgumentException`, which becomes a 500. `page` has `@Min(0)`, but `size` has nothing.

Fix: `@Min(1) @Max(100) int size`, or clamp with `Math.min(size, 100)`. With a Spring MVC-resolved `Pageable`, set `spring.data.web.pageable.max-page-size=100`. Merchants who need every order get a separate background export that streams to a file.
