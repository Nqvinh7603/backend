// Mã đầu tiên bị ghi lần thứ hai. Không có mã trùng thì trả về null.
String firstRepeated(List<String> codes) {
    Set<String> seen = new HashSet<>();
    for (String code : codes) {
        // add trả về false khi mã đã có trong tập
        if (!seen.add(code)) {
            return code;
        }
    }
    return null;
}

// Phần dưới đọc dữ liệu và in kết quả. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    List<String> codes = new ArrayList<>();
    for (int i = 0; i < count; i++) {
        codes.add(IO.readln());
    }
    String repeated = firstRepeated(codes);
    IO.println(repeated == null ? "Không có mã trùng" : repeated);
}
