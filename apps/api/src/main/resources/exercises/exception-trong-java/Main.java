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

    // TODO: InsufficientFundsException (mang số thiếu), SameAccountException, InvalidAmountException, UnknownAccountException

    static final Map<String, BigDecimal> balances = new LinkedHashMap<>();
    static int transfers = 0;

    static int transfer(String from, String to, BigDecimal amount) {
        // TODO: kiểm tra hết rồi mới sửa số dư; trả số thứ tự lần chuyển
        throw new UnsupportedOperationException("TODO");
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        for (String account : in.readLine().trim().split("\\s+")) {
            String[] parts = account.split(":");
            balances.put(parts[0], new BigDecimal(parts[1]).setScale(2, RoundingMode.HALF_UP));
        }
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            // TODO: gọi transfer, bắt từng loại exception và in đúng dòng
        }
        StringBuilder summary = new StringBuilder();
        balances.forEach((id, balance) -> summary.append(summary.isEmpty() ? "" : " ").append(id).append('=').append(balance.toPlainString()));
        System.out.println(summary);
    }
}
