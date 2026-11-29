import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

public class Main {

    // Khoá của HashMap: tài khoản "BANK:number", ví dụ VCB:0011.
    static final class AccountId {
        private final String bank;
        private final String number;

        AccountId(String bank, String number) {
            this.bank = bank;
            this.number = number;
        }

        static AccountId parse(String text) {
            String[] parts = text.split(":");
            return new AccountId(parts[0], parts[1]);
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof AccountId other)) return false;
            return bank.equals(other.bank) && number.equals(other.number);
        }

        // Sửa: equals và hashCode phải đi cùng nhau. Hai khoá bằng nhau phải cùng hashCode, không thì HashMap
        // tìm ở ô khác và coi chúng là hai khoá. (Cách gọn hơn: record AccountId(String bank, String number).)
        @Override
        public int hashCode() {
            return Objects.hash(bank, number);
        }

        @Override
        public String toString() {
            return bank + ":" + number;
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Map<AccountId, Long> totals = new HashMap<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            totals.merge(AccountId.parse(parts[0]), Long.parseLong(parts[1]), Long::sum);
        }
        List<Map.Entry<AccountId, Long>> rows = new ArrayList<>(totals.entrySet());
        rows.sort(Comparator.comparing(row -> row.getKey().toString()));
        StringBuilder out = new StringBuilder();
        out.append(rows.size()).append('\n');
        for (Map.Entry<AccountId, Long> row : rows) {
            out.append(row.getKey()).append(' ').append(row.getValue()).append('\n');
        }
        System.out.print(out);
    }
}
