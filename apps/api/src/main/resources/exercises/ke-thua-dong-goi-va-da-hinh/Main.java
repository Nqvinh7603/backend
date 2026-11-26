import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;

public class Main {

    interface FeePolicy {
        BigDecimal feeFor(BigDecimal amount);
    }

    // TODO: FlatFee, PercentFee, NoFee

    enum Tier {
        STANDARD, PREMIUM, VIP;
        // TODO: mỗi hạng mang một FeePolicy
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        BigDecimal collected = BigDecimal.ZERO.setScale(2);
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            // TODO: đọc "TIER amount", tính phí, in "TIER amount fee total"
        }
        System.out.println("FEE " + collected.toPlainString());
    }
}
