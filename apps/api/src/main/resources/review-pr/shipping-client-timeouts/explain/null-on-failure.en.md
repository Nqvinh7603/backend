# Returning null on failure turns a carrier outage into an NPE

After the last attempt `createShipment` logs and returns `null`. `ship` then calls `shipment.trackingNumber()` and throws a `NullPointerException`: staff see a generic 500, the alert says "NPE in FulfilmentService", and the real cause (carrier 503, bad API key) survives only as a WARN line with the message, no stack trace. The signature does not say null is possible, so every future caller has the same trap.

Fix: throw a dedicated exception, for example `CarrierUnavailableException` with the last error as its cause, and map it in `@RestControllerAdvice` to a 503 with a "try again" message. The order stays `PACKED`, so it can be shipped once the carrier is back. Distinguish permanent errors (4xx: bad address) from temporary ones so the UI can tell staff which to fix.
