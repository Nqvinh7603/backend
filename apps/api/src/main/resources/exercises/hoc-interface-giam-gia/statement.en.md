Food delivery apps often have vouchers like "10% off, up to 50,000 đồng". The program already has the interface `Discount` and a plain percentage discount; now it needs the kind with a maximum.

**Task**

Write the method `apply(int total)` in `CappedPercentOff`: return what is left after taking `percent` percent off, but never take off more than `max` đồng.

**Input / Output**

- Input: the order total, the number of vouchers, then each voucher. `PHANTRAM` (percentage) is followed by one line, the percent. `TOIDA` (with a maximum) is followed by two lines: the percent and the largest amount off.
- Output: `Còn lại: …` ("left to pay") after each voucher. Each voucher works on what the previous one left. The printing is already there.

**Constraints**

- Total from 0 to 10,000,000; 1 to 5 vouchers; percent from 0 to 100; maximum from 0 to 1,000,000.
