The warehouse still creates shipments by hand on FastShip's website. This PR calls the carrier's API directly when staff click "Ship" on a packed order.

**Changes**
- `CarrierClient`: calls `POST /v2/shipments` through Spring's `RestClient`; the API key comes from an environment variable.
- Retries up to 3 times with increasing backoff (500 ms, 1 s) to ride out the carrier's flaky network.
- `FulfilmentService.ship`: checks the order is `PACKED`, books the shipment and stores the tracking number. The method opens no transaction, so no DB connection is held during the external call.

**Testing**
- Called FastShip's sandbox with 20 orders: all got a tracking number.
- Unit test with `MockRestServiceServer`: two 503s then a 201 still books the shipment.
