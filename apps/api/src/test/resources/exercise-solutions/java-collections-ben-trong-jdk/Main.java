import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;

public class Main {

    record AccountId(String value) { }

    static final class AccountIndex {
        private final Map<AccountId, Long> balances = new HashMap<>();

        void add(String id, long balance) { balances.put(new AccountId(id), balance); }

        Long find(String id) { return balances.get(new AccountId(id)); }

        int removeEmpty() {
            int before = balances.size();
            balances.values().removeIf(balance -> balance == 0);
            return before - balances.size();
        }

        int size() { return balances.size(); }
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        AccountIndex index = new AccountIndex();
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            String[] parts = line.trim().split("\\s+");
            switch (parts[0]) {
                case "add" -> index.add(parts[1], Long.parseLong(parts[2]));
                case "find" -> {
                    Long balance = index.find(parts[1]);
                    out.append(balance == null ? "missing" : balance.toString()).append('\n');
                }
                case "removeEmpty" -> out.append("removed ").append(index.removeEmpty()).append('\n');
                case "size" -> out.append(index.size()).append('\n');
                default -> { }
            }
        }
        System.out.print(out);
    }
}
