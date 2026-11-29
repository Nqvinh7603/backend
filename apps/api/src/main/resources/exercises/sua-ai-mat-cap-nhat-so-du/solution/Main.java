import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {

    // ===== Phần cần sửa: nạp tiền vào ví.
    static final class Wallet {
        private final BalanceStore store;

        Wallet(BalanceStore store) {
            this.store = store;
        }

        // Sửa: read và write mỗi cái an toàn, nhưng đọc–cộng–ghi là ba bước rời nhau. Luồng khác đọc chen vào giữa thì
        // cả hai cùng thấy số dư cũ và lần ghi sau đè mất lần nạp trước. synchronized cho cả chuỗi chạy nguyên khối.
        synchronized void deposit(String id, long amount) {
            long current = store.read(id);
            store.write(id, current + amount);
        }
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Kho số dư thread-safe từng thao tác. Ở lệnh "race", lần đọc đầu (đã lấy số dư) chờ (tối đa WAIT_MS) xem có luồng thứ hai đọc
    // cùng lúc không; lần đọc thứ hai chờ lần đầu ghi xong. Cách ép thứ tự xen kẽ, không phụ thuộc may rủi.
    static final class BalanceStore {
        static final long WAIT_MS = 500;
        private final Map<String, Long> balances = new ConcurrentHashMap<>();
        volatile AtomicInteger reads;
        volatile CountDownLatch secondRead;
        volatile CountDownLatch firstWrote;

        long read(String id) {
            long balance = balances.getOrDefault(id, 0L);
            AtomicInteger counter = reads;
            if (counter != null) {
                int call = counter.incrementAndGet();
                if (call == 1) {
                    await(secondRead);
                } else if (call == 2) {
                    secondRead.countDown();
                    await(firstWrote);
                }
            }
            return balance;
        }

        void write(String id, long balance) {
            balances.put(id, balance);
            CountDownLatch wrote = firstWrote;
            if (wrote != null) {
                wrote.countDown();
            }
        }

        private static void await(CountDownLatch latch) {
            try {
                latch.await(WAIT_MS, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    // Hai luồng cùng nạp vào một ví: luồng B chỉ bắt đầu khi luồng A đã ở trong store.read.
    static void race(Wallet wallet, BalanceStore store, String id, long a, long b) throws InterruptedException {
        store.secondRead = new CountDownLatch(1);
        store.firstWrote = new CountDownLatch(1);
        store.reads = new AtomicInteger();
        Thread first = new Thread(() -> wallet.deposit(id, a));
        Thread second = new Thread(() -> wallet.deposit(id, b));
        first.start();
        while (store.reads.get() == 0 && first.isAlive()) {
            Thread.onSpinWait();
        }
        second.start();
        first.join();
        second.join();
        store.reads = null;
        store.secondRead = null;
        store.firstWrote = null;
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        BalanceStore store = new BalanceStore();
        for (String pair : in.readLine().strip().split("\\s+")) {
            String[] parts = pair.split("=");
            store.write(parts[0], Long.parseLong(parts[1]));
        }
        Wallet wallet = new Wallet(store);
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            switch (parts[0]) {
                case "deposit" -> wallet.deposit(parts[1], Long.parseLong(parts[2]));
                case "race" -> race(wallet, store, parts[1], Long.parseLong(parts[2]), Long.parseLong(parts[3]));
                case "balance" -> out.append(parts[1]).append(' ').append(store.read(parts[1])).append('\n');
                default -> { }
            }
        }
        System.out.print(out);
    }
}
