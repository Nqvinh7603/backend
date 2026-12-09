Support staff need to see one order in detail, including its line items.

**Changes**
- `GET /api/admin/orders/{id}` returns the `Order` itself, so the JSON carries every current field and any field added later, with no separate DTO to maintain.
- `Order.items` is now `FetchType.EAGER`, so the items are always loaded with the order and serialization cannot hit a `LazyInitializationException`.
- `OrderItem`: adds getters so Jackson can read its fields.
- `OrderService.getOrder`: finds the order by id or throws `OrderNotFoundException` (already mapped to 404).

**Testing**
- Unit test for `OrderService.getOrder`: returns the order with its 3 items; an unknown id throws `OrderNotFoundException`.
