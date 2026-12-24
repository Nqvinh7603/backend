package com.example.fulfilment;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class CarrierClient {

    private static final Logger log = LoggerFactory.getLogger(CarrierClient.class);
    private static final int MAX_ATTEMPTS = 3;
    private static final long BACKOFF_MS = 500;

    private final RestClient restClient;

    public CarrierClient(RestClient.Builder builder, //#ok-1
                         @Value("${carrier.base-url}") String baseUrl,
                         @Value("${carrier.api-key}") String apiKey) {
        this.restClient = builder //#no-timeouts
                .baseUrl(baseUrl) //#no-timeouts
                .defaultHeader("X-Api-Key", apiKey) //#no-timeouts
                .build(); //#no-timeouts
    }

    /** Books a pickup with the carrier and returns its tracking number. */
    public ShipmentResponse createShipment(ShipmentRequest request) {
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) { //#retry-duplicates
            try {
                return restClient.post()
                        .uri("/v2/shipments")
                        .body(request)
                        .retrieve()
                        .body(ShipmentResponse.class);
            } catch (RestClientException e) { //#retry-duplicates
                log.warn("Carrier call failed for order {} (attempt {}/{}): {}",
                        request.orderReference(), attempt, MAX_ATTEMPTS, e.getMessage());
                if (attempt < MAX_ATTEMPTS) {
                    pause(attempt * BACKOFF_MS);
                }
            }
        }
        log.error("Carrier unavailable for order {} after {} attempts", request.orderReference(), MAX_ATTEMPTS);
        return null; //#null-on-failure
    }

    private static void pause(long millis) {
        try {
            Thread.sleep(millis); //#ok-2
        } catch (InterruptedException e) { //#ok-3
            Thread.currentThread().interrupt(); //#ok-3
            throw new IllegalStateException("Interrupted while waiting to retry", e); //#ok-3
        }
    }
}
