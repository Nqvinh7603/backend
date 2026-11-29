import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    // Số trang khi chia `total` bản ghi thành trang `size` bản ghi.
    static long totalPages(long total, int size) {
        // Sửa: chia nguyên làm tròn xuống, nên trang cuối chưa đầy bị mất (25 bản ghi, 10/trang ra 2 trang).
        // Làm tròn lên: (total + size - 1) / size, hoặc Math.ceilDiv(total, size).
        return (total + size - 1) / size;
    }

    // Trang `page` (đánh số từ 1): vị trí bản ghi đầu và cuối (đánh số từ 1), hoặc trống.
    static String describe(long total, int size, long page) {
        long pages = totalPages(total, size);
        if (page < 1 || page > pages) {
            return "page " + page + "/" + pages + " empty";
        }
        long from = (page - 1) * size + 1;
        long to = Math.min(page * size, total);
        return "page " + page + "/" + pages + " items " + from + "-" + to;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            long total = Long.parseLong(parts[0]);
            int size = Integer.parseInt(parts[1]);
            long page = Long.parseLong(parts[2]);
            out.append(describe(total, size, page)).append('\n');
        }
        System.out.print(out);
    }
}
