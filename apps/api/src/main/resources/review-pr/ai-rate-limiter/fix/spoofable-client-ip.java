// application.yml already has server.forward-headers-strategy: native.
// Tomcat's RemoteIpValve walks X-Forwarded-For from the right, skips trusted proxies
// (server.tomcat.remoteip.internal-proxies) and sets remoteAddr to the real client.
private String clientIp(HttpServletRequest request) {
    return request.getRemoteAddr();
}
