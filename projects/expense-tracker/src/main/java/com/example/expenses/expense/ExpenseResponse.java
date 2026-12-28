package com.example.expenses.expense;

import java.time.LocalDate;

import com.example.expenses.category.Category;
import com.example.expenses.category.CategoryResponse;

public record ExpenseResponse(Long id, LocalDate spentOn, String note, long amount, CategoryResponse category) {

    public static ExpenseResponse from(Expense expense) {
        Category category = expense.getCategory();
        return new ExpenseResponse(
                expense.getId(),
                expense.getSpentOn(),
                expense.getNote(),
                expense.getAmount(),
                category == null ? null : CategoryResponse.from(category));
    }
}
