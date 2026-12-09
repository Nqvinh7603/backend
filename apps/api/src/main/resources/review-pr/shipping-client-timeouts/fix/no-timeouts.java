public CarrierClient(RestClient.Builder builder,
                     @Value("${carrier.base-url}") String baseUrl,
                     @Value("${carrier.api-key}") String apiKey) {
    HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))   // carrier unreachable: fail in 2 s
            .build();
    JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
    requestFactory.setReadTimeout(Duration.ofSeconds(10)); // above the carrier's p99, below our own SLA

    this.restClient = builder
            .requestFactory(requestFactory)
            .baseUrl(baseUrl)
            .defaultHeader("X-Api-Key", apiKey)
            .build();
}
// Plus a circuit breaker around createShipment so a dead carrier fails fast instead of every call waiting 10 s.
