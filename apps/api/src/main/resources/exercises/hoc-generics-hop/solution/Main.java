// Nhớ hai giá trị gần nhất được bỏ vào.
class Box<T> {
    private T previous;
    private T current;

    void put(T value) {
        previous = current;
        current = value;
    }

    T previous() {
        return previous;
    }

    T current() {
        return current;
    }
}

void main() {
    int count = Integer.parseInt(IO.readln());
    Box<String> notes = new Box<>();
    Box<Integer> amounts = new Box<>();
    for (int i = 0; i < count; i++) {
        String note = IO.readln();
        int amount = Integer.parseInt(IO.readln());
        notes.put(note);
        amounts.put(amount);
    }
    IO.println("Ghi chú: " + notes.previous() + " -> " + notes.current());
    IO.println("Số tiền: " + amounts.previous() + " -> " + amounts.current());
    IO.println("Chênh lệch: " + (amounts.current() - amounts.previous()));
}
