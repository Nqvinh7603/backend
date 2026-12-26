import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Map;
import java.util.TreeSet;
import java.util.concurrent.BrokenBarrierException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

public class Main {

    // ===== Phần cần viết: hai luồng có thể gọi add cùng lúc.
    static final class TrafficMeter {
        private final Map<Endpoint, Long> totals = new ConcurrentHashMap<>();

        void add(Endpoint endpoint, Response response) {
            totals.merge(endpoint, response.bytes(), Long::sum);
        }

        long total(Endpoint endpoint) {
            return totals.getOrDefault(endpoint, 0L);
        }
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Điểm hẹn của hai luồng trong lệnh "both": ai tới trước thì chờ người kia, tối đa WAIT_MS. Code có khoá đúng thì
    // luồng thứ hai không tới được; hết giờ, điểm hẹn mở luôn và lệnh chạy tiếp.
    static final long WAIT_MS = 200;
    static volatile CyclicBarrier meeting;

    static void meet() {
        CyclicBarrier current = meeting;
        if (current == null) return;
        try {
            current.await(WAIT_MS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (BrokenBarrierException | TimeoutException e) {
            // Đã có người chờ quá giờ: không hẹn nữa.
        }
    }

    record Endpoint(String name) {
        @Override
        public boolean equals(Object other) {
            meet();
            return other instanceof Endpoint endpoint && endpoint.name.equals(name);
        }

        @Override
        public int hashCode() {
            return 7;
        }
    }

    record Response(long size) {
        long bytes() {
            meet();
            return size;
        }
    }

    static void both(TrafficMeter meter, String first, String second) throws InterruptedException {
        meeting = new CyclicBarrier(2);
        Thread a = new Thread(() -> add(meter, first));
        Thread b = new Thread(() -> add(meter, second));
        a.start();
        b.start();
        a.join();
        b.join();
        meeting = null;
    }

    static void add(TrafficMeter meter, String pair) {
        String[] parts = pair.split("=");
        meter.add(new Endpoint(parts[0]), new Response(Long.parseLong(parts[1])));
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        TrafficMeter meter = new TrafficMeter();
        TreeSet<String> names = new TreeSet<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            for (int i = 1; i < p.length; i++) names.add(p[i].substring(0, p[i].indexOf('=')));
            if (p[0].equals("both")) both(meter, p[1], p[2]);
            else add(meter, p[1]);
        }
        StringBuilder out = new StringBuilder();
        for (String name : names) out.append(name).append(' ').append(meter.total(new Endpoint(name))).append('\n');
        System.out.print(out);
    }
}
