class Wallet {
    private int balance = 0;

    // Nạp tiền: đã viết sẵn, bạn xem làm mẫu.
    public boolean deposit(int amount) {
        if (amount <= 0) {
            return false;
        }
        balance = balance + amount;
        return true;
    }

    // Rút tiền: true nếu rút được, false nếu từ chối.
    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > 5000000 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }

    public int getBalance() {
        return balance;
    }
}

// Phần dưới đọc từng lệnh rồi gọi ví. Bạn không cần sửa.
void main() {
    Wallet wallet = new Wallet();
    int count = Integer.parseInt(IO.readln());
    for (int i = 0; i < count; i++) {
        String command = IO.readln();
        int amount = Integer.parseInt(IO.readln());
        boolean isDone;
        if (command.equals("NAP")) {
            isDone = wallet.deposit(amount);
        } else {
            isDone = wallet.withdraw(amount);
        }
        if (isDone) {
            IO.println(command + " " + amount + ": xong");
        } else {
            IO.println(command + " " + amount + ": từ chối");
        }
    }
    IO.println("Số dư: " + wallet.getBalance());
}
