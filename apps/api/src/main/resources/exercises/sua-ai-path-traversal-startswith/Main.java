import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.file.Path;

public class Main {

    // Đường dẫn file an toàn trong thư mục gốc, hoặc null nếu người dùng cố ra ngoài (path traversal).
    static Path safeResolve(String base, String requested) {
        Path resolved = Path.of(base).resolve(requested).normalize();
        if (!resolved.toString().startsWith(base)) {
            return null;
        }
        return resolved;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String base = in.readLine().strip();
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            Path path = safeResolve(base, line.strip());
            out.append(path == null ? "DENY" : "ALLOW " + path).append('\n');
        }
        System.out.print(out);
    }
}
