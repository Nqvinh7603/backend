package com.example.catalog;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class ProductQueryService {

    static final String KEY_PREFIX = "product:detail:"; //#ok-1
    private static final String NOT_FOUND = "__not_found__"; //#ok-2
    private static final Logger log = LoggerFactory.getLogger(ProductQueryService.class);

    private final ProductRepository productRepository;
    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    public ProductQueryService(ProductRepository productRepository, StringRedisTemplate redis,
                               ObjectMapper objectMapper) {
        this.productRepository = productRepository;
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    public ProductDetail getProduct(long id) { //#ok-3
        String key = KEY_PREFIX + id;
        String cached = redis.opsForValue().get(key); //#redis-hard-dependency
        if (NOT_FOUND.equals(cached)) {
            throw new ProductNotFoundException(id);
        }
        if (cached != null) {
            return fromJson(cached);
        }

        log.debug("Cache miss for {}", key);
        ProductDetail detail = productRepository.findDetailById(id).orElse(null); //#stampede
        if (detail == null) {
            redis.opsForValue().set(key, NOT_FOUND); //#null-cached-forever
            throw new ProductNotFoundException(id);
        }
        redis.opsForValue().set(key, toJson(detail)); //#no-ttl,redis-hard-dependency
        return detail;
    }

    private ProductDetail fromJson(String json) {
        try {
            return objectMapper.readValue(json, ProductDetail.class); //#+redis-hard-dependency
        } catch (JsonProcessingException e) { //#+redis-hard-dependency
            throw new IllegalStateException("Corrupt cache entry", e); //#+redis-hard-dependency
        }
    }

    private String toJson(ProductDetail detail) {
        try {
            return objectMapper.writeValueAsString(detail);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize product " + detail.id(), e);
        }
    }
}
