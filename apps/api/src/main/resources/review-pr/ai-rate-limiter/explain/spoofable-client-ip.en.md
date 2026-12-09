# The first X-Forwarded-For entry is whatever the client wrote

A load balancer appends the address it saw to `X-Forwarded-For`; it does not remove what the client already sent. A request with `X-Forwarded-For: 1.2.3.4` arrives as `1.2.3.4, <real ip>`, and this code takes `1.2.3.4`. An attacker sends a random value on every request, gets a fresh counter each time and is never limited. The same trick lets them lock out a victim by sending the victim's IP.

Fix: drop the manual parsing and use `request.getRemoteAddr()`. The service already has `server.forward-headers-strategy: native`, so Tomcat's `RemoteIpValve` reads the header from the right, skips trusted proxies and puts the real client address there. If the load balancer is not in the default internal-proxies range, configure it explicitly.
