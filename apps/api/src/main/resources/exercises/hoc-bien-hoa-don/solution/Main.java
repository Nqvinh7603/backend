void main() {
    // Ba dòng này đọc dữ liệu vào ba biến, bài sau sẽ giải thích
    int goods = Integer.parseInt(IO.readln());
    int shipping = Integer.parseInt(IO.readln());
    int discount = Integer.parseInt(IO.readln());

    int total = goods;
    IO.println(total);
    total = total + shipping;
    IO.println(total);
    total = total - discount;
    IO.println(total);
}
