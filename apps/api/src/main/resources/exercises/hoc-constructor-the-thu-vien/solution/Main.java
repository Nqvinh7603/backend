// Thẻ thư viện: tên người mượn, số sách được mượn cùng lúc, năm hết hạn.
class LibraryCard {
    String owner;
    int maxBooks;
    int expiryYear;

    LibraryCard(String owner, int age, int year) {
        this.owner = owner;
        if (age < 15) {
            maxBooks = 3;
        } else {
            maxBooks = 5;
        }
        expiryYear = year + 2;
    }

    String describe() {
        return owner + ": " + maxBooks + " cuốn, hết hạn " + expiryYear;
    }
}

// Phần dưới đọc dữ liệu và in thẻ. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    for (int i = 0; i < count; i++) {
        String owner = IO.readln();
        int age = Integer.parseInt(IO.readln());
        int year = Integer.parseInt(IO.readln());
        LibraryCard card = new LibraryCard(owner, age, year);
        IO.println(card.describe());
    }
}
