package com.example.expenses.expense;

import java.util.List;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseRepository expenses;

    public ExpenseController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }

    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenses.findAll().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenses.findById(id);
    }

    @PostMapping
    public Expense create(@RequestBody Expense request) {
        return expenses.save(request);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenses.deleteById(id);
    }
}
