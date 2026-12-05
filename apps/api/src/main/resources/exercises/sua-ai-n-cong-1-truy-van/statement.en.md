The invoice report prints up to 1000 orders with customer names and may use at most 2 queries, however many orders there are.

**Task**

Each call to a repository method is one query: `OrderRepository.findAll()` (every order, by increasing id), `CustomerRepository.findById(id)`, `CustomerRepository.findAllById(ids)`.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format. Only `invoiceLines` needs fixing; keep the harness (the two repositories, `main`) as it is.

**Input / Output**

- Input: `customer ID NAME` and `order ID CUSTOMER_ID AMOUNT` lines.
- Output: one `ORDER_ID NAME AMOUNT` line per order, in `findAll()` order.
- Last line (printed by the harness): `query budget ok` if at most 2 queries were used, otherwise `query budget exceeded: N`.

**Constraints**

- At most 1000 lines; every order's customer exists.
