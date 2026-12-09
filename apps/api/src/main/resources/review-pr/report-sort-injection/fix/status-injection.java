// Controller: @RequestParam(required = false) OrderStatus status -> an unknown value is a 400, not SQL.
public List<SalesRow> findSales(LocalDate from, LocalDate to, OrderStatus status, SalesSort sort, int limit) {
    StringBuilder sql = new StringBuilder("""
            select o.id, o.order_date, c.full_name, o.status, o.total
            from orders o
            join customer c on c.id = o.customer_id
            where o.order_date between ? and ?
            """);
    List<Object> params = new ArrayList<>(List.of(from, to));
    if (status != null) {
        sql.append(" and o.status = ?"); // bound like the dates, never concatenated
        params.add(status.name());
    }
    sql.append(" order by ").append(sort.toSql()); // whitelisted, see sort-injection
    sql.append(" limit ?");
    params.add(limit);
    return jdbcTemplate.query(sql.toString(), ROW_MAPPER, params.toArray());
}
