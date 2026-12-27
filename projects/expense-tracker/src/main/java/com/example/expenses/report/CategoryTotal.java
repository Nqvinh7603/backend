package com.example.expenses.report;

/** categoryId and name are null for the expenses that are not in any category. */
public record CategoryTotal(Long categoryId, String name, long total) {
}
