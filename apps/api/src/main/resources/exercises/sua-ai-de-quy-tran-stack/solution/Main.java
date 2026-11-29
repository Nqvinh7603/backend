import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    static int rows;
    static int cols;
    static boolean[][] wall;
    static boolean[][] seen;

    // Số ô sàn đến được từ (r, c): DFS sang bốn ô kề.
    // Sửa: đệ quy sâu bằng số ô của đường đi, vùng trống 1000x1000 sâu gần 10^6 tầng và tràn stack (vài MB). Dùng
    // stack tự quản lý trên heap (mảng chỉ số r * cols + c), đánh dấu seen khi đưa ô vào.
    static int fill(int r0, int c0) {
        if (wall[r0][c0]) {
            return 0;
        }
        int[] stack = new int[rows * cols];
        int top = 0;
        stack[top++] = r0 * cols + c0;
        seen[r0][c0] = true;
        int area = 0;
        int[] dr = {1, -1, 0, 0};
        int[] dc = {0, 0, 1, -1};
        while (top > 0) {
            int cell = stack[--top];
            area++;
            for (int d = 0; d < 4; d++) {
                int r = cell / cols + dr[d], c = cell % cols + dc[d];
                if (r >= 0 && r < rows && c >= 0 && c < cols && !wall[r][c] && !seen[r][c]) {
                    seen[r][c] = true;
                    stack[top++] = r * cols + c;
                }
            }
        }
        return area;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String[] head = in.readLine().strip().split("\\s+");
        rows = Integer.parseInt(head[0]);
        cols = Integer.parseInt(head[1]);
        int k = Integer.parseInt(head[2]);
        wall = new boolean[rows][cols];
        for (int i = 0; i < k; i++) {
            String[] p = in.readLine().strip().split("\\s+");
            int r1 = Integer.parseInt(p[0]), c1 = Integer.parseInt(p[1]);
            int r2 = Integer.parseInt(p[2]), c2 = Integer.parseInt(p[3]);
            for (int r = r1; r <= r2; r++) {
                for (int c = c1; c <= c2; c++) {
                    wall[r][c] = true;
                }
            }
        }
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            seen = new boolean[rows][cols];
            out.append("area ").append(fill(Integer.parseInt(p[0]), Integer.parseInt(p[1]))).append('\n');
        }
        System.out.print(out);
    }
}
