String mask(String phone) {
    String digits = phone.strip();
    int length = digits.length();
    StringBuilder result = new StringBuilder();
    result.append(digits.substring(0, 3));
    // Mỗi chữ số ở giữa thành một dấu *. Số có 6 chữ số thì vòng lặp không chạy lần nào.
    for (int i = 0; i < length - 6; i++) {
        result.append("*");
    }
    result.append(digits.substring(length - 3));
    return result.toString();
}

void main() {
    String phone = IO.readln();
    IO.println(mask(phone));
}
