package com.example.expenses.expense;

import java.time.LocalDate;
import java.util.Optional;

import com.example.expenses.category.Category;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // @EntityGraph loads the category in the same query. Without it, reading the category later fails: no session is open any more.
    @EntityGraph(attributePaths = "category")
    @Query("""
            select e from Expense e
            where e.owner.id = :ownerId
              and e.spentOn >= :from
              and e.spentOn < :to
              and (:categoryId is null or e.category.id = :categoryId)
            """)
    Page<Expense> search(Long ownerId, LocalDate from, LocalDate to, Long categoryId, Pageable pageable);

    @EntityGraph(attributePaths = "category")
    Optional<Expense> findByIdAndOwnerId(Long id, Long ownerId);

    @Modifying
    @Query("update Expense e set e.category = :target where e.category = :source")
    int moveToCategory(Category source, Category target);
}
