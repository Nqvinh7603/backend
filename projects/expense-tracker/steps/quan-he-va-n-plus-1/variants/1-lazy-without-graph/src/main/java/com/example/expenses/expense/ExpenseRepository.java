package com.example.expenses.expense;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    List<Expense> findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(long minAmount);
}
