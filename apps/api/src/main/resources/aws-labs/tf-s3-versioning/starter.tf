# The aws provider is preconfigured in provider.tf (it points at the emulator). Do not declare it here.

resource "aws_s3_bucket" "state" {
  bucket = "sr-tf-state"
}

# TODO: aws_s3_bucket_versioning (Enabled)

# TODO: aws_s3_bucket_public_access_block (all 4 flags true)
