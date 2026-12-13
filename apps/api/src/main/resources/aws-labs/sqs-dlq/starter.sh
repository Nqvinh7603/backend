aws sqs create-queue --queue-name orders-dlq

# TODO: keep DLQ messages 14 days (MessageRetentionPeriod)

# TODO: queue orders, VisibilityTimeout 60, RedrivePolicy -> orders-dlq after 3 receives
aws sqs create-queue --queue-name orders
