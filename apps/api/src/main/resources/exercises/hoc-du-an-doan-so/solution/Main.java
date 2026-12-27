String hint(int secret, int guess) {
    if (guess < secret) {
        return "Thấp quá";
    }
    return "Cao quá";
}

void main() {
    int secret = Integer.parseInt(IO.readln());
    int turns = 0; // số lượt đã dùng
    boolean won = false;

    while (turns < 7) {
        int guess = Integer.parseInt(IO.readln());
        if (guess < 1 || guess > 100) {
            IO.println("Chỉ đoán từ 1 đến 100");
        } else {
            // Số hợp lệ mới tính là một lượt.
            turns++;
            if (guess == secret) {
                IO.println("Đúng rồi, " + turns + " lượt");
                won = true;
                break;
            }
            IO.println(hint(secret, guess));
        }
    }

    if (!won) {
        IO.println("Hết lượt, số cần tìm là " + secret);
    }
}
