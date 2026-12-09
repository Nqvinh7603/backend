package com.example.shop.report;

import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SalesReportRepository {

    private final JdbcTemplate jdbcTemplate;

    public SalesReportRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<DailyTotal> findDailyTotals(LocalDate from, LocalDate to) {
        return jdbcTemplate.query("""
                select o.order_date, count(*) as orders, sum(o.total) as revenue
                from orders o
                where o.order_date between ? and ?
                group by o.order_date
                order by o.order_date
                """,
                (rs, rowNum) -> new DailyTotal(rs.getObject("order_date", LocalDate.class),
                        rs.getLong("orders"), rs.getBigDecimal("revenue")),
                from, to);
    }
}
