record Expense(String category, int amount) {
}

// Map từ tên nhóm tới tổng số tiền của nhóm đó.
Map<String, Integer> totalByCategory(List<Expense> expenses) {
    Map<String, Integer> totals = new LinkedHashMap<>();
    // Viết code của bạn ở đây
    return totals;
}

// Phần dưới đọc dữ liệu và in kết quả. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    List<Expense> expenses = new ArrayList<>();
    for (int i = 0; i < count; i++) {
        String category = IO.readln();
        int amount = Integer.parseInt(IO.readln());
        expenses.add(new Expense(category, amount));
    }
    Map<String, Integer> totals = totalByCategory(expenses);
    for (String category : totals.keySet()) {
        IO.println(category + ": " + totals.get(category));
    }
    IO.println("Số nhóm: " + totals.size());
}
