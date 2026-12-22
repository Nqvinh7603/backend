---
title: "Cho Claude Code làm việc với AWS an toàn: cài Agent Toolkit for AWS bằng AWS CLI"
description: "Agent Toolkit for AWS gồm skill, AWS MCP Server và lệnh trong AWS CLI. Cách cài với Claude Code, cách kiểm tra, vì sao nên dùng role chỉ đọc riêng cho agent, các lỗi hay gặp và cách kể lại khi phỏng vấn."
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
```mermaid
flowchart LR
  A["Claude Code"] --> P["MCP Proxy: ký SigV4"]
  P --> M["AWS MCP Server"]
  M --> I{"IAM: role cho phép?"}
  I -->|"có"| S["Dịch vụ AWS"]
  I -->|"không"| X["AccessDenied"]
```

- **Agent Toolkit for AWS** nối coding agent với AWS. Nó không phải agent và không cấp thêm quyền nào.
- Cần **AWS CLI 2.35.0 trở lên**. Lệnh cài chính: `aws configure agent-toolkit`.
- Cho agent một **role chỉ đọc riêng**, đừng đưa key admin.
- Chạy `aws sts get-caller-identity` trước, và **đọc script trước khi duyệt**.
- Chặn quyền ở IAM. Điều kiện dành cho MCP **không chặn** agent gọi `aws` qua Bash.

**Đọc tiếp nếu:** bạn muốn agent xem hạ tầng AWS giúp mà không lo nó xoá nhầm.
:::

## 1. Nó gồm những gì

Ba phần bạn sẽ gặp trong bài này:

| Phần | Làm gì |
|---|---|
| **Skill** | Hướng dẫn từng bước do AWS viết, agent chỉ nạp khi cần |
| **AWS MCP Server** | Server do AWS vận hành. Agent dùng nó để tra tài liệu và gọi API AWS |
| **Lệnh AWS CLI** | `aws configure agent-toolkit` để cài, `aws agent-toolkit` để quản lý skill |

AWS MCP Server có hai nhóm tool:

- **Tra cứu**, như `aws___search_documentation` và `aws___retrieve_skill`. Tìm tài liệu và skill không cần đăng nhập AWS.
- **Gọi API**, chính là `aws___run_script`: chạy một đoạn Python trong sandbox bằng quyền IAM của bạn. `aws___get_presigned_url` tạo link tải file lên hoặc xuống S3.

AWS công bố AWS MCP Server chạy chính thức (GA) tháng 5/2026. Bộ công cụ không tính thêm phí, bạn chỉ trả tiền tài nguyên AWS mà agent tạo hoặc dùng tới.

## 2. Chuẩn bị role chỉ đọc

Làm bước này trước khi cài. Trình cài đặt dùng credential AWS **mặc định** trên máy, mà credential đó thường là quyền rộng nhất bạn có.

Tạo một role tên `AgentReadOnly`, cho phép user của bạn assume, rồi gắn policy có sẵn của AWS:

```bash
aws iam attach-role-policy \
  --role-name AgentReadOnly \
  --policy-arn arn:aws:iam::aws:policy/job-function/ViewOnlyAccess
```

`ViewOnlyAccess` cho liệt kê và xem cấu hình, không cho đọc dữ liệu bên trong. `ReadOnlyAccess` rộng hơn, chỉ dùng khi agent thật sự cần đọc dữ liệu.

Thêm profile vào `~/.aws/config`:

```ini
[profile agent-readonly]
role_arn = arn:aws:iam::<ACCOUNT_ID>:role/AgentReadOnly
source_profile = default
region = ap-southeast-1
```

Kiểm tra mình đang là ai:

```bash
aws sts get-caller-identity --profile agent-readonly
```

`Arn` phải có tên role `AgentReadOnly`. Thấy tên khác thì dừng lại và sửa profile.

## 3. Cài đặt

**Bước 1. Kiểm tra version.** Thấp hơn 2.35.0 thì cập nhật AWS CLI.

```bash
aws --version
```

**Bước 2. Chạy trình cài đặt.** Nó tìm các agent có trên máy, cài skill mặc định và cấu hình AWS MCP Server.

```bash
aws configure agent-toolkit
```

Đừng thêm `--yes` ở lần đầu. Cờ này bỏ qua mọi câu hỏi: chọn hết agent tìm thấy và bật tự cập nhật skill. Skill được cài cho cả máy, không theo từng project.

**Bước 3. Trỏ MCP server vào profile chỉ đọc.** Xem server đã cấu hình:

```bash
claude mcp list
```

Mở cấu hình của server AWS, thêm `--profile agent-readonly` ngay sau URL. Nếu muốn tự khai từ đầu thay vì dùng trình cài đặt, cài `uv` rồi chạy:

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

**Bước 4.** Khởi động lại Claude Code để nạp cấu hình mới.

Còn một cách đăng nhập khác là OAuth qua trình duyệt, không cần `uv`. Bài này dùng SigV4 vì tài liệu AWS khuyên dùng cho agent chạy trong terminal, và nó cho chọn profile lẫn region mặc định.

## 4. Kiểm tra đã chạy

Xem kho skill. Lệnh này chỉ đọc danh mục, không đụng tới tài nguyên của bạn:

```bash
aws agent-toolkit search-skills --search-query serverless --region us-east-1
aws agent-toolkit get-skill-metadata --skill-name aws-serverless --region us-east-1
aws agent-toolkit list-installed-skills --region us-east-1
```

Sau đó mở Claude Code:

1. Gõ `/mcp`, server AWS phải ở trạng thái đã kết nối.
2. Hỏi: "What AWS Regions are available?". Câu này thử phần tra cứu.
3. Hỏi: "Dùng AWS MCP Server gọi sts get-caller-identity và cho tôi xem Arn". Câu này thử phần gọi API, và cho biết agent đang dùng role nào.

## 5. Giữ an toàn

**Coi như mọi quyền đã cấp đều có thể bị dùng.** AWS khuyên như vậy, vì agent có thể hiểu sai yêu cầu hoặc bị prompt injection. Role không có quyền xoá thì agent không xoá được, dù gọi bằng đường nào.

**Tách agent với người.** AWS MCP Server gắn hai khoá điều kiện vào mọi request: `aws:ViaAWSMCPService` và `aws:CalledViaAWSMCP`. Policy dưới đây cấm xoá S3 khi request đi qua MCP, còn bạn tự gọi thì không bị ảnh hưởng:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "DenyDeleteWhenAccessedViaMCP",
    "Effect": "Deny",
    "Action": ["s3:DeleteObject", "s3:DeleteBucket"],
    "Resource": "*",
    "Condition": { "Bool": { "aws:ViaAWSMCPService": "true" } }
  }]
}
```

:::pitfall[Agent vẫn còn đường thứ hai: Bash]
Claude Code chạy được lệnh shell. Nếu nó gõ `aws s3 rm` trong Bash, request đi thẳng tới AWS bằng credential trên máy bạn. Request đó không có khoá điều kiện của MCP, nên policy ở trên không chặn. Chỉ quyền hẹp trên chính credential mới chặn được cả hai đường.
:::

**Bắt agent hỏi trước khi chạy.** Thêm vào `.claude/settings.json`, đổi `aws-mcp` nếu server của bạn tên khác:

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

Mỗi lần được hỏi, đọc script rồi mới đồng ý. Luật `deny` này không bắt được một script Python tự gọi boto3 trong Bash, nên nó chỉ là lớp phụ. Lớp chính vẫn là IAM.

**Khi cần ghi**, để agent viết ra lệnh hoặc code Terraform, bạn đọc, rồi tự chạy bằng profile của mình.

**Xem lại bằng CloudTrail.** Lời gọi qua MCP có `aws-mcp.amazonaws.com` ở các trường `invokedBy`, `sourceIPAddress` và `userAgent`. AWS xếp chúng vào **data event**, nên phải bật ghi data event trên trail. Trang Event history chỉ hiện management event.

## 6. Lỗi hay gặp

Tìm theo thông báo lỗi hoặc dấu hiệu:

| Dấu hiệu | Nguyên nhân | Cách sửa |
|---|---|---|
| `AgentToolkit is only available in us-east-1` | Profile đang ở region khác | Thêm `--region us-east-1` vào lệnh `aws agent-toolkit` |
| `No AWS credentials available` | Proxy không thấy credential | `aws login`, hoặc thêm `--profile` sau URL |
| `ExpiredTokenException` | Phiên đăng nhập hết hạn | `aws login` lại, rồi khởi động lại Claude Code |
| `InvalidSignatureException` | Hay do đồng hồ máy lệch | Chỉnh giờ, lệch tối đa 5 phút so với AWS |
| Agent báo không có tài nguyên nào | Đang nhìn nhầm region | Đặt `AWS_REGION`; không đặt thì mặc định là `us-east-1` |
| Agent thấy tài nguyên lạ | Nhầm profile hoặc account | Chạy lại `sts get-caller-identity` |

Hai loại region dễ lẫn: lệnh `aws agent-toolkit` chỉ chạy ở `us-east-1`, còn AWS MCP Server có ở 8 region, gồm cả Singapore. Region trong URL là nơi đặt MCP server. `AWS_REGION` mới là nơi agent tìm tài nguyên.

## 7. Nói gì khi phỏng vấn

Chỉ kể phần bạn đã làm. Câu mẫu 30 giây, dùng khi bạn **đã tự làm** các bước trên ở account cá nhân:

> "Em có thử nối Claude Code với AWS qua Agent Toolkit, trên account cá nhân. Agent gọi AWS qua AWS MCP Server và vẫn bị IAM kiểm quyền như bình thường. Em tạo riêng cho nó một role chỉ xem, kiểm tra bằng `sts get-caller-identity`, và bắt nó hỏi trước khi chạy script. Phần ghi thì em tự đọc rồi tự chạy. Em chưa dùng cách này trên production."

Nếu **mới chỉ đọc**, nói thẳng:

> "Em mới đọc tài liệu, chưa tự cài. Điều em rút ra là quyền phải chặn ở IAM, không trông vào việc dặn agent."

**"Sao không dùng luôn key admin cho nhanh?"**
Agent dùng được mọi quyền của key đó. Nó hiểu sai một câu là có thể xoá nhầm, và làm rất nhanh. Role chỉ đọc giới hạn thiệt hại từ đầu.

**"Làm sao biết thao tác nào do agent làm?"**
Gọi qua MCP thì CloudTrail ghi `invokedBy` là `aws-mcp.amazonaws.com`, với điều kiện đã bật data event. Agent gọi `aws` trong Bash thì không có dấu này, nên một role riêng cho agent giúp phân biệt rõ hơn.

**"MCP server có làm agent mạnh quyền hơn không?"**
Không. Nó chuyển request bằng credential của bạn, dịch vụ đích vẫn kiểm policy IAM. Policy cấm thì request bị từ chối.

Ôn thêm:

- [IAM là gì, user, role và policy khác nhau thế nào](https://steelreed.com/interview/devops/aws-iam-user-role-policy/)
- [STS AssumeRole hoạt động thế nào](https://steelreed.com/interview/devops/aws-sts-assume-role-cross-account-oidc/)
- [AWS CLI: lệnh dùng hằng ngày và cách đăng nhập an toàn](https://steelreed.com/interview/devops/aws-cli-daily-commands/)

## Tham khảo

- [Agent Toolkit for AWS: AWS CLI](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html)
- [Setting up the AWS MCP Server](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/getting-started-aws-mcp-server.html)
- [Understanding IAM for Managed AWS MCP Servers](https://aws.amazon.com/blogs/security/understanding-iam-for-managed-aws-mcp-servers/)
- [Secure AI agent access patterns to AWS resources using MCP](https://aws.amazon.com/blogs/security/secure-ai-agent-access-patterns-to-aws-resources-using-model-context-protocol/)
- [Claude Code: Configure permissions](https://code.claude.com/docs/en/permissions)
