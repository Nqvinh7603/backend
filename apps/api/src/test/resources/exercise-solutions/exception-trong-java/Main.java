import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;

public class Main {

    static class WalletException extends RuntimeException {
        WalletException(String message) { super(message); }
    }

    static class InsufficientFundsException extends WalletException {
        final BigDecimal missing;
        InsufficientFundsException(BigDecimal missing) { super("missing " + missing); this.missing = missing; }
    }

    static class SameAccountException extends WalletException {
        SameAccountException() { super("same account"); }
    }

    static class InvalidAmountException extends WalletException {
        InvalidAmountException() { super("invalid amount"); }
    }

    static class UnknownAccountException extends WalletException {
        final String id;
        UnknownAccountException(String id) { super("unknown " + id); this.id = id; }
    }

    static final Map<String, BigDecimal> balances = new LinkedHashMap<>();
    static int transfers = 0;

    static int transfer(String from, String to, BigDecimal amount) {
        if (amount.signum() <= 0) throw new InvalidAmountException();
        if (from.equals(to)) throw new SameAccountException();
        if (!balances.containsKey(from)) throw new UnknownAccountException(from);
        if (!balances.containsKey(to)) throw new UnknownAccountException(to);
        BigDecimal balance = balances.get(from);
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException(amount.subtract(balance));
        balances.put(from, balance.subtract(amount));
        balances.put(to, balances.get(to).add(amount));
        return ++transfers;
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        for (String account : in.readLine().trim().split("\\s+")) {
            String[] parts = account.split(":");
            balances.put(parts[0], new BigDecimal(parts[1]).setScale(2, RoundingMode.HALF_UP));
        }
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            try {
                int n = transfer(parts[0], parts[1], new BigDecimal(parts[2]).setScale(2, RoundingMode.HALF_UP));
                out.append("OK #").append(n).append('\n');
            } catch (InsufficientFundsException e) {
                out.append("REJECTED InsufficientFunds missing ").append(e.missing.toPlainString()).append('\n');
            } catch (UnknownAccountException e) {
                out.append("REJECTED UnknownAccount ").append(e.id).append('\n');
            } catch (SameAccountException e) {
                out.append("REJECTED SameAccount\n");
            } catch (InvalidAmountException e) {
                out.append("REJECTED InvalidAmount\n");
            }
        }
        StringBuilder summary = new StringBuilder();
        balances.forEach((id, balance) -> summary.append(summary.isEmpty() ? "" : " ").append(id).append('=').append(balance.toPlainString()));
        out.append(summary).append('\n');
        System.out.print(out);
    }
}
