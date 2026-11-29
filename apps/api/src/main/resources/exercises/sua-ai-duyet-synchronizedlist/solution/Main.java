import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class Main {

    // ===== Phần cần sửa: nhật ký kiểm toán, ghi và xuất từ nhiều luồng.
    static final class AuditLog {
        private final List<String> events = Collections.synchronizedList(new ArrayList<>());

        void record(String event) {
            events.add(event);
        }

        int size() {
            return events.size();
        }

        void exportTo(Sink sink) {
            // Sửa: synchronizedList chỉ khoá từng lời gọi; vòng for-each dùng Iterator qua nhiều lời gọi nên phải tự giữ
            // khoá của danh sách khi duyệt (Javadoc yêu cầu). Không khoá thì luồng ghi chen vào và next() ném
            // ConcurrentModificationException.
            synchronized (events) {
                for (String event : events) {
                    sink.write(event);
                }
            }
        }
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Nơi nhận bản xuất. Ở lệnh "export-during", lần ghi đầu tiên báo cho luồng ghi bắt đầu rồi chờ (tối đa WAIT_MS)
    // luồng đó ghi xong: cách ép thứ tự xen kẽ, không phụ thuộc may rủi.
    static final class Sink {
        static final long WAIT_MS = 500;
        final List<String> written = new ArrayList<>();
        final CountDownLatch firstWritten;
        final CountDownLatch recorderDone;

        Sink(CountDownLatch firstWritten, CountDownLatch recorderDone) {
            this.firstWritten = firstWritten;
            this.recorderDone = recorderDone;
        }

        void write(String event) {
            written.add(event);
            if (written.size() == 1 && firstWritten != null) {
                firstWritten.countDown();
                try {
                    recorderDone.await(WAIT_MS, TimeUnit.MILLISECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
        }
    }

    // Luồng A xuất nhật ký; luồng B chỉ bắt đầu ghi khi A đã ghi sự kiện đầu tiên ra Sink.
    static String exportDuring(AuditLog log, List<String> newEvents) throws InterruptedException {
        CountDownLatch firstWritten = new CountDownLatch(1);
        CountDownLatch recorderDone = new CountDownLatch(1);
        Sink sink = new Sink(firstWritten, recorderDone);
        Throwable[] failure = new Throwable[1];
        Thread exporter = new Thread(() -> {
            try {
                log.exportTo(sink);
            } catch (RuntimeException e) {
                failure[0] = e;
            }
        });
        Thread recorder = new Thread(() -> {
            newEvents.forEach(log::record);
            recorderDone.countDown();
        });
        exporter.start();
        while (!firstWritten.await(5, TimeUnit.MILLISECONDS) && exporter.isAlive()) {
            Thread.onSpinWait();
        }
        recorder.start();
        exporter.join();
        recorder.join();
        return failure[0] != null ? "export failed: " + failure[0].getClass().getSimpleName() : format(sink);
    }

    static String format(Sink sink) {
        return "export " + String.join(" ", sink.written);
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        AuditLog log = new AuditLog();
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            switch (parts[0]) {
                case "record" -> log.record(parts[1]);
                case "export" -> {
                    Sink sink = new Sink(null, null);
                    log.exportTo(sink);
                    out.append(format(sink)).append('\n');
                }
                case "export-during" -> out.append(exportDuring(log, List.of(parts).subList(1, parts.length))).append('\n');
                case "size" -> out.append("size ").append(log.size()).append('\n');
                default -> { }
            }
        }
        System.out.print(out);
    }
}
