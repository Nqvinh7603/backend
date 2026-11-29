import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

public class Main {

    // Một khoản tiền đang bị giữ (hold) trên ví, hết hạn ở thời điểm expiresAt (giây).
    record Hold(String id, long expiresAt) {
    }

    // Xoá mọi hold đã hết hạn (expiresAt <= now), trả về số hold đã xoá.
    static int releaseExpired(List<Hold> holds, long now) {
        // Sửa: for-each dùng Iterator ngầm; gọi holds.remove trong vòng lặp làm iterator thấy danh sách bị sửa sau
        // lưng (ConcurrentModificationException), hoặc tệ hơn, khi xoá phần tử áp chót thì vòng lặp dừng sớm và bỏ
        // sót phần tử cuối mà không báo lỗi. removeIf (hoặc Iterator.remove) xoá an toàn.
        int before = holds.size();
        holds.removeIf(hold -> hold.expiresAt() <= now);
        return before - holds.size();
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        long now = Long.parseLong(in.readLine().trim());
        List<Hold> holds = new ArrayList<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            holds.add(new Hold(parts[0], Long.parseLong(parts[1])));
        }
        int released = releaseExpired(holds, now);
        StringBuilder out = new StringBuilder();
        out.append("released ").append(released).append('\n');
        for (Hold hold : holds) {
            out.append(hold.id()).append('\n');
        }
        System.out.print(out);
    }
}
