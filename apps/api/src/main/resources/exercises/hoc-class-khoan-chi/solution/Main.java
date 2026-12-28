// Một khoản chi: nội dung, đơn giá, số lượng.
class Expense {
    String note;
    int price;
    int quantity;

    // Trả về một dòng chữ mô tả khoản chi này.
    String describe() {
        int total = price * quantity;
        if (quantity == 1) {
            return note + " = " + total;
        }
        return note + " x" + quantity + " = " + total;
    }
}

// Phần dưới đọc dữ liệu, tạo từng object rồi in ra. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    for (int i = 0; i < count; i++) {
        Expense expense = new Expense();
        expense.note = IO.readln();
        expense.price = Integer.parseInt(IO.readln());
        expense.quantity = Integer.parseInt(IO.readln());
        IO.println(expense.describe());
    }
}
