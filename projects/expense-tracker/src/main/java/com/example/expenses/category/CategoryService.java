package com.example.expenses.category;

import java.util.List;

import com.example.expenses.auth.AppUserRepository;
import com.example.expenses.common.ConflictException;
import com.example.expenses.common.InvalidFieldException;
import com.example.expenses.common.NotFoundException;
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
    private final AppUserRepository users;

    public CategoryService(CategoryRepository categories, ExpenseRepository expenses, AppUserRepository users) {
        this.categories = categories;
        this.expenses = expenses;
        this.users = users;
    }

    public List<CategoryResponse> list(Long ownerId) {
        return categories.findByOwnerIdOrderByName(ownerId).stream()
                .map(CategoryResponse::from)
                .toList();
    }

    public CategoryResponse create(Long ownerId, CategoryRequest request) {
        String name = request.name().strip();
        if (categories.existsByOwnerIdAndName(ownerId, name)) {
            throw new ConflictException("You already have a category named " + name);
        }
        Category category = categories.save(new Category(users.getReferenceById(ownerId), name));
        return CategoryResponse.from(category);
    }

    /** Moves every expense of one category into another, then deletes the empty one. Both happen, or neither. */
    @Transactional
    public MergeResponse merge(Long ownerId, Long sourceId, Long targetId) {
        if (sourceId.equals(targetId)) {
            throw new InvalidFieldException("otherId", "must be a different category");
        }
        Category source = find(ownerId, sourceId);
        Category target = find(ownerId, targetId);
        int moved = expenses.moveToCategory(source, target);
        categories.delete(source);
        log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
        return new MergeResponse(CategoryResponse.from(target), moved);
    }

    private Category find(Long ownerId, Long id) {
        return categories.findByIdAndOwnerId(id, ownerId)
                .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
    }
}
