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

    public List<SalesRow> findSales(LocalDate from, LocalDate to, String status, String sort, String direction) { //#+sort-injection,+status-injection
        StringBuilder sql = new StringBuilder("""
                select o.id, o.order_date, c.full_name, o.status, o.total
                from orders o
                join customer c on c.id = o.customer_id
                where o.order_date between ? and ? //#ok-1
                """);
        if (status != null && !status.isBlank()) {
            sql.append(" and o.status = '").append(status).append("'"); //#status-injection
        }
        sql.append(" order by ").append(sort).append(' ').append(direction); //#sort-injection
        return jdbcTemplate.query(sql.toString(), //#no-row-limit
                (rs, rowNum) -> new SalesRow(rs.getLong("id"), rs.getObject("order_date", LocalDate.class),
                        rs.getString("full_name"), rs.getString("status"), rs.getBigDecimal("total")),
                from, to);
    }
}
