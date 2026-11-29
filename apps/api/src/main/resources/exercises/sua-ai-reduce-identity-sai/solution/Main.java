import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Arrays;
import java.util.List;

public class Main {

    // Dòng tiền ròng lớn nhất trong các ngày; "none" nếu không có ngày nào.
    static String bestDay(List<Long> days) {
        if (days.isEmpty()) {
            return "none";
        }
        // Sửa: 0 không phải phần tử đơn vị của max (max(0, x) != x khi x < 0), nên tài khoản toàn ngày âm ra 0. Dùng
        // max của stream: không cần giá trị khởi đầu.
        long best = days.stream().max(Long::compare).orElseThrow();
        return Long.toString(best);
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            List<Long> days = Arrays.stream(parts, 1, parts.length).map(Long::parseLong).toList();
            out.append(parts[0]).append(" best=").append(bestDay(days)).append('\n');
        }
        System.out.print(out);
    }
}
