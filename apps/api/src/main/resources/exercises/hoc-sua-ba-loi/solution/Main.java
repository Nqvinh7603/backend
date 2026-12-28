void main() {
    int n = Integer.parseInt(IO.readln());
    String[] groups = new String[n];
    int[] amounts = new int[n];
    // Sửa 1: i < n. Mảng n ô có chỉ số từ 0 đến n - 1.
    for (int i = 0; i < n; i++) {
        groups[i] = IO.readln();
        amounts[i] = Integer.parseInt(IO.readln());
    }
    String wanted = IO.readln();

    int total = 0;
    int part = 0;
    for (int i = 0; i < n; i++) {
        total = total + amounts[i];
        // Sửa 2: so nội dung hai chuỗi bằng equals.
        if (groups[i].equals(wanted)) {
            part = part + amounts[i];
        }
    }
    // Sửa 3: nhân trước rồi chia, để phép chia số nguyên không ra 0.
    int percent = part * 100 / total;

    IO.println(total);
    IO.println(part);
    IO.println(percent);
}
