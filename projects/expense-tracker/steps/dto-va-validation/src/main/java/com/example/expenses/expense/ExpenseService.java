package com.example.expenses.expense;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class ExpenseService {

    private final ExpenseRepository expenses;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, Clock clock) {
        this.expenses = expenses;
        this.clock = clock;
    }

    public List<ExpenseResponse> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount).stream()
                .map(ExpenseResponse::from)
                .toList();
    }

    public ExpenseResponse get(Long id) {
        return expenses.findById(id).map(ExpenseResponse::from).orElse(null);
    }

    public ExpenseResponse create(ExpenseRequest request) {
        if (request.spentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        Expense expense = new Expense(request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }

    public void delete(Long id) {
        expenses.deleteById(id);
    }
}
