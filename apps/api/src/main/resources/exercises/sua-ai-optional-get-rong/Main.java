import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public class Main {

    record Customer(String id, String name) { }

    static final List<Customer> customers = new ArrayList<>();

    static Optional<Customer> findCustomer(String id) {
        return customers.stream().filter(c -> c.id().equals(id)).findFirst();
    }

    // Tên người nhận cho email nhắc hoá đơn.
    static String recipient(String customerId) {
        return findCustomer(customerId).get().name();
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            if (parts[0].equals("customer")) {
                customers.add(new Customer(parts[1], parts[2]));
            } else {
                out.append(parts[1]).append(' ').append(recipient(parts[2])).append('\n');
            }
        }
        System.out.print(out);
    }
}
