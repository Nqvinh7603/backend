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
        // Viết code của bạn ở đây (1)
    }

    void list() {
        // Viết code của bạn ở đây (2)
    }

    void report(YearMonth month) {
        // Viết code của bạn ở đây (3)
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
