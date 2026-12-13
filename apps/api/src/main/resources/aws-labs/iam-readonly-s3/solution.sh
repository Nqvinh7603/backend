set -e
aws iam create-user --user-name report-bot

# ListBucket works on the bucket ARN, GetObject on its objects (bucket/*). Nothing else.
aws iam create-policy --policy-name ReportsReadOnly --policy-document '{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::sr-reports" },
    { "Effect": "Allow", "Action": "s3:GetObject", "Resource": "arn:aws:s3:::sr-reports/*" }
  ]
}'

aws iam attach-user-policy --user-name report-bot \
  --policy-arn arn:aws:iam::000000000000:policy/ReportsReadOnly
