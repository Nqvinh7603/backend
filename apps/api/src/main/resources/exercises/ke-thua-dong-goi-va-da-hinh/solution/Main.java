import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;

public class Main {

    interface FeePolicy {
        BigDecimal feeFor(BigDecimal amount);
    }

    record FlatFee(BigDecimal fee) implements FeePolicy {
        public BigDecimal feeFor(BigDecimal amount) { return fee; }
    }

    record PercentFee(BigDecimal rate) implements FeePolicy {
        public BigDecimal feeFor(BigDecimal amount) { return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP); }
    }

    record NoFee() implements FeePolicy {
        public BigDecimal feeFor(BigDecimal amount) { return BigDecimal.ZERO; }
    }

    enum Tier {
        STANDARD(new FlatFee(new BigDecimal("1100"))), PREMIUM(new PercentFee(new BigDecimal("0.005"))), VIP(new NoFee());

        final FeePolicy policy;

        Tier(FeePolicy policy) { this.policy = policy; }
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        BigDecimal collected = BigDecimal.ZERO.setScale(2);
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            Tier tier;
            BigDecimal amount;
            try {
                tier = Tier.valueOf(parts[0]);
                amount = new BigDecimal(parts[1]).setScale(2, RoundingMode.HALF_UP);
            } catch (RuntimeException e) {
                out.append("REJECTED ").append(line).append('\n');
                continue;
            }
            if (parts.length != 2 || amount.signum() <= 0) {
                out.append("REJECTED ").append(line).append('\n');
                continue;
            }
            BigDecimal fee = tier.policy.feeFor(amount).setScale(2, RoundingMode.HALF_UP);
            collected = collected.add(fee);
            out.append(tier).append(' ').append(amount.toPlainString()).append(' ').append(fee.toPlainString()).append(' ')
                .append(amount.add(fee).toPlainString()).append('\n');
        }
        out.append("FEE ").append(collected.toPlainString()).append('\n');
        System.out.print(out);
    }
}
