import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Main {

    record Order(String id, String customer, long amount) { }

    // Tổng tiền theo khách, sắp theo tên khách.
    static Map<String, Long> totals(List<Order> orders) {
        return orders.stream()
            // Sửa: hàm gộp (a, b) -> a chỉ để tránh lỗi Duplicate key, nó giữ đơn đầu và bỏ các đơn sau của cùng khách.
            // Tổng tiền thì phải cộng hai giá trị.
            .collect(Collectors.toMap(Order::customer, Order::amount, Long::sum, TreeMap::new));
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        List<Order> orders = in.lines()
            .filter(line -> !line.isBlank())
            .map(line -> line.strip().split("\\s+"))
            .map(p -> new Order(p[0], p[1], Long.parseLong(p[2])))
            .toList();
        StringBuilder out = new StringBuilder();
        totals(orders).forEach((customer, total) -> out.append(customer).append(' ').append(total).append('\n'));
        System.out.print(out);
    }
}
