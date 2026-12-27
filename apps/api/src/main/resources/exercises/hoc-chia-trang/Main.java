void main() {
    int total = Integer.parseInt(IO.readln());
    int page = Integer.parseInt(IO.readln()); // trang đầu tiên là 0
    int size = Integer.parseInt(IO.readln());

    int offset = 0;
    int pages = 0;
    int first = 0;
    int last = 0;
    // Viết code của bạn ở đây: tính lại bốn biến trên


    // Phần dưới in kết quả. Bạn không cần sửa.
    IO.println("Bỏ qua: " + offset);
    IO.println("Số trang: " + pages);
    if (first > last) {
        IO.println("Dòng: không có");
    } else {
        IO.println("Dòng: " + first + "-" + last);
    }
}
