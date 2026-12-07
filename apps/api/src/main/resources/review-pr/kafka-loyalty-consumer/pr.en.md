Awards loyalty points when an `order.paid` event arrives from order-service: 1 point per 10,000 VND.

**Changes**
- `OrderPaidListener`: receives the event and hands it to an 8-thread pool so the consumer can poll again at once and never slows down when the DB does.
- `LoyaltyService.addPoints`: converts the amount to points (rounding down) and adds them to the account.
- Consumer settings in `application.yml`; parse errors and bad data are logged and skipped so one broken message cannot block a partition.

**Testing**
- Sent 1,000 events to a local Kafka: all processed within 2 seconds, points correct.
