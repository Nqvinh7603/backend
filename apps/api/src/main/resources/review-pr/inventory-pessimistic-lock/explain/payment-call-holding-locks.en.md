# The payment call runs while the stock rows are locked

`paymentClient.authorize` is an HTTP call made inside the `@Transactional` method, after every SKU row is locked. If the payment provider takes 3 s, every other checkout containing one of those SKUs waits 3 s for the lock while holding a database connection. With one hot SKU and a Hikari pool of 10, the pool is empty within seconds and the whole service stops answering. And if the commit fails after a successful authorization, the customer's money is held for an order that does not exist.

Fix: keep the transaction short. Reserve the stock in one transaction and commit, call the payment provider with no transaction open, then confirm the order (or release the stock) in a second short transaction. A cleanup job releases reservations never confirmed.
