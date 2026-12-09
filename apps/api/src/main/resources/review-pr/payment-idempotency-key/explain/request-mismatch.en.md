# Same key, different body: the old response is replayed

When a key is seen again, the code returns the stored response without comparing the new request with the original. A client bug reuses a key: the first call pays 100,000, the next one with the same key sends 500,000 for a different order. The server answers 201 with the 100,000 response and charges nothing. The client believes 500,000 was paid and ships the order: 400,000 lost, with no error anywhere.

Fix: store a hash of the request (SHA-256 of the normalized body: amount, currency, card) in the record. On a repeated key, compare hashes: replay the response only when they match, otherwise return 422 (Unprocessable Content), as the IETF `Idempotency-Key` header draft recommends.
