# One AWS CLI command per line. The sandbox already points the CLI at the emulator (us-east-1).
aws s3api create-bucket --bucket sr-lab-assets

# TODO: turn on versioning

# TODO: block public access (all 4 flags)
