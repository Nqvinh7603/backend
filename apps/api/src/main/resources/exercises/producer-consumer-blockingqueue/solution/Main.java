import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class Main {

    record Order(long amount) { }

    record Report(int done, int failed, long total) { }

    interface Handler {
        // Trả về số tiền đã thu; ném RuntimeException khi đơn lỗi.
        long handle(Order order);
    }

    // ===== Phần cần viết.
    private static final Order POISON = new Order(0);

    static Report run(List<Iterator<Order>> sources, int consumers, int capacity, Handler handler)
            throws InterruptedException {
        BlockingQueue<Order> queue = new ArrayBlockingQueue<>(capacity);
        AtomicInteger done = new AtomicInteger();
        AtomicInteger failed = new AtomicInteger();
        LongAdder total = new LongAdder();

        List<Thread> producers = new ArrayList<>();
        for (Iterator<Order> source : sources) {
            producers.add(Thread.ofPlatform().start(() -> {
                try {
                    while (source.hasNext()) queue.put(source.next());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }));
        }
        List<Thread> workers = new ArrayList<>();
        for (int i = 0; i < consumers; i++) {
            workers.add(Thread.ofPlatform().start(() -> {
                try {
                    for (Order order = queue.take(); order != POISON; order = queue.take()) {
                        try {
                            total.add(handler.handle(order));
                            done.incrementAndGet();
                        } catch (RuntimeException e) {
                            failed.incrementAndGet();
                        }
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }));
        }
        for (Thread producer : producers) producer.join();
        for (int i = 0; i < consumers; i++) queue.put(POISON);
        for (Thread worker : workers) worker.join();
        return new Report(done.get(), failed.get(), total.sum());
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Các lần gọi handle đầu tiên chờ nhau cho tới khi đủ worker cùng ở trong handle, rồi cùng chờ thêm GATE_MS: trong
    // lúc đó producer đẩy đơn tới khi hàng đợi đầy (hoặc phình ra quá mức nếu hàng đợi không có giới hạn).
    static final class Probe implements Handler {
        static final long GATE_MS = 200;
        final AtomicInteger taken = new AtomicInteger();
        final AtomicInteger entered = new AtomicInteger();
        final AtomicBoolean isShort = new AtomicBoolean();
        final AtomicBoolean isOver = new AtomicBoolean();
        final CountDownLatch over = new CountDownLatch(1);
        final CountDownLatch everyone;
        final int limit;

        Probe(int consumers, int orders, int limit) {
            this.everyone = new CountDownLatch(Math.min(consumers, orders));
            this.limit = limit;
        }

        Iterator<Order> source(List<Order> orders) {
            Iterator<Order> inner = orders.iterator();
            return new Iterator<>() {
                @Override
                public boolean hasNext() {
                    return inner.hasNext();
                }

                @Override
                public Order next() {
                    Order order = inner.next();
                    // Đọc entered sau taken: entered chỉ tăng, nên hiệu này không bao giờ bị tính dư.
                    int count = taken.incrementAndGet();
                    if (count - entered.get() > limit) {
                        isOver.set(true);
                        over.countDown();
                    }
                    return order;
                }
            };
        }

        @Override
        public long handle(Order order) {
            entered.incrementAndGet();
            everyone.countDown();
            try {
                if (!isShort.get() && !everyone.await(1500, TimeUnit.MILLISECONDS)) isShort.set(true);
                if (!gateDone.get()) {
                    over.await(GATE_MS, TimeUnit.MILLISECONDS);
                    gateDone.set(true);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            if (order.amount() < 0) throw new IllegalStateException("payment declined");
            return order.amount();
        }

        final AtomicBoolean gateDone = new AtomicBoolean();
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String[] head = in.readLine().strip().split("\\s+");
        int consumers = Integer.parseInt(head[0]);
        int capacity = Integer.parseInt(head[1]);
        List<List<Order>> lists = new ArrayList<>();
        int count = 0;
        String line;
        while ((line = in.readLine()) != null) {
            List<Order> orders = new ArrayList<>();
            for (String amount : line.strip().split("\\s+")) {
                if (!amount.isEmpty()) orders.add(new Order(Long.parseLong(amount)));
            }
            lists.add(orders);
            count += orders.size();
        }
        Probe probe = new Probe(consumers, count, capacity + lists.size() + consumers);
        List<Iterator<Order>> sources = new ArrayList<>();
        for (List<Order> orders : lists) sources.add(probe.source(orders));
        Report report = run(sources, consumers, capacity, probe);
        System.out.println("done " + report.done());
        System.out.println("failed " + report.failed());
        System.out.println("total " + report.total());
        System.out.println("consumers " + (probe.isShort.get() ? "missing" : "ok"));
        System.out.println("backlog " + (probe.isOver.get() ? "too big" : "ok"));
    }
}
