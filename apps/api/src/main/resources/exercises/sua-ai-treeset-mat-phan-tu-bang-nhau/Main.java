import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Comparator;
import java.util.TreeSet;

public class Main {

    record Account(String id, long balance) { }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        int k = Integer.parseInt(in.readLine().strip());
        // Bảng xếp hạng luôn sắp sẵn theo số dư giảm dần.
        TreeSet<Account> ranking = new TreeSet<>(Comparator.comparingLong(Account::balance).reversed());
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            ranking.add(new Account(parts[0], Long.parseLong(parts[1])));
        }
        StringBuilder out = new StringBuilder();
        int rank = 0;
        for (Account a : ranking) {
            if (++rank > k) break;
            out.append(rank).append(". ").append(a.id()).append(' ').append(a.balance()).append('\n');
        }
        out.append("accounts ").append(ranking.size()).append('\n');
        System.out.print(out);
    }
}
