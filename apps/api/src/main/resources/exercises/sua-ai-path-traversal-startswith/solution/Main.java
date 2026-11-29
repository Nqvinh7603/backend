import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.file.Path;

public class Main {

    // Đường dẫn file an toàn trong thư mục gốc, hoặc null nếu người dùng cố ra ngoài (path traversal).
    static Path safeResolve(String base, String requested) {
        Path resolved = Path.of(base).resolve(requested).normalize();
        // Sửa: so chuỗi không biết ranh giới thư mục, "/srv/app/uploads-private" cũng bắt đầu bằng "/srv/app/uploads".
        // Path.startsWith so từng thành phần đường dẫn.
        if (!resolved.startsWith(Path.of(base))) {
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
