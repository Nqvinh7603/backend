package com.example.expenses.report;

import java.time.LocalDate;
import java.util.List;

import com.example.expenses.expense.Expense;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface ReportRepository extends Repository<Expense, Long> {

    @Query("""
            select new com.example.expenses.report.CategoryTotal(c.id, c.name, sum(e.amount))
            from Expense e left join e.category c
            where e.owner.id = :ownerId and e.spentOn >= :from and e.spentOn < :to
            group by c.id, c.name
            order by sum(e.amount) desc
            """)
    List<CategoryTotal> totalPerCategory(Long ownerId, LocalDate from, LocalDate to);
}
