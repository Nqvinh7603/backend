import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    // Shard của một username: hashCode có thể âm nên lấy trị tuyệt đối trước khi chia lấy dư.
    static int shardOf(String username, int shards) {
        // Sửa: Math.abs(Integer.MIN_VALUE) vẫn là Integer.MIN_VALUE (2^31 không có trong int), nên shard âm; với h âm
        // khác, abs(h) % n cũng không phải số dư theo đề. Math.floorMod luôn trả số dư trong [0, n).
        return Math.floorMod(username.hashCode(), shards);
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        int shards = Integer.parseInt(in.readLine().strip());
        int[] counts = new int[shards];
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            String username = line.strip();
            if (username.isEmpty()) continue;
            int shard = shardOf(username, shards);
            counts[shard]++;
            out.append(username).append(" -> ").append(shard).append('\n');
        }
        out.append("counts");
        for (int count : counts) {
            out.append(' ').append(count);
        }
        System.out.println(out);
    }
}
