// Trả về ví dụ "id = 7" nếu path khớp với pattern, "404" nếu không khớp.
String match(String pattern, String path) {
    String[] expected = pattern.split("/");
    String[] actual = path.split("/");
    if (expected.length != actual.length) {
        return "404";
    }
    String found = "";
    for (int i = 0; i < expected.length; i++) {
        String part = expected[i];
        if (part.startsWith("{")) {
            // Bỏ hai dấu ngoặc nhọn để còn tên biến.
            found = part.substring(1, part.length() - 1) + " = " + actual[i];
        } else if (!part.equals(actual[i])) {
            return "404";
        }
    }
    return found;
}

void main() {
    String pattern = IO.readln();
    String path = IO.readln();
    while (path != null) {
        IO.println(match(pattern, path));
        path = IO.readln();
    }
}
