package com.example.expenses.expense;

import java.time.LocalDate;

public record ExpenseResponse(Long id, LocalDate spentOn, String note, long amount) {

    public static ExpenseResponse from(Expense expense) {
        return new ExpenseResponse(expense.getId(), expense.getSpentOn(), expense.getNote(), expense.getAmount());
    }
}
