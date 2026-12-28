---
title: "Cho Claude Code làm việc với AWS: cài Agent Toolkit và chỉ đưa nó một role chỉ xem"
description: "Cài Agent Toolkit for AWS cho Claude Code bằng AWS CLI, trỏ nó vào một role chỉ xem, và bịt đường còn lại là lệnh aws chạy trong Bash. Kèm bảng lỗi hay gặp lúc cài và cách kể lại khi phỏng vấn."
date: 2026-12-22
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:cloud"
tags: [aws, aws-cli, mcp, iam, ai-agent, claude-code, interview]
---

:::summary
Tạo một role chỉ xem cho agent trước khi cài Agent Toolkit, rồi trỏ AWS MCP Server vào role đó. Hỏi agent xem nó đang là ai trước khi giao việc. Claude Code còn chạy được lệnh `aws` trong Bash bằng credential trên máy bạn, nên đừng để quyền quản trị nằm sẵn ở profile mặc định.
:::

Bạn nhờ Claude Code xem ở Singapore đang có những máy nào chạy. Câu hỏi vô hại. Nhưng máy bạn đang đăng nhập AWS bằng quyền quản trị, nên agent cũng cầm quyền quản trị: nó xem được danh sách máy, và nó xoá được cả danh sách đó. Chỉ cần một lần nó hiểu sai ý bạn.

Agent Toolkit for AWS cài vài lệnh là xong. Phần đáng để tâm hơn là đưa cho agent quyền gì, và quyền đó chặn được tới đâu.

## Claude Code gọi AWS qua AWS MCP Server

Bộ này gồm các skill do AWS viết để agent nạp khi cần, vài lệnh trong AWS CLI để cài và quản lý skill, và AWS MCP Server, một server AWS vận hành cho agent gọi tới. AWS không tính thêm phí, bạn chỉ trả tiền tài nguyên mà agent tạo hoặc dùng.

```mermaid
flowchart LR
  A["Claude Code"] --> P["MCP Proxy: ký SigV4"]
  P --> M["AWS MCP Server"]
  M --> I{"IAM: role cho phép?"}
  I -->|"có"| S["Dịch vụ AWS"]
  I -->|"không"| X["AccessDenied"]
```

Theo hình, nơi quyết định vẫn là IAM. MCP Server chuyển lời gọi đi bằng credential của bạn, không cho agent thêm quyền nào. Khi cần gọi API, agent dùng tool `aws___run_script`: nó viết một đoạn Python và chạy trong sandbox bằng quyền IAM của bạn. Vì vậy các bước dưới đây tập trung giới hạn quyền mà tool này dùng.

## Tạo IAM role chỉ xem cho agent

Trình cài đặt lấy credential mặc định trên máy, mà đó thường là quyền rộng nhất bạn có. Vì vậy hãy làm role trước. Tạo role tên `AgentReadOnly`, cho user của bạn [assume được nó](https://steelreed.com/interview/devops/aws-sts-assume-role-cross-account-oidc/), rồi gắn policy có sẵn:

```bash
aws iam attach-role-policy \
  --role-name AgentReadOnly \
  --policy-arn arn:aws:iam::aws:policy/job-function/ViewOnlyAccess
```

`ViewOnlyAccess` cho liệt kê tài nguyên và xem cấu hình, không cho đọc dữ liệu bên trong. `ReadOnlyAccess` nghe cũng an toàn nhưng đọc được cả nội dung file trong S3, chỉ dùng khi agent thật sự cần.

Khai role đó thành một profile trong `~/.aws/config`:

```ini
[profile agent-readonly]
role_arn = arn:aws:iam::<ACCOUNT_ID>:role/AgentReadOnly
source_profile = default
region = ap-southeast-1
```

Rồi hỏi AWS xem mình đang là ai:

```bash
aws sts get-caller-identity --profile agent-readonly
```

`Arn` in ra phải có chữ `AgentReadOnly`. Thấy tên khác thì sửa profile cho xong đã, khoan cài.

## Cài Agent Toolkit và trỏ MCP server vào role chỉ xem

Bạn cần AWS CLI 2.35.0 trở lên:

```bash
aws --version
```

Đủ version thì chạy trình cài đặt. Nó tìm các agent có trên máy, cài skill mặc định và cấu hình MCP server:

```bash
aws configure agent-toolkit
```

Lần đầu đừng thêm `--yes`, vì cờ này chọn hết agent tìm thấy và bật luôn tự cập nhật skill. Skill được cài cho cả máy, mọi project đều thấy.

Lúc này MCP server vẫn dùng credential mặc định. Xem nó tên gì:

```bash
claude mcp list
```

Mở cấu hình của server đó, thêm `"--profile", "agent-readonly"` ngay sau URL. Nếu muốn tự khai từ đầu thì cài `uv` rồi chạy:

```bash
claude mcp add-json aws-mcp '{
  "type": "stdio",
  "command": "uvx",
  "args": [
    "mcp-proxy-for-aws-cli@latest",
    "https://aws-mcp.ap-southeast-1.api.aws/mcp",
    "--profile", "agent-readonly",
    "--metadata", "AWS_REGION=ap-southeast-1"
  ]
}'
```

Trong lệnh có hai chỗ ghi region. Region trong URL là nơi đặt MCP server. `AWS_REGION` mới là nơi agent tìm tài nguyên, bỏ trống thì nó tìm ở `us-east-1` rồi báo bạn chẳng có máy nào.

Xong thì khởi động lại Claude Code.

## Kiểm tra role của agent bằng sts get-caller-identity

Gõ `/mcp`, server AWS phải ở trạng thái đã kết nối. Sau đó nhờ một câu: "Dùng AWS MCP Server gọi sts get-caller-identity và cho tôi xem Arn." Trong câu trả lời phải có `AgentReadOnly`. Nếu hiện tên user của bạn thì `--profile` chưa có tác dụng, quay lại bước trên.

## Chặn agent chạy lệnh aws trong Bash

Claude Code chạy được lệnh shell. Nó gõ `aws s3 rm` trong Bash thì lời gọi đi thẳng từ máy bạn, bằng profile mặc định, không qua MCP Server. Role chỉ xem vừa gắn cho MCP không giới hạn được lời gọi này.

Trước hết, mở Claude Code bằng `AWS_PROFILE=agent-readonly claude` để lệnh `aws` trong Bash cũng dùng role chỉ xem. Rồi thêm vào `.claude/settings.json`, đổi `aws-mcp` nếu server của bạn tên khác:

```json
{
  "permissions": {
    "ask": [
      "mcp__aws-mcp__aws___run_script",
      "mcp__aws-mcp__aws___get_presigned_url"
    ],
    "deny": ["Bash(aws *)"]
  }
}
```

`ask` bắt agent dừng lại cho bạn đọc script trước khi chạy. `deny` chặn lệnh `aws` trong Bash. Cả hai vẫn còn kẽ hở: một script Python gọi boto3 không khớp luật nào ở đây, và nó tự chọn được profile khác. Muốn chắc thì máy bạn không nên có sẵn quyền quản trị lúc agent làm việc. Cho profile `default` một user hẹp, chỉ đủ assume role. Quyền rộng để ở profile riêng, cần mới đăng nhập, xong thì thoát.

## Tự chạy lệnh ghi và xem lại lời gọi bằng CloudTrail

Cần tạo hay sửa gì thì để agent viết lệnh hoặc code Terraform, bạn đọc, rồi tự chạy bằng profile của mình.

Muốn biết agent đã làm gì thì xem CloudTrail. Lời gọi qua MCP có `aws-mcp.amazonaws.com` ở trường `invokedBy`, nhưng AWS xếp chúng vào data event, nên phải bật ghi data event trên trail mới thấy. Lệnh chạy trong Bash thì không có dấu này. Lúc đó role riêng lại có ích: thấy `AgentReadOnly` là biết của agent.

## Lỗi hay gặp khi cài Agent Toolkit

| Bạn thấy | Vì sao | Sửa |
|---|---|---|
| `AgentToolkit is only available in us-east-1` | Profile đang ở region khác | Thêm `--region us-east-1` vào lệnh `aws agent-toolkit` |
| `No AWS credentials available` | Proxy không thấy credential | `aws login`, hoặc thêm `--profile` sau URL |
| `ExpiredTokenException` | Phiên đăng nhập hết hạn | `aws login` lại, rồi khởi động lại Claude Code |
| `InvalidSignatureException` | Hay do đồng hồ máy lệch | Chỉnh giờ, lệch tối đa 5 phút so với AWS |
| Agent thấy tài nguyên lạ | Nhầm profile hoặc account | Hỏi lại `sts get-caller-identity` |

## Trả lời phỏng vấn về quyền AWS của AI agent

Đã tự làm trên account cá nhân thì kể đúng như vậy:

> "Em có thử nối Claude Code với AWS qua Agent Toolkit, trên account cá nhân. Em tạo riêng cho nó một role chỉ xem, kiểm tra bằng `sts get-caller-identity`, và bắt nó hỏi trước khi chạy script. Phần ghi thì em đọc rồi tự chạy. Em chưa dùng cách này trên production."

Mới đọc thì nói là mới đọc. Câu hỏi tiếp theo thường là "sao không dùng key admin cho nhanh?". Agent dùng được mọi quyền của key đó, và nó làm sai cũng nhanh như làm đúng. Dặn nó cẩn thận thì không chặn được gì, quyền phải chặn ở IAM. Nên ôn trước [user, role và policy khác nhau thế nào](https://steelreed.com/interview/devops/aws-iam-user-role-policy/) và [cách đăng nhập AWS CLI an toàn](https://steelreed.com/interview/devops/aws-cli-daily-commands/).

## Tham khảo

- [Agent Toolkit for AWS: AWS CLI](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html)
- [Setting up the AWS MCP Server](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/getting-started-aws-mcp-server.html)
- [Understanding IAM for Managed AWS MCP Servers](https://aws.amazon.com/blogs/security/understanding-iam-for-managed-aws-mcp-servers/)
- [Secure AI agent access patterns to AWS resources using MCP](https://aws.amazon.com/blogs/security/secure-ai-agent-access-patterns-to-aws-resources-using-model-context-protocol/)
- [Claude Code: Configure permissions](https://code.claude.com/docs/en/permissions)
