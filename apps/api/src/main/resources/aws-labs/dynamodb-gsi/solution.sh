set -e
aws dynamodb create-table --table-name Orders \
  --attribute-definitions AttributeName=orderId,AttributeType=S AttributeName=customerId,AttributeType=S \
  --key-schema AttributeName=orderId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --global-secondary-indexes '[{
    "IndexName": "byCustomer",
    "KeySchema": [{ "AttributeName": "customerId", "KeyType": "HASH" }],
    "Projection": { "ProjectionType": "ALL" }
  }]'

# A new table is CREATING for a while; writing before ACTIVE fails.
aws dynamodb wait table-exists --table-name Orders

aws dynamodb put-item --table-name Orders \
  --item '{"orderId":{"S":"o-1"},"customerId":{"S":"c-42"},"total":{"N":"120"}}'
aws dynamodb get-item --table-name Orders --key '{"orderId":{"S":"o-1"}}'
