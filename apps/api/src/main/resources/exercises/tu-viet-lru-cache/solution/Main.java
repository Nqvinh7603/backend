import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;

public class Main {

    static final class LruCache {
        private static final class Node {
            final String key;
            String value;
            Node prev;
            Node next;

            Node(String key, String value) {
                this.key = key;
                this.value = value;
            }
        }

        private final int capacity;
        private final Map<String, Node> nodes = new HashMap<>();
        // Nút giả: head.next là mục vừa dùng, head.prev là mục lâu nhất chưa dùng.
        private final Node head = new Node(null, null);

        LruCache(int capacity) {
            this.capacity = capacity;
            head.next = head;
            head.prev = head;
        }

        // Giá trị của key, hoặc null nếu không có.
        String get(String key) {
            Node node = nodes.get(key);
            if (node == null) return null;
            unlink(node);
            addFirst(node);
            return node.value;
        }

        void put(String key, String value) {
            Node node = nodes.get(key);
            if (node != null) {
                node.value = value;
                unlink(node);
                addFirst(node);
                return;
            }
            if (nodes.size() == capacity) {
                Node oldest = head.prev;
                unlink(oldest);
                nodes.remove(oldest.key);
            }
            Node added = new Node(key, value);
            nodes.put(key, added);
            addFirst(added);
        }

        int size() {
            return nodes.size();
        }

        private void unlink(Node node) {
            node.prev.next = node.next;
            node.next.prev = node.prev;
        }

        private void addFirst(Node node) {
            node.prev = head;
            node.next = head.next;
            head.next.prev = node;
            head.next = node;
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
