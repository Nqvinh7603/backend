Every order of a food stall needs its own code: `DH1001`, `DH1002`, `DH1003`. A new order has to know how many came before it.

**Task**

Add whatever the class `Order` needs so that its constructor sets `code` by itself. You may add a new field. Leave `main` as it is.

**Input / Output**

- Input: the first line is the number of orders, then one customer name per line.
- Output: one line per order, `DH1001 Lan`, in the order they were created. The printing is already there.
- The first order gets `DH1001`, and each one after it goes up by 1.

**Constraints**

- 1 to 50 orders; two orders may have the same customer name.
