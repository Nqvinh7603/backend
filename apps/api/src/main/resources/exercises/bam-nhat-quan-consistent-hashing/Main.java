import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;

public class Main {

    static final class HashRing {
        private final int virtualNodes;
        // TODO: vòng băm, vị trí -> node, sắp theo vị trí

        HashRing(int virtualNodes) {
            this.virtualNodes = virtualNodes;
        }

        static long hash(String s) {
            CRC32 crc = new CRC32();
            crc.update(s.getBytes(StandardCharsets.UTF_8));
            return crc.getValue();
        }

        void add(String node) {
            // TODO: đặt virtualNodes điểm hash(node + "#" + i)
        }

        void remove(String node) {
            // TODO
        }

        // Node giữ key, hoặc null khi vòng rỗng.
        String nodeFor(String key) {
            // TODO: điểm đầu tiên có vị trí >= hash(key), hết vòng thì quay về điểm nhỏ nhất
            return null;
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
