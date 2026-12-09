@Override
protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
    String clientIp = request.getRemoteAddr();
    long windowId = System.currentTimeMillis() / properties.window().toMillis();

    // compute() runs the read-modify-write atomically for this key:
    // 50 concurrent requests from one IP produce counts 1..50, none is lost.
    Window window = windows.compute(clientIp, (ip, current) ->
            current == null || current.id() != windowId ? new Window(windowId, 1) : current.increment());

    if (window.count() > properties.maxRequests()) {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader("Retry-After", String.valueOf(properties.window().toSeconds()));
        return;
    }
    chain.doFilter(request, response);
}
