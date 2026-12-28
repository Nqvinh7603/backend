record Expense(String note, int amount) {
}

// List mới gồm các khoản có số tiền từ limit trở lên, giữ nguyên thứ tự.
List<Expense> atLeast(List<Expense> expenses, int limit) {
    List<Expense> kept = new ArrayList<>();
    for (Expense expense : expenses) {
        if (expense.amount() >= limit) {
            kept.add(expense);
        }
    }
    return kept;
}

// Phần dưới đọc dữ liệu và in kết quả. Bạn không cần sửa.
void main() {
    int limit = Integer.parseInt(IO.readln());
    int count = Integer.parseInt(IO.readln());
    List<Expense> expenses = new ArrayList<>();
    for (int i = 0; i < count; i++) {
        String note = IO.readln();
        int amount = Integer.parseInt(IO.readln());
        expenses.add(new Expense(note, amount));
    }
    List<Expense> kept = atLeast(expenses, limit);
    for (int i = 0; i < kept.size(); i++) {
        IO.println((i + 1) + ". " + kept.get(i).note() + ": " + kept.get(i).amount());
    }
    IO.println("Giữ " + kept.size() + "/" + expenses.size() + " khoản");
}
