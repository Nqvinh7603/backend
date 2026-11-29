import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class Main {

    record Account(String id, int balance) { }

    // Số dư giảm dần, cùng số dư thì theo mã tăng dần.
    static final Comparator<Account> RANKING = (a, b) -> {
        int byBalance = b.balance() - a.balance();
        return byBalance != 0 ? byBalance : a.id().compareTo(b.id());
    };

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        List<Account> accounts = new ArrayList<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            accounts.add(new Account(parts[0], Integer.parseInt(parts[1])));
        }
        accounts.sort(RANKING);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < accounts.size(); i++) {
            Account a = accounts.get(i);
            out.append(i + 1).append(". ").append(a.id()).append(' ').append(a.balance()).append('\n');
        }
        System.out.print(out);
    }
}
