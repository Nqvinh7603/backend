# get, increment, put: concurrent requests lose their counts

`ConcurrentHashMap` makes each single call thread-safe, not the sequence `get`, `increment`, `put`. An attacker opens 50 connections and fires 50 login attempts at once: all 50 threads `get` a window with count 3, all compute 4, all `put` 4. The map ends at 4 instead of 53 and every attempt passes. Repeating such bursts gives hundreds of password or OTP guesses per minute while the limit says 10. The MockMvc test sends requests one by one, so it never sees this.

Fix: make the read-modify-write one atomic step per key with `compute`: `windows.compute(clientIp, (ip, w) -> w == null || w.id() != windowId ? new Window(windowId, 1) : w.increment())`, then check the returned window. Or use a library such as Bucket4j.
