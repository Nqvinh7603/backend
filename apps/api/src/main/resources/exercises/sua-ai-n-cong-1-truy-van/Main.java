import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

public class Main {

    record Customer(String id, String name) { }

    record Order(String id, String customerId, long amount) { }

    // ===== Phần cần sửa: các dòng báo cáo "mã đơn, tên khách, số tiền".
    static List<String> invoiceLines(OrderRepository orders, CustomerRepository customers) {
        List<String> lines = new ArrayList<>();
        for (Order order : orders.findAll()) {
            Customer customer = customers.findById(order.customerId()).orElseThrow();
            lines.add(order.id() + " " + customer.name() + " " + order.amount());
        }
        return lines;
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    static int queries = 0;

    static final class OrderRepository {
        private final Map<String, Order> rows = new TreeMap<>();

        List<Order> findAll() {
            queries++;
            return List.copyOf(rows.values());
        }
    }

    static final class CustomerRepository {
        private final Map<String, Customer> rows = new TreeMap<>();

        Optional<Customer> findById(String id) {
            queries++;
            return Optional.ofNullable(rows.get(id));
        }

        // Các khách có mã trong `ids`, theo mã tăng dần; mã không tồn tại thì bỏ qua.
        List<Customer> findAllById(Collection<String> ids) {
            queries++;
            return rows.values().stream().filter(c -> ids.contains(c.id())).toList();
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        OrderRepository orders = new OrderRepository();
        CustomerRepository customers = new CustomerRepository();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            if (p[0].equals("customer")) {
                customers.rows.put(p[1], new Customer(p[1], p[2]));
            } else {
                orders.rows.put(p[1], new Order(p[1], p[2], Long.parseLong(p[3])));
            }
        }
        StringBuilder out = new StringBuilder();
        for (String reportLine : invoiceLines(orders, customers)) {
            out.append(reportLine).append('\n');
        }
        out.append(queries <= 2 ? "query budget ok" : "query budget exceeded: " + queries).append('\n');
        System.out.print(out);
    }
}
