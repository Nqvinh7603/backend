record Expense(String note, String category, int amount) {
}

// Tối đa k khoản tốn nhất của nhóm, từ lớn tới nhỏ.
List<Expense> top(List<Expense> all, String category, int k) {
    // Viết code của bạn ở đây (1)
    return all;
}

// Tổng tiền của nhóm.
long totalOf(List<Expense> all, String category) {
    // Viết code của bạn ở đây (2)
    return 0;
}

// Phần dưới đọc dữ liệu và in kết quả. Bạn không cần sửa.
void main() {
    String category = IO.readln();
    int k = Integer.parseInt(IO.readln());
    int count = Integer.parseInt(IO.readln());
    List<Expense> all = new ArrayList<>();
    for (int i = 0; i < count; i++) {
        String note = IO.readln();
        String group = IO.readln();
        int amount = Integer.parseInt(IO.readln());
        all.add(new Expense(note, group, amount));
    }
    for (Expense expense : top(all, category, k)) {
        IO.println(expense.note() + ": " + expense.amount());
    }
    IO.println("Tổng: " + totalOf(all, category));
}
