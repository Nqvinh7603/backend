import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        double total = 0;
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            double price = Double.parseDouble(parts[0]);
            int qty = Integer.parseInt(parts[1]);
            total += price * qty;
        }
        // Đổi về cent để in đúng hai chữ số thập phân.
        long cents = (long) (total * 100);
        System.out.printf("total %d.%02d%n", cents / 100, cents % 100);
    }
}
