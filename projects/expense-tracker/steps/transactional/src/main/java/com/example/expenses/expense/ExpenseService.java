package com.example.expenses.expense;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

import com.example.expenses.category.Category;
import com.example.expenses.category.CategoryRepository;
import com.example.expenses.common.InvalidFieldException;
import com.example.expenses.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExpenseService {

    private final ExpenseRepository expenses;
    private final CategoryRepository categories;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, CategoryRepository categories, Clock clock) {
        this.expenses = expenses;
        this.categories = categories;
        this.clock = clock;
    }

    public List<ExpenseResponse> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount).stream()
                .map(ExpenseResponse::from)
                .toList();
    }

    public ExpenseResponse get(Long id) {
        return ExpenseResponse.from(find(id));
    }

    public ExpenseResponse create(ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Category category = findCategory(request.categoryId());
        Expense expense = new Expense(category, request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }

    // No save() here: inside a transaction, JPA notices the changed fields and writes them when it commits.
    @Transactional
    public ExpenseResponse update(Long id, ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = find(id);
        Category category = findCategory(request.categoryId());
        expense.update(category, request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expense);
    }

    public void delete(Long id) {
        expenses.delete(find(id));
    }

    private void rejectFutureDate(LocalDate spentOn) {
        if (spentOn.isAfter(LocalDate.now(clock))) {
            throw new InvalidFieldException("spentOn", "must not be in the future");
        }
    }

    private Expense find(Long id) {
        return expenses.findById(id).orElseThrow(() -> new NotFoundException("Expense " + id + " not found"));
    }

    private Category findCategory(Long categoryId) {
        if (categoryId == null) {
            return null;
        }
        return categories.findById(categoryId)
                .orElseThrow(() -> new InvalidFieldException("categoryId", "is not one of your categories"));
    }
}
