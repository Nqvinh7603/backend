enum Category {
    FOOD("Ăn uống"), TRANSPORT("Đi lại"), BOOKS("Sách vở");

    final String label;

    Category(String label) {
        this.label = label;
    }
}

record Expense(String note, Category category, int amount) {
}

// Tổng số tiền của các khoản chi thuộc nhóm category.
int totalOf(Expense[] expenses, Category category) {
    // Viết code của bạn ở đây
    return 0;
}

// Phần dưới đọc dữ liệu và in tổng từng nhóm. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    Expense[] expenses = new Expense[count];
    for (int i = 0; i < count; i++) {
        String note = IO.readln();
        Category category = Category.valueOf(IO.readln()); // đổi chữ "FOOD" thành Category.FOOD
        int amount = Integer.parseInt(IO.readln());
        expenses[i] = new Expense(note, category, amount);
    }
    for (Category category : Category.values()) {
        IO.println(category.label + ": " + totalOf(expenses, category));
    }
}
