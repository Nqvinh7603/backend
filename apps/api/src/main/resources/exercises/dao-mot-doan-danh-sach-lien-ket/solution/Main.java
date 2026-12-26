import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

public class Main {

    static final class Node {
        final String id;
        Node next;

        Node(String id) {
            this.id = id;
        }
    }

    // Đảo đoạn từ nút thứ m tới nút thứ n (đếm từ 1), trả về nút đầu mới.
    static Node reverse(Node head, int m, int n) {
        Node dummy = new Node("");
        dummy.next = head;
        Node before = dummy;
        for (int i = 1; i < m; i++) before = before.next;
        Node tail = before.next;
        for (int i = m; i < n; i++) {
            Node moved = tail.next;
            tail.next = moved.next;
            moved.next = before.next;
            before.next = moved;
        }
        return dummy.next;
    }

    // ===== Phần dưới là harness của bài (không cần sửa).

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        Set<Node> original = Collections.newSetFromMap(new IdentityHashMap<>());
        Node head = null;
        Node last = null;
        for (String id : in.readLine().strip().split("\\s+")) {
            Node node = new Node(id);
            original.add(node);
            if (last == null) head = node;
            else last.next = node;
            last = node;
        }
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            head = reverse(head, Integer.parseInt(p[0]), Integer.parseInt(p[1]));
            String problem = problem(head, original);
            if (problem != null) {
                out.append(problem).append('\n');
                break;
            }
            for (Node node = head; node != null; node = node.next) {
                out.append(node.id).append(node.next == null ? '\n' : ' ');
            }
        }
        System.out.print(out);
    }

    // null khi danh sách còn đủ đúng các nút ban đầu, mỗi nút một lần.
    static String problem(Node head, Set<Node> original) {
        Set<Node> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        for (Node node = head; node != null; node = node.next) {
            if (!seen.add(node)) return "cycle";
            if (!original.contains(node)) return "broken";
        }
        return seen.size() == original.size() ? null : "broken";
    }
}
