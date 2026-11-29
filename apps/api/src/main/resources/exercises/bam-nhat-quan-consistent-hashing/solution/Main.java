import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.TreeMap;
import java.util.zip.CRC32;

public class Main {

    static final class HashRing {
        private final int virtualNodes;
        // Vòng băm: vị trí -> node, TreeMap giữ các điểm sắp theo vị trí.
        private final TreeMap<Long, String> ring = new TreeMap<>();

        HashRing(int virtualNodes) {
            this.virtualNodes = virtualNodes;
        }

        static long hash(String s) {
            CRC32 crc = new CRC32();
            crc.update(s.getBytes(StandardCharsets.UTF_8));
            return crc.getValue();
        }

        void add(String node) {
            for (int i = 0; i < virtualNodes; i++) {
                ring.put(hash(node + "#" + i), node);
            }
        }

        void remove(String node) {
            for (int i = 0; i < virtualNodes; i++) {
                ring.remove(hash(node + "#" + i));
            }
        }

        // Node giữ key, hoặc null khi vòng rỗng.
        String nodeFor(String key) {
            if (ring.isEmpty()) {
                return null;
            }
            // Điểm đầu tiên có vị trí >= hash(key); quá điểm cuối thì quay vòng về điểm nhỏ nhất.
            Map.Entry<Long, String> owner = ring.ceilingEntry(hash(key));
            return (owner != null ? owner : ring.firstEntry()).getValue();
        }
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        HashRing ring = new HashRing(Integer.parseInt(in.readLine().strip()));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            switch (parts[0]) {
                case "add" -> ring.add(parts[1]);
                case "remove" -> ring.remove(parts[1]);
                case "get" -> {
                    String node = ring.nodeFor(parts[1]);
                    out.append(parts[1]).append(" -> ").append(node == null ? "none" : node).append('\n');
                }
                default -> { }
            }
        }
        System.out.print(out);
    }
}
