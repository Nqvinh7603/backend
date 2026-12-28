// Đổi chữ thành số tiền. Ném exception nếu không đổi được hoặc số tiền không lớn hơn 0.
int readAmount(String text) {
    int amount = Integer.parseInt(text);
    if (amount <= 0) {
        throw new IllegalArgumentException("Phải lớn hơn 0: " + amount);
    }
    return amount;
}

void main() {
    int count = Integer.parseInt(IO.readln());
    int total = 0;
    for (int i = 0; i < count; i++) {
        String text = IO.readln();
        try {
            int amount = readAmount(text);
            total = total + amount;
            IO.println("Đã ghi " + amount);
        } catch (NumberFormatException e) {
            IO.println("Không phải số: " + text);
        } catch (IllegalArgumentException e) {
            IO.println(e.getMessage());
        }
    }
    IO.println("Tổng: " + total);
}
