package com.example.catalog;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long> {

    @Query("""
            select new com.example.catalog.ProductDetail(p.id, p.name, p.price, '', 0)
            from Product p where p.id = :id
            """)
    Optional<ProductDetail> findDetailById(@Param("id") long id);
}
