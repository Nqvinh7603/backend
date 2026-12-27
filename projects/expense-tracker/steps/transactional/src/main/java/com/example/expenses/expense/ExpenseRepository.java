package com.example.expenses.expense;

import java.util.List;
import java.util.Optional;

import com.example.expenses.category.Category;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    // @EntityGraph loads the category in the same query. Without it, reading the category later fails: no session is open any more.
    @EntityGraph(attributePaths = "category")
    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);

    @Override
    @EntityGraph(attributePaths = "category")
    Optional<Expense> findById(Long id);

    @Modifying
    @Query("update Expense e set e.category = :target where e.category = :source")
    int moveToCategory(Category source, Category target);
}
