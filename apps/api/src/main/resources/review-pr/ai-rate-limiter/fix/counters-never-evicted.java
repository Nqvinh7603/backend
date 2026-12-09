// Single JVM: entries expire with their window and the map has a hard size cap.
private final Cache<String, Window> windows = Caffeine.newBuilder()
        .expireAfterWrite(properties.window())
        .maximumSize(500_000)
        .build();

Window window = windows.asMap().compute(clientIp, (ip, current) ->
        current == null || current.id() != windowId ? new Window(windowId, 1) : current.increment());

// Several replicas: one shared counter per IP and window in Redis (Lua, atomic):
//   local n = redis.call('INCR', KEYS[1])
//   if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
//   return n
