set -e
aws s3api create-bucket --bucket sr-lab-assets

# Keeps every version of every object: a delete or an overwrite can be undone.
aws s3api put-bucket-versioning --bucket sr-lab-assets \
  --versioning-configuration Status=Enabled

# The last guard: S3 refuses public ACLs and public bucket policies on this bucket.
aws s3api put-public-access-block --bucket sr-lab-assets \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
