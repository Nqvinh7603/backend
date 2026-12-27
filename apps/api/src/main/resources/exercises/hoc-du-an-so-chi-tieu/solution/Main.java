enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("Số tiền phải lớn hơn 0");
        }
    }
}

class Ledger {
    private final List<Expense> expenses = new ArrayList<>();

    // text là phần đứng sau chữ add, ví dụ "2026-12-01 FOOD 45000 Phở bò".
    void add(String text) {
        try {
            String[] parts = text.split(" ", 4);
            LocalDate date = LocalDate.parse(parts[0]);
            Category category = Category.valueOf(parts[1]);
            Expense expense = new Expense(date, category, Long.parseLong(parts[2]), parts[3]);
            expenses.add(expense);
            IO.println("Đã ghi: " + expense.note());
        } catch (DateTimeParseException | IllegalArgumentException e) {
            IO.println("Không ghi được: " + text);
        }
    }

    void list() {
        if (expenses.size() == 0) {
            IO.println("Chưa có khoản nào");
        }
        DateTimeFormatter format = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        List<Expense> sorted = expenses.stream()
                .sorted(Comparator.comparing(Expense::date))
                .toList();
        for (Expense e : sorted) {
            IO.println(e.date().format(format) + " | " + e.category() + " | " + e.amount() + " | " + e.note());
        }
    }

    void report(YearMonth month) {
        long total = 0;
        for (Category category : Category.values()) {
            long spent = expenses.stream()
                    .filter(e -> YearMonth.from(e.date()).equals(month))
                    .filter(e -> e.category() == category)
                    .mapToLong(Expense::amount)
                    .sum();
            if (spent > 0) {
                IO.println(category + ": " + spent);
            }
            total = total + spent;
        }
        IO.println("Tổng: " + total);
    }
}

// Phần dưới đọc từng lệnh và gọi đúng hàm. Bạn không cần sửa.
void main() {
    Ledger ledger = new Ledger();
    String line = IO.readln();
    while (line != null) {
        if (line.startsWith("add ")) {
            ledger.add(line.substring(4));
        } else if (line.equals("list")) {
            ledger.list();
        } else if (line.startsWith("report ")) {
            ledger.report(YearMonth.parse(line.substring(7)));
        }
        line = IO.readln();
    }
}
