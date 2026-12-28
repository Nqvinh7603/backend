package com.example.expenses.category;

import java.util.List;

import com.example.expenses.common.ConflictException;
import org.springframework.stereotype.Service;

@Service
public class CategoryService {

    private final CategoryRepository categories;

    public CategoryService(CategoryRepository categories) {
        this.categories = categories;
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
}
