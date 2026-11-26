import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashSet;
import java.util.Set;

public class Main {

    static final class Money {
        private final BigDecimal amount;
        private final String currency;

        Money(BigDecimal amount, String currency) {
            // TODO: chuẩn hoá scale và loại tiền để 100.0 vnd == 100.00 VND
            this.amount = amount;
            this.currency = currency;
        }

        // TODO: equals và hashCode

        @Override
        public String toString() {
            return amount.toPlainString() + " " + currency;
        }
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Set<Money> distinct = new LinkedHashSet<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            distinct.add(new Money(new BigDecimal(parts[0]), parts[1]));
        }
        System.out.println(distinct.size());
        for (Money money : distinct) {
            System.out.println(money);
        }
    }
}
