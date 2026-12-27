A customer wants to know what an order would cost with 10% or 20% off. The program tries it out, but afterwards the original order has been discounted too.

**Task**

`copyOf` returns the very order it was given, so `trial` and `order` point to one object. Change `copyOf` so that it returns a new order with the same contents.

**Input / Output**

- Input: three lines for the order (customer, unit price, quantity), then the number of trials, then one discount per line, in percent.
- Output: one line per trial (`Thử giảm` means "trying a discount of"), and the original order (`Đơn gốc`) on the last line. The printing is already there.
- Every trial starts from the original order; earlier discounts do not add up.

**Constraints**

- Unit price from 1,000 to 1,000,000, divisible by 100; quantity from 1 to 100; 1 to 5 trials; discount from 0 to 100.
