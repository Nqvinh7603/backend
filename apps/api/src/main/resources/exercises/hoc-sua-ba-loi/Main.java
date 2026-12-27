// Code này có 3 lỗi. Chạy thử, đọc lỗi, rồi sửa từng lỗi một.
void main() {
    int n = Integer.parseInt(IO.readln());
    String[] groups = new String[n];
    int[] amounts = new int[n];
    for (int i = 0; i <= n; i++) {
        groups[i] = IO.readln();
        amounts[i] = Integer.parseInt(IO.readln());
    }
    String wanted = IO.readln();

    int total = 0;
    int part = 0;
    for (int i = 0; i < n; i++) {
        total = total + amounts[i];
        if (groups[i] == wanted) {
            part = part + amounts[i];
        }
    }
    int percent = part / total * 100;

    IO.println(total);
    IO.println(part);
    IO.println(percent);
}
