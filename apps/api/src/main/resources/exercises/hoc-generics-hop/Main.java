// Nhớ hai giá trị gần nhất được bỏ vào.
// Viết code của bạn ở đây (1): đổi class này để dùng được cho mọi kiểu
class Box {
    private String previous;
    private String current;

    void put(String value) {
        previous = current;
        current = value;
    }

    String previous() {
        return previous;
    }

    String current() {
        return current;
    }
}

void main() {
    int count = Integer.parseInt(IO.readln());
    Box notes = new Box();
    for (int i = 0; i < count; i++) {
        String note = IO.readln();
        int amount = Integer.parseInt(IO.readln());
        notes.put(note);
        // Viết code của bạn ở đây (2): cất amount vào một hộp khác, tạo hộp đó trước vòng lặp
    }
    IO.println("Ghi chú: " + notes.previous() + " -> " + notes.current());
    // Viết code của bạn ở đây (3): in dòng "Số tiền: …" và dòng "Chênh lệch: …"
}
