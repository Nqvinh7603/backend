import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;

public class Main {

    // Giới hạn mỗi user `limit` request trong `window` giây, cửa sổ trượt theo từng request.
    static final class SlidingWindowLimiter {
        private final int limit;
        private final long window;
        private final Map<String, Deque<Long>> allowed = new HashMap<>();

        SlidingWindowLimiter(int limit, long window) {
            this.limit = limit;
            this.window = window;
        }

        boolean tryAcquire(String user, long t) {
            Deque<Long> q = allowed.computeIfAbsent(user, u -> new ArrayDeque<>());
            // Bỏ các request đã ra khỏi cửa sổ (t - window, t].
            // Sửa: request lúc đúng t - window đã nằm ngoài cửa sổ, "<" giữ nó lại và chặn oan user ở mép cửa sổ.
            while (!q.isEmpty() && q.peekFirst() <= t - window) {
                q.pollFirst();
            }
            if (q.size() >= limit) {
                return false;
            }
            q.addLast(t);
            return true;
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String[] head = in.readLine().strip().split("\\s+");
        SlidingWindowLimiter limiter = new SlidingWindowLimiter(Integer.parseInt(head[0]), Long.parseLong(head[1]));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            long t = Long.parseLong(parts[0]);
            boolean ok = limiter.tryAcquire(parts[1], t);
            out.append(t).append(' ').append(parts[1]).append(ok ? " ALLOW" : " DENY").append('\n');
        }
        System.out.print(out);
    }
}
