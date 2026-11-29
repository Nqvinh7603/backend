The report prints each order with its customer name. Data is read through two fake repositories; each call to a repository method is one query:

- `OrderRepository.findAll()`: every order, by increasing order id;
- `CustomerRepository.findById(id)` and `CustomerRepository.findAllById(ids)`: one customer / many customers by id.

Stdin has `customer ID NAME` and `order ID CUSTOMER_ID AMOUNT` lines (every order's customer exists; at most 1000 lines). The harness loads the data, calls `invoiceLines`, prints each line it returns, then prints `query budget ok` if the report used at most 2 queries, or `query budget exceeded: N` otherwise.

Each report line is `ORDER_ID NAME AMOUNT`, in `findAll()` order. The report must use at most 2 queries, however many orders there are.

An AI wrote the code below. The examples pass, but some hidden tests fail. Only `invoiceLines` needs fixing; keep the harness (the two repositories, `main`) as it is.
