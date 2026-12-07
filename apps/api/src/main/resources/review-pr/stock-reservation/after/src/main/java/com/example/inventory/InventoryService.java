package com.example.inventory;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InventoryService {

    private final ProductRepository productRepository;

    public InventoryService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public int availableStock(long productId) {
        return productRepository.findById(productId)
                .map(Product::getStock)
                .orElseThrow(() -> new ProductNotFoundException(productId));
    }

    /**
     * Reserves stock for every line of an order.
     * synchronized stops two requests from overselling the same product. //#synchronized-commit
     */
    @Transactional //#checked-no-rollback
    public synchronized void reserve(List<OrderLine> lines) throws OutOfStockException { //#synchronized-commit
        for (OrderLine line : lines) {
            Product product = productRepository.findById(line.productId()) //#check-then-act
                    .orElseThrow(() -> new ProductNotFoundException(line.productId()));
            if (product.getStock() < line.quantity()) { //#check-then-act
                throw new OutOfStockException(product.getId(), line.quantity(), product.getStock()); //#checked-no-rollback
            }
            product.setStock(product.getStock() - line.quantity()); //#check-then-act
        }
    }
}
