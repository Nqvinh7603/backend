void main() {
    String name = IO.readln();

    // lines chứa cả request, mỗi phần tử một dòng. Dòng trống là "".
    List<String> lines = new ArrayList<>();
    String line = IO.readln();
    while (line != null) {
        lines.add(line);
        line = IO.readln();
    }

    String method = "";
    String path = "";
    String value = "-";
    // Viết code của bạn ở đây: tìm method, path và value

    IO.println(method);
    IO.println(path);
    IO.println(value);
}
