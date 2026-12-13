aws dynamodb create-table --table-name Orders \
  --attribute-definitions AttributeName=orderId,AttributeType=S \
  --key-schema AttributeName=orderId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
# TODO: the GSI byCustomer (customerId)

# TODO: wait until ACTIVE, then put the item o-1 / c-42 / 120
