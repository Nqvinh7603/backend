package com.example.supplier;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SupplierProductRepository extends JpaRepository<SupplierProduct, Long> {

    boolean existsBySupplierIdAndSku(long supplierId, String sku); //#+exists-query-per-row
}
