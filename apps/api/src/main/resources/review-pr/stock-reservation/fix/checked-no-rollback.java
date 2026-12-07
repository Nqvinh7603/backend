// Unchecked: @Transactional rolls back every line already decremented.
public class OutOfStockException extends RuntimeException {

    private final long productId;

    public OutOfStockException(long productId, int requested) {
        super("Product " + productId + ": not enough stock for " + requested);
        this.productId = productId;
    }

    public long getProductId() {
        return productId;
    }
}

// Or keep it checked and say so explicitly:
// @Transactional(rollbackFor = OutOfStockException.class)
