import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;

public class Main {

    static final class LruCache {
        private final int capacity;
        // TODO: HashMap và danh sách liên kết đôi

        LruCache(int capacity) {
            this.capacity = capacity;
        }

        // Giá trị của key, hoặc null nếu không có.
        String get(String key) {
            // TODO
            return null;
        }

        void put(String key, String value) {
            // TODO: dùng capacity để biết khi nào phải bỏ bớt
        }

        int size() {
            // TODO
            return 0;
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        LruCache cache = new LruCache(Integer.parseInt(in.readLine().strip()));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split(" ");
            switch (p[0]) {
                case "put" -> cache.put(p[1], p[2]);
                case "get" -> {
                    String value = cache.get(p[1]);
                    out.append(value == null ? "miss" : value).append('\n');
                }
                default -> out.append("size ").append(cache.size()).append('\n');
            }
        }
        System.out.print(out);
    }
}
