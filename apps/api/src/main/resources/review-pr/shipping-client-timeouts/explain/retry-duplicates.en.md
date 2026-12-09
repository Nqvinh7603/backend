# Retrying a non-idempotent POST books duplicate shipments

`POST /v2/shipments` creates a new shipment on every call, and the loop retries on any `RestClientException`. That includes failures where the carrier already created the shipment but the answer was lost: a 502 or 504 from its gateway, a connection reset after the body was sent, or a read timeout once one is added. Each retry books another pickup: one order, three labels, three charges. The same catch also retries 4xx: a 400 for an invalid address or a 401 for a wrong API key fails three times and can never succeed.

Fix: send an idempotency key derived from the order (for example `Idempotency-Key: ORD-1042`) so the carrier returns the first shipment on a repeat; this also covers a double click on "Ship". Retry only 5xx, 429 and I/O errors, never other 4xx. Without carrier support, look the shipment up by reference before creating it again.
