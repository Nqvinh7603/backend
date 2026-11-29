import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.LinkedHashMap;
import java.util.Map;

public class Main {

    // Cache LRU: LinkedHashMap tự bỏ phần tử già nhất khi vượt dung lượng.
    static final class LruCache<K, V> extends LinkedHashMap<K, V> {
        private final int capacity;

        LruCache(int capacity) {
            super(16, 0.75f);
            this.capacity = capacity;
        }

        @Override
        protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
            return size() > capacity;
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        LruCache<String, String> cache = new LruCache<>(Integer.parseInt(in.readLine().strip()));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            switch (parts[0]) {
                case "put" -> cache.put(parts[1], parts[2]);
                case "get" -> {
                    String value = cache.get(parts[1]);
                    out.append(value == null ? "miss" : value).append('\n');
                }
                case "keys" -> out.append("keys ").append(String.join(" ", cache.keySet())).append('\n');
                default -> { }
            }
        }
        System.out.print(out);
    }
}
