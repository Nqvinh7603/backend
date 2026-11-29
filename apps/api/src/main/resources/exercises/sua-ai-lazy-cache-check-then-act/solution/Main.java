import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {

    // ===== Phần cần sửa: cache tỷ giá, nạp lười từ nguồn chậm (gọi nguồn tốn tiền, mỗi loại tiền chỉ nên gọi một lần).
    static final class RateCache {
        private final Map<String, Long> rates = new ConcurrentHashMap<>();
        private final RateSource source;

        RateCache(RateSource source) {
            this.source = source;
        }

        // Sửa: "kiểm rồi mới làm" (containsKey rồi put) là hai bước rời nhau; luồng khác chen vào giữa và cũng gọi
        // nguồn. ConcurrentHashMap là thread-safe từng thao tác, không phải cả chuỗi thao tác. computeIfAbsent làm
        // hai bước đó nguyên tử cho từng khoá: luồng thứ hai chờ luồng đầu nạp xong rồi dùng luôn giá trị.
        long get(String currency) {
            return rates.computeIfAbsent(currency, source::load);
        }
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Nguồn tỷ giá: đếm số lần bị gọi. Ở lệnh "race", lần gọi đầu tiên chờ (tối đa WAIT_MS) xem có luồng thứ hai
    // cũng gọi nguồn cho cùng loại tiền không: cách ép đúng thứ tự xen kẽ gây lỗi, không phụ thuộc may rủi.
    static final class RateSource {
        static final long WAIT_MS = 1000;
        final Map<String, Long> table;
        final Map<String, AtomicInteger> loads = new ConcurrentHashMap<>();
        volatile CountDownLatch firstInside;
        volatile CountDownLatch secondInside;

        RateSource(Map<String, Long> table) {
            this.table = table;
        }

        long load(String currency) {
            int call = loads.computeIfAbsent(currency, key -> new AtomicInteger()).incrementAndGet();
            CountDownLatch first = firstInside;
            CountDownLatch second = secondInside;
            if (first != null && second != null) {
                if (call == 1) {
                    first.countDown();
                    try {
                        second.await(WAIT_MS, TimeUnit.MILLISECONDS);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                } else {
                    second.countDown();
                }
            }
            return table.get(currency);
        }
    }

    // Hai luồng cùng hỏi một loại tiền chưa có trong cache: luồng B chỉ bắt đầu khi luồng A đã ở trong source.load.
    static long[] race(RateCache cache, RateSource source, String currency) throws InterruptedException {
        long[] seen = new long[2];
        source.firstInside = new CountDownLatch(1);
        source.secondInside = new CountDownLatch(1);
        Thread a = new Thread(() -> seen[0] = cache.get(currency));
        Thread b = new Thread(() -> seen[1] = cache.get(currency));
        a.start();
        // Chờ A vào tới source.load; A xong mà không gọi nguồn (đã có trong cache) thì cũng cho B chạy.
        while (!source.firstInside.await(5, TimeUnit.MILLISECONDS) && a.isAlive()) {
            Thread.onSpinWait();
        }
        b.start();
        a.join();
        b.join();
        source.firstInside = null;
        source.secondInside = null;
        return seen;
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Map<String, Long> table = new TreeMap<>();
        for (String pair : in.readLine().trim().split("\\s+")) {
            String[] parts = pair.split("=");
            table.put(parts[0], Long.parseLong(parts[1]));
        }
        RateSource source = new RateSource(table);
        RateCache cache = new RateCache(source);
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            if (parts[0].equals("get")) {
                out.append(parts[1]).append(' ').append(cache.get(parts[1])).append('\n');
            } else {
                long[] seen = race(cache, source, parts[1]);
                out.append(parts[1]).append(' ').append(seen[0]).append(' ').append(seen[1]).append('\n');
            }
        }
        for (Map.Entry<String, AtomicInteger> entry : new TreeMap<>(source.loads).entrySet()) {
            out.append("loads ").append(entry.getKey()).append('=').append(entry.getValue().get()).append('\n');
        }
        System.out.print(out);
    }
}
