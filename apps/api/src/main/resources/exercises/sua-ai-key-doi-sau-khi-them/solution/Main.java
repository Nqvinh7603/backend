import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

public class Main {

    static final class Customer {
        private final String id;
        private String phone;

        Customer(String id, String phone) {
            this.id = id;
            this.phone = phone;
        }

        void changePhone(String phone) {
            this.phone = phone;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Customer other)) return false;
            // Sửa: phone đổi được, nên hashCode tính trên phone đổi theo và HashSet tìm phần tử ở sai ô. Khách được
            // nhận diện bằng id cố định: equals và hashCode chỉ dùng id.
            return id.equals(other.id);
        }

        @Override
        public int hashCode() {
            return id.hashCode();
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Map<String, Customer> customers = new HashMap<>();
        Set<Customer> vips = new HashSet<>();
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            switch (parts[0]) {
                case "customer" -> customers.put(parts[1], new Customer(parts[1], parts[2]));
                case "phone" -> customers.get(parts[1]).changePhone(parts[2]);
                case "vip" -> vips.add(customers.get(parts[1]));
                case "check" -> out.append(parts[1])
                    .append(vips.contains(customers.get(parts[1])) ? " vip" : " regular").append('\n');
                case "count" -> out.append("vips ").append(vips.size()).append('\n');
                default -> { }
            }
        }
        System.out.print(out);
    }
}
