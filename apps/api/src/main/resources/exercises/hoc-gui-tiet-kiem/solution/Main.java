void main() {
    int balance = Integer.parseInt(IO.readln()); // số tiền đang có
    int rate = Integer.parseInt(IO.readln());    // lãi suất, % một năm
    int goal = Integer.parseInt(IO.readln());    // số tiền cần có
    int years = 0;

    // Còn thiếu thì gửi thêm một năm. Đủ ngay từ đầu thì thân vòng lặp không chạy lần nào.
    while (balance < goal) {
        balance = balance + balance * rate / 100;
        years++;
    }

    IO.println(years);
    IO.println(balance);
}
