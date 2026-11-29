import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    // ===== Phần cần sửa: tìm bản build lỗi đầu tiên trong 1..n bằng tìm kiếm nhị phân.
    static int firstBad(int n, BuildChecker checker) {
        int lo = 1;
        int hi = n;
        while (lo < hi) {
            // Sửa: lo + hi tràn int khi khoảng tìm lớn (lo ~ 10^9, hi = 2.10^9), mid thành số âm. Lấy hiệu trước rồi mới
            // cộng vào lo thì không bao giờ vượt hi.
            int mid = lo + (hi - lo) / 2;
            if (checker.isBad(mid)) {
                hi = mid;
            } else {
                lo = mid + 1;
            }
        }
        return lo;
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    // Trả lời "bản build này lỗi không", đếm số lần kiểm và từ chối số build không tồn tại.
    static final class BuildChecker {
        static final int MAX_CHECKS = 40;
        private final int n;
        private final int firstBad;
        private int checks;

        BuildChecker(int n, int firstBad) {
            this.n = n;
            this.firstBad = firstBad;
        }

        boolean isBad(int build) {
            if (build < 1 || build > n) {
                throw new IllegalArgumentException("no such build: " + build);
            }
            if (++checks > MAX_CHECKS) {
                throw new IllegalStateException("more than " + MAX_CHECKS + " checks");
            }
            return build >= firstBad;
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            int n = Integer.parseInt(parts[0]);
            int bad = Integer.parseInt(parts[1]);
            out.append("first bad ").append(firstBad(n, new BuildChecker(n, bad))).append('\n');
        }
        System.out.print(out);
    }
}
