package com.example.expenses.expense;

import java.time.LocalDate;

public record Expense(Long id, LocalDate spentOn, String note, long amount) {
}
