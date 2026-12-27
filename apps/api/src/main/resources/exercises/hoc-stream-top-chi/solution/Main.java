record Expense(String note, String category, int amount) {
}

// Tối đa k khoản tốn nhất của nhóm, từ lớn tới nhỏ.
List<Expense> top(List<Expense> all, String category, int k) {
    return all.stream()
            .filter(e -> e.category().equals(category))
            .sorted(Comparator.comparing(Expense::amount).reversed())
            .limit(k)
            .toList();
}

// Tổng tiền của nhóm.
long totalOf(List<Expense> all, String category) {
    return all.stream()
            .filter(e -> e.category().equals(category))
            .mapToLong(Expense::amount)
            .sum();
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
