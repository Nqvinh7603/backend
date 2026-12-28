---
title: Thuê server và SSH
goal: Có một máy Linux trên mạng, chỉ khoá của bạn mở được, sẵn Docker để chạy app.
minutes: 50
---

App đang chạy trên laptop của bạn. Gập máy lại là người khác không vào được nữa. Bạn cần một chiếc máy luôn bật, có địa chỉ cố định.

## Nói dễ hiểu

**VPS** (virtual private server) là máy ảo bạn thuê theo tháng, đặt trong trung tâm dữ liệu.

**SSH** (secure shell) là cách mở dòng lệnh của máy đó qua mạng.

Để vào, bạn dùng một **cặp khoá** thay cho mật khẩu:

- **Khoá công khai** (public key) đặt trên server. Ai thấy cũng không sao.
- **Khoá riêng** (private key) nằm trên máy bạn, không gửi cho ai. File có đuôi `.pub` là khoá công khai, file kia là khoá riêng.

Nhìn ổ khoá ngoài cửa không làm ra được chìa. Hai khoá này cũng vậy.

## Viết thử

**Bước 1: tạo cặp khoá**, trên máy bạn (Windows: trong PowerShell):

```bash
ssh-keygen -t ed25519
```

Nhấn Enter để giữ chỗ cất mặc định. Đã có khoá từ trước thì trả lời `n`. Đặt một mật khẩu cho khoá, để mất laptop chưa phải là mất server. In khoá công khai ra:

```bash
cat ~/.ssh/id_ed25519.pub
```

**Bước 2: thuê máy.** Ở trang của nhà cung cấp, chọn:

- Hệ điều hành **Ubuntu Server 26.04 LTS**.
- 2 GB RAM, ở nơi gần người dùng.
- Mục SSH key: dán dòng vừa in, bắt đầu bằng `ssh-ed25519`.

Xem giá trước khi bấm. Tắt máy thường vẫn bị tính tiền, phải **xoá** mới hết. Dưới đây địa chỉ máy là `203.0.113.10`, hãy thay bằng của bạn.

**Bước 3: vào máy.** User `root` có mọi quyền:

```bash
ssh root@203.0.113.10
```

Lần đầu, SSH in **dấu vân tay** của máy và hỏi bạn có tin không. So với dấu trên trang của nhà cung cấp nếu có, rồi gõ `yes`. Nơi nào cho sẵn user `ubuntu` thì vào bằng tên đó, bỏ bước 4, và dùng nó thay cho `deploy`.

**Bước 4: tạo user thường.** Gõ nhầm một lệnh khi là `root` có thể hỏng cả máy, nên ta làm một user khác:

```bash
adduser deploy
adduser deploy sudo
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy ~/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
```

- `adduser` hỏi mật khẩu mới. Nó dùng cho `sudo`, lệnh mượn quyền `root` cho một việc.
- Hai dòng `install` chép khoá công khai sang `deploy`.

**Giữ cửa sổ này mở.** Mở cửa sổ thứ hai, vào bằng `ssh deploy@203.0.113.10`. Vào được rồi mới làm tiếp, ở cửa sổ thứ hai.

**Bước 5: tắt đăng nhập bằng mật khẩu.** Gõ `sudo nano /etc/ssh/sshd_config.d/00-hardening.conf`, ghi ba dòng, lưu bằng Ctrl+O và Enter, thoát bằng Ctrl+X:

```text
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
```

Kiểm tra cú pháp, rồi cho SSH đọc lại:

```bash
sudo sshd -t && sudo systemctl reload ssh
```

**Bước 6: bật tường lửa.** Chỉ mở SSH và hai cổng web:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
```

Dòng đầu phải chạy trước `enable`, nếu không bạn tự khoá mình ở ngoài.

**Bước 7: cập nhật và cài Docker.**

```bash
sudo apt update && sudo apt upgrade
sudo apt install docker.io docker-compose-v2
sudo usermod -aG docker deploy
```

Dòng cuối cho `deploy` gõ `docker` không cần `sudo`. Ai dùng được Docker thì chiếm được quyền `root`, nên khoá của `deploy` quý như khoá của `root`. Gõ `exit` rồi vào lại để quyền mới có hiệu lực.

## Bên trong máy

Khoá riêng không bao giờ đi qua mạng. Máy bạn dùng nó **ký** lên một đoạn dữ liệu chỉ có ở lần kết nối này. Server dùng khoá công khai kiểm tra chữ ký:

```java run
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.Signature;

public class Main {
    static boolean opens(PublicKey onServer, byte[] session, byte[] signature) throws Exception {
        Signature check = Signature.getInstance("Ed25519");
        check.initVerify(onServer);
        check.update(session);
        return check.verify(signature);
    }

    public static void main(String[] args) throws Exception {
        KeyPair mine = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        byte[] today = "phiên số 1".getBytes();

        Signature signer = Signature.getInstance("Ed25519");
        signer.initSign(mine.getPrivate());
        signer.update(today);
        byte[] signature = signer.sign();

        System.out.println("Phiên này: " + opens(mine.getPublic(), today, signature));
        System.out.println("Dùng lại cho phiên khác: " + opens(mine.getPublic(), "phiên số 2".getBytes(), signature));
    }
}
```

```output
Phiên này: true
Dùng lại cho phiên khác: false
```

Khoá ký JWT của bạn vừa ký vừa kiểm tra được. Ở đây hai việc tách ra: server chỉ kiểm tra được, không ký thay bạn được.

Vì sao tắt mật khẩu? Máy vừa lên mạng là có chương trình tự động dò mật khẩu. Mật khẩu có thể đoán trúng, khoá thì thực tế là không.

## Chỗ hay sai

**`Permission denied (publickey)`.** Server không nhận khoá nào của bạn. Xem lại tên user, và file `authorized_keys` của user đó.

**Đóng cửa sổ cũ quá sớm.** Lúc đó sửa sai thì chỉ còn vào được bằng console trên trang của nhà cung cấp.

**Tưởng `ufw` chặn được mọi cổng.** Cổng mà Docker mở bằng `ports` đi vòng qua `ufw`. Vì vậy database không được có `ports`.

## Tự làm

1. Làm đủ bảy bước.
2. Từ máy bạn, thử vào bằng `root`. Phải bị từ chối:

```text
root@203.0.113.10: Permission denied (publickey).
```

3. Vào bằng `deploy`, rồi chạy:

```bash
sudo ufw status
docker run --rm hello-world
```

Bạn đã đúng khi `ufw` ghi `Status: active` với `OpenSSH` và `80,443/tcp`, còn Docker in `Hello from Docker!` mà không cần `sudo`.

## Tự kiểm tra

::::deep[Ai đó chép được file `authorized_keys` trên server. Họ vào được máy không?]
Không. File đó chỉ có khoá công khai, dùng để kiểm tra chữ ký. Muốn ký thì phải có khoá riêng trên máy bạn.
::::

::::deep[Vì sao phải thử ở cửa sổ thứ hai trước khi đóng cửa sổ thứ nhất?]
Phiên đang mở không bị ngắt khi SSH đọc lại cấu hình, nên cấu hình sai thì vẫn còn chỗ để sửa.
::::

::::deep[Đã tắt mật khẩu, chỉ dùng khoá. Laptop bị mất thì sao?]
Người nhặt được còn phải biết mật khẩu của khoá. Vào bằng console và xoá dòng khoá đó trên server ngay.
::::

## Khi phỏng vấn hỏi

:::interview[Nhận một server Linux mới, bạn làm gì trước khi đưa app lên?]{level=junior}
**Em tạo user thường, chỉ cho đăng nhập SSH bằng khoá, cấm `root`, và bật tường lửa chỉ mở SSH, 80 và 443.**

Em luôn thử đăng nhập ở cửa sổ thứ hai trước khi đóng cửa sổ đang mở. Cổng Docker mở ra không bị `ufw` chặn, nên database không được mở cổng.
:::
