import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

public class Main {

    record Order(String id, String category, String status, long amount) { }

    // Doanh thu đơn PAID theo danh mục: tổng giảm dần, bằng nhau thì theo tên tăng dần.
    static List<Map.Entry<String, Long>> revenueByCategory(List<Order> orders) {
        Map<String, Long> totals = orders.stream()
            .filter(order -> order.status().equals("PAID"))
            .collect(Collectors.groupingBy(Order::category, Collectors.summingLong(Order::amount)));
        Comparator<Map.Entry<String, Long>> byTotal = Map.Entry.comparingByValue();
        return totals.entrySet().stream()
            .sorted(byTotal.reversed().thenComparing(Map.Entry.comparingByKey()))
            .toList();
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        List<Order> orders = new ArrayList<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            orders.add(new Order(p[0], p[1], p[2], Long.parseLong(p[3])));
        }
        List<Map.Entry<String, Long>> rows = revenueByCategory(orders);
        StringBuilder out = new StringBuilder();
        if (rows.isEmpty()) out.append("empty\n");
        for (Map.Entry<String, Long> row : rows) {
            out.append(row.getKey()).append(' ').append(row.getValue()).append('\n');
        }
        System.out.print(out);
    }
}
