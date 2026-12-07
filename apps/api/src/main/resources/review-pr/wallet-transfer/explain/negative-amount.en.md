# Negative or zero amounts are not rejected

Both ids have `@NotNull`, but `amount` has no constraint. Send `amount = -500000`: `debit(-500000)` passes the `balance < amount` check and raises the sender's balance, while `credit(-500000)` takes money from the receiver. One request drains any wallet. `amount = 0` creates junk transactions.

Fix: `@Positive` (or `@DecimalMin("1")` with `BigDecimal`) on `amount`, `@Valid` on the controller, and a domain check too (`debit` / `credit` throw on a non-positive amount), because the service is called from places other than HTTP. Also check that the sending wallet belongs to the signed-in user.
