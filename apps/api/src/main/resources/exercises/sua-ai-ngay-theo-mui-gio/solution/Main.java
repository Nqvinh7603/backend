import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.TreeMap;

public class Main {

    // Ngày chốt doanh thu của một giao dịch.
    static LocalDate businessDate(Instant at) {
        // Sửa: Instant không có ngày, ngày phụ thuộc múi giờ. Tính theo UTC thì giao dịch từ 17:00 UTC (00:00 giờ Việt
        // Nam) bị tính vào hôm trước. Lấy ngày theo múi giờ nghiệp vụ.
        return LocalDate.ofInstant(at, ZoneId.of("Asia/Ho_Chi_Minh"));
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Map<LocalDate, long[]> days = new TreeMap<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            LocalDate date = businessDate(Instant.parse(parts[0]));
            long[] day = days.computeIfAbsent(date, d -> new long[2]);
            day[0] += Long.parseLong(parts[1]);
            day[1]++;
        }
        StringBuilder out = new StringBuilder();
        for (Map.Entry<LocalDate, long[]> entry : days.entrySet()) {
            out.append(entry.getKey()).append(" total=").append(entry.getValue()[0])
                .append(" count=").append(entry.getValue()[1]).append('\n');
        }
        System.out.print(out);
    }
}
