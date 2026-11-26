import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

public class Main {

    record Money(BigDecimal amount, String currency) {
        Money {
            amount = amount.setScale(2, RoundingMode.HALF_UP);
            currency = currency.toUpperCase(Locale.ROOT);
        }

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
