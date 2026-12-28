package com.example.expenses.category;

import java.util.List;

import com.example.expenses.common.ConflictException;
import com.example.expenses.common.InvalidFieldException;
import com.example.expenses.common.NotFoundException;
import com.example.expenses.expense.Expense;
import com.example.expenses.expense.ExpenseRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoryService {

    private static final Logger log = LoggerFactory.getLogger(CategoryService.class);

    private final CategoryRepository categories;
    private final ExpenseRepository expenses;

    public CategoryService(CategoryRepository categories, ExpenseRepository expenses) {
        this.categories = categories;
        this.expenses = expenses;
    }

    public List<CategoryResponse> list() {
        return categories.findAllByOrderByName().stream()
                .map(CategoryResponse::from)
                .toList();
    }

    public CategoryResponse create(CategoryRequest request) {
        String name = request.name().strip();
        if (categories.existsByName(name)) {
            throw new ConflictException("You already have a category named " + name);
        }
        return CategoryResponse.from(categories.save(new Category(name)));
    }

    /** Moves every expense of one category into another, then deletes the empty one. Both happen, or neither. */
    @Transactional
    public MergeResponse merge(Long sourceId, Long targetId) {
        if (sourceId.equals(targetId)) {
            throw new InvalidFieldException("otherId", "must be a different category");
        }
        Category source = find(sourceId);
        Category target = find(targetId);
        int moved = 0;
        for (Expense expense : expenses.findByCategory(source)) {
            expense.moveTo(target);
            expenses.save(expense);
            moved++;
        }
        if (moved > 0) {
            throw new IllegalStateException("the power went out"); // between step 1 and step 2
        }
        categories.delete(source);
        log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
        return new MergeResponse(CategoryResponse.from(target), moved);
    }

    private Category find(Long id) {
        return categories.findById(id)
                .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
    }
}
