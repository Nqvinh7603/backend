record Expense(LocalDate date, long amount) {
}

// Tổng tiền các khoản thuộc đúng tháng month.
long totalOf(List<Expense> expenses, YearMonth month) {
    return expenses.stream()
            .filter(e -> YearMonth.from(e.date()).equals(month))
            .mapToLong(Expense::amount)
            .sum();
}

// Phí theo phần trăm, làm tròn tới đồng, từ nửa đồng trở lên thì làm tròn lên.
BigDecimal feeOf(long total, BigDecimal percent) {
    return new BigDecimal(total)
            .multiply(percent)
            .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
}

// Phần dưới đọc dữ liệu và in kết quả. Bạn không cần sửa.
void main() {
    YearMonth month = YearMonth.parse(IO.readln());
    BigDecimal percent = new BigDecimal(IO.readln());
    int count = Integer.parseInt(IO.readln());
    List<Expense> expenses = new ArrayList<>();
    for (int i = 0; i < count; i++) {
        LocalDate date = LocalDate.parse(IO.readln());
        long amount = Long.parseLong(IO.readln());
        expenses.add(new Expense(date, amount));
    }
    long total = totalOf(expenses, month);
    IO.println("Tổng: " + total);
    IO.println("Phí: " + feeOf(total, percent));
}
