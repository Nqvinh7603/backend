record Expense(LocalDate date, long amount) {
}

// Tổng tiền các khoản thuộc đúng tháng month.
long totalOf(List<Expense> expenses, YearMonth month) {
    // Viết code của bạn ở đây (1)
    return 0;
}

// Phí theo phần trăm, làm tròn tới đồng, từ nửa đồng trở lên thì làm tròn lên.
BigDecimal feeOf(long total, BigDecimal percent) {
    // Viết code của bạn ở đây (2)
    return BigDecimal.ZERO;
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
