# The aws provider is preconfigured in provider.tf (it points at the emulator). Do not declare it here.

variable "vpc_cidr" {
  type    = string
  default = "10.10.0.0/16"
}

resource "aws_vpc" "main" {
  cidr_block = var.vpc_cidr
  tags       = { Name = "tf-vpc" }
}

# TODO: aws_subnet with cidrsubnet(var.vpc_cidr, 8, 1)

# TODO: aws_security_group tf-web-sg: inbound TCP 443 from 0.0.0.0/0 only

# TODO: output "vpc_id"
