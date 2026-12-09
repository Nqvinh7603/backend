# The carrier call has no connect or read timeout

The builder sets a base URL and an API key, but neither the code nor `application.yml` sets a timeout. With the default request factory (JDK `HttpClient` or `HttpURLConnection`) there is no read timeout at all: if the carrier accepts the connection and never answers, the call waits forever. At the 18:00 peak the carrier stalls; every "Ship" click parks a Tomcat thread, and after 200 clicks the whole fulfilment service stops answering, including endpoints that never touch the carrier. The retry loop never runs, because no exception is ever thrown.

Fix: give the client a request factory with explicit limits, for example `JdkClientHttpRequestFactory` over an `HttpClient` with a 2 s connect timeout and `setReadTimeout(Duration.ofSeconds(10))`. Size the read timeout from the carrier's p99, and add a circuit breaker so a dead carrier fails fast.
