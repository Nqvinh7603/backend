void main() {
    int total = Integer.parseInt(IO.readln());
    int page = Integer.parseInt(IO.readln()); // trang đầu tiên là 0
    int size = Integer.parseInt(IO.readln());

    int offset = page * size;
    // Cộng size - 1 trước khi chia để phần lẻ cũng được tính là một trang.
    int pages = (total + size - 1) / size;
    int first = offset + 1;
    // Trang cuối có thể thiếu dòng. Trang nằm sau trang cuối thì last nhỏ hơn first.
    int last = Math.min(offset + size, total);

    IO.println("Bỏ qua: " + offset);
    IO.println("Số trang: " + pages);
    if (first > last) {
        IO.println("Dòng: không có");
    } else {
        IO.println("Dòng: " + first + "-" + last);
    }
}
