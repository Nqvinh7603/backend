# Cấu hình sẵn của sandbox (học viên không sửa file này): provider aws trỏ vào AWS giả lập trong cùng container.
# Khoá và chứng chỉ của emulator đọc từ AWS_SHARED_CREDENTIALS_FILE / AWS_CA_BUNDLE (worker.sh đặt).
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "5.100.0"
    }
  }
}

provider "aws" {
  region                      = "us-east-1"
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  s3_use_path_style           = true

  endpoints {
    dynamodb = "https://127.0.0.1:9297"
    ec2      = "https://127.0.0.1:9297"
    iam      = "https://127.0.0.1:9297"
    lambda   = "https://127.0.0.1:9297"
    s3       = "https://127.0.0.1:9297"
    sqs      = "https://127.0.0.1:9297"
    sts      = "https://127.0.0.1:9297"
  }
}
