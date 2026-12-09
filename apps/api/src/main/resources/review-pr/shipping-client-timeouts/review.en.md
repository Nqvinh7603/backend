**Request changes.** The happy path works, but the failure paths are where a carrier integration lives: a stalled carrier can freeze the whole service, and the retry loop can book the same order several times.

**Blocking**
- `CarrierClient.java:22`: no connect or read timeout; one stalled carrier parks every Tomcat thread and takes down unrelated endpoints.
- `CarrierClient.java:30` and `:37`: a non-idempotent `POST /v2/shipments` is retried on any `RestClientException`, including lost responses and 4xx; duplicate pickups and charges, no idempotency key.

**Should fix**
- `CarrierClient.java:46`: returning `null` after the last attempt becomes an NPE at `FulfilmentService.java:36` and hides the carrier's error; throw a typed exception and map it to 503.

**What's good**
- `ship` deliberately runs without a transaction, so no DB connection is held during the HTTP call, and it checks `PACKED` before calling the carrier.
- The API key comes from an environment variable, not from the repo.

**Tests to add**
- `MockRestServiceServer` (or WireMock) answering 504 after the carrier "created" the shipment: assert exactly one create request without a key, or the same `Idempotency-Key` on every attempt.
- A WireMock stub with a 30 s delay: assert `ship` fails within the configured read timeout.
