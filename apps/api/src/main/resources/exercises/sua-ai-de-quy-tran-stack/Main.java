import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    static int rows;
    static int cols;
    static boolean[][] wall;
    static boolean[][] seen;

    // Số ô sàn đến được từ (r, c): DFS sang bốn ô kề.
    static int fill(int r, int c) {
        if (r < 0 || r >= rows || c < 0 || c >= cols || wall[r][c] || seen[r][c]) {
            return 0;
        }
        seen[r][c] = true;
        return 1 + fill(r + 1, c) + fill(r - 1, c) + fill(r, c + 1) + fill(r, c - 1);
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
