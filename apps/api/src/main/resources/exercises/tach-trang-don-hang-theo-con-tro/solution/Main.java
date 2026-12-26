import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

public class Main {

    record Order(long createdAt, long id) { }

    record Cursor(long createdAt, long id) { }

    // next = null khi sau trang này không còn đơn nào.
    record Page(List<Order> items, Cursor next) { }

    // orders đã sắp theo createdAt giảm dần, rồi id giảm dần. cursor = null là trang đầu.
    static Page page(List<Order> orders, Cursor cursor, int size) {
        List<Order> found = orders.stream()
            .filter(order -> cursor == null || isAfter(order, cursor))
            .limit(size + 1)
            .toList();
        if (found.size() <= size) return new Page(found, null);
        List<Order> items = found.subList(0, size);
        Order last = items.getLast();
        return new Page(items, new Cursor(last.createdAt(), last.id()));
    }

    static boolean isAfter(Order order, Cursor cursor) {
        if (order.createdAt() != cursor.createdAt()) return order.createdAt() < cursor.createdAt();
        return order.id() < cursor.id();
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String[] head = in.readLine().strip().split("\\s+");
        int n = Integer.parseInt(head[0]);
        int size = Integer.parseInt(head[1]);
        List<Order> orders = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            String[] p = in.readLine().strip().split("\\s+");
            orders.add(new Order(Long.parseLong(p[0]), Long.parseLong(p[1])));
        }
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            Cursor cursor = p[0].equals("first") ? null : new Cursor(Long.parseLong(p[1]), Long.parseLong(p[2]));
            Page page = page(List.copyOf(orders), cursor, size);
            if (page.items().isEmpty()) out.append("empty ");
            for (Order order : page.items()) out.append(order.id()).append(' ');
            Cursor next = page.next();
            out.append(next == null ? "| end" : "| next " + next.createdAt() + " " + next.id()).append('\n');
        }
        System.out.print(out);
    }
}
