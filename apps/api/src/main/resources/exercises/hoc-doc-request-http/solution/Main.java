void main() {
    String name = IO.readln();

    // lines chứa cả request, mỗi phần tử một dòng. Dòng trống là "".
    List<String> lines = new ArrayList<>();
    String line = IO.readln();
    while (line != null) {
        lines.add(line);
        line = IO.readln();
    }

    String[] first = lines.get(0).split(" ");
    String method = first[0];
    String path = first[1];
    String value = "-";
    // Header bắt đầu từ dòng thứ hai và hết ở dòng trống đầu tiên.
    for (int i = 1; i < lines.size() && !lines.get(i).equals(""); i++) {
        // Giá trị có thể chứa dấu hai chấm, nên chỉ cắt ở dấu đầu tiên.
        String[] parts = lines.get(i).split(":", 2);
        if (parts[0].equalsIgnoreCase(name)) {
            value = parts[1].strip();
        }
    }

    IO.println(method);
    IO.println(path);
    IO.println(value);
}
