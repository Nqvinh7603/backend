package com.example.catalog;

import java.math.BigDecimal;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductAdminService {

    private final ProductRepository productRepository;
    private final StringRedisTemplate redis;

    public ProductAdminService(ProductRepository productRepository, StringRedisTemplate redis) {
        this.productRepository = productRepository;
        this.redis = redis;
    }

    @Transactional
    public void updatePrice(long id, BigDecimal newPrice) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ProductNotFoundException(id));
        product.changePrice(newPrice);
        redis.delete(ProductQueryService.KEY_PREFIX + id); //#evict-before-commit
    }
}
