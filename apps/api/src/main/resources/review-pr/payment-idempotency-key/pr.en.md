Adds idempotency to `POST /api/payments`: the mobile client retries on flaky networks, and some customers have already been charged twice. Clients now send an `Idempotency-Key` header; a repeated request with the same key gets the original response back and is not charged again.

**Changes**
- `PaymentController` (merged in #351) reads the required `Idempotency-Key` header, 1–64 characters, and passes it to `pay`.
- `idempotency_record` table (V14) stores the key and the response JSON, with an index on `idempotency_key` for fast lookups.
- `PaymentService.pay` looks the key up first: if found it returns the stored response, otherwise it charges, saves the payment and saves the record.
- `pay` is now `@Transactional`, so the payment and the idempotency record always commit together.

**Testing**
- Integration test: two calls with the same key, the mocked gateway is called once, both responses are identical.
- A missing header returns 400.
