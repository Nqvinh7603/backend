import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;
import java.util.StringTokenizer;

public class Main {

    // Hai chỉ số {i, j} (từ 0, i < j) có tổng bằng target: j nhỏ nhất, rồi i nhỏ nhất. Không có thì null.
    static int[] findPair(long[] amounts, long target) {
        Map<Long, Integer> firstIndex = new HashMap<>();
        for (int j = 0; j < amounts.length; j++) {
            Integer i = firstIndex.get(target - amounts[j]);
            if (i != null) return new int[] { i, j };
            firstIndex.putIfAbsent(amounts[j], j);
        }
        return null;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer head = new StringTokenizer(in.readLine());
        long[] amounts = new long[Integer.parseInt(head.nextToken())];
        int queries = Integer.parseInt(head.nextToken());
        StringTokenizer row = new StringTokenizer(in.readLine());
        for (int i = 0; i < amounts.length; i++) amounts[i] = Long.parseLong(row.nextToken());
        StringBuilder out = new StringBuilder();
        for (int q = 0; q < queries; q++) {
            int[] pair = findPair(amounts, Long.parseLong(in.readLine().strip()));
            if (pair == null) out.append("none\n");
            else out.append(pair[0] + 1).append(' ').append(pair[1] + 1).append('\n');
        }
        System.out.print(out);
    }
}
