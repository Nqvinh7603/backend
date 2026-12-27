// Trả về ví dụ "id = 7" nếu path khớp với pattern, "404" nếu không khớp.
String match(String pattern, String path) {
    // Viết code của bạn ở đây

    return "404";
}

void main() {
    String pattern = IO.readln();
    String path = IO.readln();
    while (path != null) {
        IO.println(match(pattern, path));
        path = IO.readln();
    }
}
