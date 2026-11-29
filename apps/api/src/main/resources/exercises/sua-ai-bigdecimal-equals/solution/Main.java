import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;

public class Main {

    // Đối soát một hoá đơn: số phải trả (due) với số khách đã trả (paid).
    static String reconcile(BigDecimal due, BigDecimal paid) {
        // Sửa: BigDecimal.equals so cả giá trị lẫn scale (100.0 khác 100.00). So tiền thì dùng compareTo.
        if (paid.compareTo(due) == 0) {
            return "MATCH";
        }
        if (paid.compareTo(due) < 0) {
            return "UNDERPAID " + money(due.subtract(paid));
        }
        return "OVERPAID " + money(paid.subtract(due));
    }

    static String money(BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        int total = 0;
        int matched = 0;
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            String result = reconcile(new BigDecimal(parts[1]), new BigDecimal(parts[2]));
            total++;
            if (result.equals("MATCH")) matched++;
            out.append(parts[0]).append(' ').append(result).append('\n');
        }
        out.append("matched ").append(matched).append('/').append(total).append('\n');
        System.out.print(out);
    }
}
