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
        int released = 0;
        for (Hold hold : holds) {
            if (hold.expiresAt() <= now) {
                holds.remove(hold);
                released++;
            }
        }
        return released;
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
