set -e
aws s3api create-bucket --bucket sr-lab-logs

aws s3api put-bucket-lifecycle-configuration --bucket sr-lab-logs --lifecycle-configuration '{
  "Rules": [{
    "ID": "archive-logs",
    "Status": "Enabled",
    "Filter": { "Prefix": "logs/" },
    "Transitions": [{ "Days": 30, "StorageClass": "GLACIER" }],
    "Expiration": { "Days": 365 }
  }]
}'
