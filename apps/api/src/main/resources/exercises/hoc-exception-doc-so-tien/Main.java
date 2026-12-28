// Đổi chữ thành số tiền. Ném exception nếu không đổi được hoặc số tiền không lớn hơn 0.
int readAmount(String text) {
    int amount = Integer.parseInt(text);
    // Viết code của bạn ở đây (1): ném IllegalArgumentException khi amount không lớn hơn 0

    return amount;
}

void main() {
    int count = Integer.parseInt(IO.readln());
    int total = 0;
    for (int i = 0; i < count; i++) {
        String text = IO.readln();
        // Viết code của bạn ở đây (2): bắt exception của ba dòng dưới
        int amount = readAmount(text);
        total = total + amount;
        IO.println("Đã ghi " + amount);
    }
    IO.println("Tổng: " + total);
}
