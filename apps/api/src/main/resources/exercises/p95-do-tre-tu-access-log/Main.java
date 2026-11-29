import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class Main {

    // Đường dẫn đã chuẩn hoá: bỏ query string, đoạn toàn chữ số thành {id}.
    static String normalize(String path) {
        // TODO
        return path;
    }

    // Phân vị p (1..100) theo nearest-rank của danh sách đã sắp tăng dần, không rỗng.
    static int percentile(List<Integer> sorted, int p) {
        // TODO
        return 0;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Map<String, List<Integer>> latencies = new TreeMap<>();
        Map<String, Integer> errors = new TreeMap<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            String endpoint = p[0] + " " + normalize(p[1]);
            latencies.computeIfAbsent(endpoint, e -> new ArrayList<>()).add(Integer.parseInt(p[3]));
            errors.merge(endpoint, Integer.parseInt(p[2]) >= 500 ? 1 : 0, Integer::sum);
        }
        StringBuilder out = new StringBuilder();
        for (Map.Entry<String, List<Integer>> entry : latencies.entrySet()) {
            List<Integer> sorted = entry.getValue();
            Collections.sort(sorted);
            out.append(entry.getKey())
                .append(" count=").append(sorted.size())
                .append(" p50=").append(percentile(sorted, 50))
                .append(" p95=").append(percentile(sorted, 95))
                .append(" p99=").append(percentile(sorted, 99))
                .append(" errors=").append(errors.get(entry.getKey()))
                .append('\n');
        }
        System.out.print(out);
    }
}
