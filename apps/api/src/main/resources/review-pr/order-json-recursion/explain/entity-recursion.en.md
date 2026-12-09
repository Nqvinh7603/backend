# Returning the entity makes Jackson loop forever

The controller returns the `Order` entity. Jackson serializes `getItems()`, and each `OrderItem` now has a public `getOrder()` that points back to the same `Order`, which has the same items again: order, items, order, items... Jackson stops at its nesting limit or the thread hits `StackOverflowError`. Either way every call to `GET /api/admin/orders/{id}` fails: a 500, or a 200 with JSON cut off midway once the response buffer was already flushed. The service unit test passes because it never serializes anything.

Fix: return a DTO built inside the transaction, for example `OrderDetailResponse(id, status, total, createdAt, List<OrderItemResponse> items)`, where an item has no link back to its order. The API contract then no longer changes whenever an entity gets a new field. `@JsonIgnore` on `getOrder()` only hides the symptom.
