package com.example.inventory;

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
}
