import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.StringTokenizer;

public class Main {

    // Chỉ số (từ 0) của dòng đầu tiên có thời gian >= t, hoặc log.size() nếu không có.
    static int firstAtOrAfter(LogFile log, long t) {
        int lo = 0;
        int hi = log.size();
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (log.timeAt(mid) < t) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    static final class LogFile {
        private final long[] times;
        private int reads;

        LogFile(long[] times) {
            this.times = times;
        }

        int size() {
            return times.length;
        }

        long timeAt(int index) {
            reads++;
            return times[index];
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer head = new StringTokenizer(in.readLine());
        long[] times = new long[Integer.parseInt(head.nextToken())];
        int queries = Integer.parseInt(head.nextToken());
        StringTokenizer row = new StringTokenizer(in.readLine());
        for (int i = 0; i < times.length; i++) times[i] = Long.parseLong(row.nextToken());
        LogFile log = new LogFile(times);
        StringBuilder out = new StringBuilder();
        for (int q = 0; q < queries; q++) {
            long t = Long.parseLong(in.readLine().strip());
            log.reads = 0;
            int at = firstAtOrAfter(log, t);
            if (log.reads > 40) out.append("too many reads\n");
            else if (at >= times.length) out.append("none\n");
            else out.append(at + 1).append(' ').append(times[at]).append('\n');
        }
        System.out.print(out);
    }
}
