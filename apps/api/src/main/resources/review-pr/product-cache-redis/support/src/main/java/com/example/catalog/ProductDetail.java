package com.example.catalog;

import java.math.BigDecimal;

public record ProductDetail(long id, String name, BigDecimal price, String description, int reviewCount) {
}
