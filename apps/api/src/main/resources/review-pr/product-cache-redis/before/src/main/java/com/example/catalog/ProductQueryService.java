package com.example.catalog;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductQueryService {

    private final ProductRepository productRepository;

    public ProductQueryService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public ProductDetail getProduct(long id) {
        return productRepository.findDetailById(id)
                .orElseThrow(() -> new ProductNotFoundException(id));
    }
}
