The app keeps its VIP customers in a `HashSet<Customer>`. Each customer has a fixed `id` and a phone number that can change. Each stdin line is a command (at most 1000):

- `customer ID PHONE`: create a new customer (ids are unique);
- `phone ID PHONE`: the customer changes phone number;
- `vip ID`: put the customer on the VIP list (no change if already VIP);
- `check ID`: print `ID vip` or `ID regular`;
- `count`: print `vips N`, the number of distinct VIP customers.

An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format.
