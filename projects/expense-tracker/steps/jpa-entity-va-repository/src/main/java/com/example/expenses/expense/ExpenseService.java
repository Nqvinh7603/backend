package com.example.expenses.expense;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;

/** The rules of the app. It knows nothing about HTTP and nothing about how the data is stored. */
@Service
public class ExpenseService {

    private final ExpenseRepository expenses;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, Clock clock) {
        this.expenses = expenses;
        this.clock = clock;
    }

    public List<Expense> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount);
    }

    public Expense get(Long id) {
        return expenses.findById(id).orElse(null);
    }

    public Expense create(Expense expense) {
        if (expense.getSpentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        return expenses.save(expense);
    }

    public void delete(Long id) {
        expenses.deleteById(id);
    }
}
