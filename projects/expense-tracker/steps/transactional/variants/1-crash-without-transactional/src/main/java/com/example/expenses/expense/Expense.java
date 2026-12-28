package com.example.expenses.expense;

import java.time.LocalDate;

import com.example.expenses.category.Category;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;

@Entity
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // null means "not in any category yet"
    @ManyToOne(fetch = FetchType.LAZY)
    private Category category;

    private LocalDate spentOn;

    private String note;

    // in dong, which has no smaller unit, so a whole number is exact
    private long amount;

    protected Expense() {
        // JPA needs a constructor without parameters
    }

    public Expense(Category category, LocalDate spentOn, String note, long amount) {
        this.category = category;
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public void update(Category category, LocalDate spentOn, String note, long amount) {
        this.category = category;
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }

    public void moveTo(Category category) {
        this.category = category;
    }

    public Long getId() {
        return id;
    }

    public Category getCategory() {
        return category;
    }

    public LocalDate getSpentOn() {
        return spentOn;
    }

    public String getNote() {
        return note;
    }

    public long getAmount() {
        return amount;
    }
}
