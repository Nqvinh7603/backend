import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.Set;

public class Main {

    static class Payment {
        final String ref;
        final long amount;

        Payment(String ref, long amount) {
            this.ref = ref;
            this.amount = amount;
        }

        long signedAmount() {
            return amount;
        }

        String type() {
            return "pay";
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            // Sửa: `o instanceof Payment` cũng đúng với Refund, nên payment.equals(refund) là true trong khi
            // refund.equals(payment) là false. equals mất đối xứng, kết quả khử trùng tuỳ thứ tự đến. So đúng lớp.
            if (o == null || getClass() != o.getClass()) return false;
            Payment other = (Payment) o;
            return amount == other.amount && ref.equals(other.ref);
        }

        @Override
        public int hashCode() {
            return Objects.hash(ref, amount);
        }
    }

    static final class Refund extends Payment {
        Refund(String ref, long amount) {
            super(ref, amount);
        }

        @Override
        long signedAmount() {
            return -amount;
        }

        @Override
        String type() {
            return "refund";
        }

        // Hoàn tiền chỉ trùng với hoàn tiền.
        @Override
        public boolean equals(Object o) {
            if (!(o instanceof Refund)) return false;
            return super.equals(o);
        }

        @Override
        public int hashCode() {
            return super.hashCode();
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Set<Payment> kept = new LinkedHashSet<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            long amount = Long.parseLong(parts[2]);
            kept.add(parts[0].equals("refund") ? new Refund(parts[1], amount) : new Payment(parts[1], amount));
        }
        StringBuilder out = new StringBuilder();
        long net = 0;
        for (Payment p : kept) {
            out.append(p.type()).append(' ').append(p.ref).append(' ').append(p.amount).append('\n');
            net += p.signedAmount();
        }
        out.append("net ").append(net).append('\n');
        System.out.print(out);
    }
}
