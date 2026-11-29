import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;

public class Main {

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        // Sửa: 0.29 hay 1.13 không biểu diễn chính xác bằng double, 0.29 * 100 = 28.999999999999996 và ép (long) cắt
        // thành 28. Tính tiền bằng BigDecimal đọc thẳng từ chuỗi thì không mất cent nào.
        BigDecimal total = BigDecimal.ZERO;
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            BigDecimal price = new BigDecimal(parts[0]);
            int qty = Integer.parseInt(parts[1]);
            total = total.add(price.multiply(BigDecimal.valueOf(qty)));
        }
        System.out.println("total " + total.setScale(2).toPlainString());
    }
}
