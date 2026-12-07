Decrements stock for every line of an order when it is placed, so we never sell more than we have.

**Changes**
- `InventoryService.reserve(lines)`: checks each product's stock, decrements it when enough, throws `OutOfStockException` (the controller returns 409) when not.
- The method is `synchronized`, so two simultaneous orders cannot oversell.
- `OrderLine` checks that the quantity is positive.

**Testing**
- Unit test: stock 5, ordering 3 leaves 2; ordering 6 throws `OutOfStockException`.
