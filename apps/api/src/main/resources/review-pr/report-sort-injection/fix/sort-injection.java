// ORDER BY cannot take a bind parameter: map the request value to SQL you wrote yourself.
public enum SalesSort {
    DATE_DESC("o.order_date desc, o.id desc"),
    DATE_ASC("o.order_date asc, o.id asc"),
    CUSTOMER("c.full_name asc, o.id asc"),
    TOTAL_DESC("o.total desc, o.id desc");

    private final String sql;

    SalesSort(String sql) {
        this.sql = sql;
    }

    public String toSql() {
        return sql;
    }
}

// Controller: @RequestParam(defaultValue = "DATE_DESC") SalesSort sort
// Spring rejects any other value with 400 before the repository is called.
