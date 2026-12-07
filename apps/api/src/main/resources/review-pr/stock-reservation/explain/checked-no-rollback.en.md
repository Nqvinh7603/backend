# A checked exception does not roll the transaction back

`OutOfStockException extends Exception` is a checked exception. By default `@Transactional` rolls back only on `RuntimeException` and `Error`; when a checked exception escapes, Spring still commits. A three-line order: lines 1 and 2 are decremented, line 3 is out of stock and throws. The controller returns 409 and no order is created, yet the first two products stay decremented and nobody adds them back.

Fix: make `OutOfStockException` extend `RuntimeException`, or declare `@Transactional(rollbackFor = OutOfStockException.class)`. Add an integration test: when the last line is out of stock, every line's stock stays unchanged.
