The app keeps its VIP customers in a `HashSet<Customer>`; each customer has a fixed id and a phone number that can change.

**Task**

Process the commands; a VIP customer stays VIP after changing phone number.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.

**Input / Output**

- Input: one command per line.
- `customer ID PHONE`: create a new customer (ids are unique).
- `phone ID PHONE`: the customer changes phone number.
- `vip ID`: put the customer on the VIP list (no change if already VIP).
- `check ID`: print `ID vip` or `ID regular`.
- `count`: print `vips N`, the number of distinct VIP customers.

**Constraints**

- At most 1000 commands.
