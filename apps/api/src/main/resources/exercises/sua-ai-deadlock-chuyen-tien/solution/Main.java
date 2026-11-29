import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.lang.management.ManagementFactory;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class Main {

    // ===== Phần cần sửa: chuyển tiền giữa hai tài khoản.
    static final class Bank {
        boolean transfer(Account from, Account to, long amount) {
            // Sửa: khoá from rồi to thì A→B và B→A lấy khoá theo hai thứ tự ngược nhau, mỗi luồng giữ một khoá và chờ
            // khoá kia mãi mãi. Mọi luồng phải khoá theo cùng một thứ tự toàn cục: theo id.
            Account first = from.id.compareTo(to.id) < 0 ? from : to;
            Account second = first == from ? to : from;
            synchronized (first) {
                synchronized (second) {
                    if (!from.tryDebit(amount)) {
                        return false;
                    }
                    to.credit(amount);
                    return true;
                }
            }
        }
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Tài khoản. Ở lệnh "race", lần trừ tiền đầu tiên chờ (tối đa WAIT_MS) luồng thứ hai cũng tới bước trừ tiền:
    // cách ép thứ tự xen kẽ, không phụ thuộc may rủi.
    static final class Account {
        static final long WAIT_MS = 500;
        static volatile CountDownLatch bothDebiting;
        final String id;
        private long balance;

        Account(String id, long balance) {
            this.id = id;
            this.balance = balance;
        }

        boolean tryDebit(long amount) {
            CountDownLatch meet = bothDebiting;
            if (meet != null) {
                meet.countDown();
                try {
                    meet.await(WAIT_MS, TimeUnit.MILLISECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            if (balance < amount) {
                return false;
            }
            balance -= amount;
            return true;
        }

        void credit(long amount) {
            balance += amount;
        }

        long balance() {
            synchronized (this) {
                return balance;
            }
        }
    }

    // Hai lệnh chuyển ngược chiều chạy cùng lúc; trả null nếu hai luồng kẹt nhau (deadlock).
    static String race(Bank bank, Account x, Account y, long m1, long m2) throws InterruptedException {
        Account.bothDebiting = new CountDownLatch(2);
        boolean[] results = new boolean[2];
        Thread first = new Thread(() -> results[0] = bank.transfer(x, y, m1));
        Thread second = new Thread(() -> results[1] = bank.transfer(y, x, m2));
        first.setDaemon(true);
        second.setDaemon(true);
        first.start();
        while (Account.bothDebiting.getCount() == 2 && first.isAlive()) {
            Thread.onSpinWait();
        }
        second.start();
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(3);
        while (first.isAlive() || second.isAlive()) {
            if (ManagementFactory.getThreadMXBean().findDeadlockedThreads() != null || System.nanoTime() > deadline) {
                return null;
            }
            first.join(10);
            second.join(10);
        }
        Account.bothDebiting = null;
        return "race " + (results[0] ? "ok" : "rejected") + ' ' + (results[1] ? "ok" : "rejected");
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Map<String, Account> accounts = new HashMap<>();
        for (String pair : in.readLine().strip().split("\\s+")) {
            String[] parts = pair.split("=");
            accounts.put(parts[0], new Account(parts[0], Long.parseLong(parts[1])));
        }
        Bank bank = new Bank();
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            switch (p[0]) {
                case "transfer" -> out.append(bank.transfer(accounts.get(p[1]), accounts.get(p[2]), Long.parseLong(p[3]))
                    ? "ok" : "rejected").append('\n');
                case "race" -> {
                    String result = race(bank, accounts.get(p[1]), accounts.get(p[2]), Long.parseLong(p[3]),
                        Long.parseLong(p[4]));
                    if (result == null) {
                        out.append("deadlock\n");
                        System.out.print(out);
                        return;
                    }
                    out.append(result).append('\n');
                }
                case "balance" -> out.append(p[1]).append(' ').append(accounts.get(p[1]).balance()).append('\n');
                default -> { }
            }
        }
        System.out.print(out);
    }
}
