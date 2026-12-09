Every error now comes back as the same `ApiError` JSON, so the frontend no longer has to deal with the default HTML error page.

**Changes**
- New handler for `InsufficientStockException`: 409 with code `INSUFFICIENT_STOCK`.
- Fallback handler for `Exception`: any error without its own handler becomes JSON with code `INTERNAL_ERROR`, including the stack trace for faster debugging.
- `ApiError` gets a `trace` field, left out of the JSON when null, so existing responses do not change.

**Testing**
- Unknown product: 404 `PRODUCT_NOT_FOUND`. Ordering more than the stock: 409 `INSUFFICIENT_STOCK`.
- A test controller throwing `RuntimeException`: JSON 500 with `trace`.
