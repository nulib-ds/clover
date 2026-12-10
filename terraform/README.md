# The docs site's infrastructure

The docs site is an S3 bucket behind CloudFront, at `clover.iiif.library.northwestern.edu`,
in the AWS account the `production` profile signs in to. Terraform describes all of it:
the bucket, the certificate, the DNS record, the distribution and its two functions,
`rewrite.js` and `response-headers.js`. The site's files are deployed by GitHub Actions
(`.github/workflows/deploy-s3.yml`), never by Terraform.

## Before the next apply

Two changes were made in AWS by hand, so Terraform's record of the site (its state, last
written 2026-10-28) does not hold them:

- The response headers policy became `Managed-CORS-with-preflight-and-SecurityHeadersPolicy`
  in the console on 2026-11-16 (`CORS.md`), and `main.tf` was changed to match. Nothing to
  do: Terraform reads the live distribution before it plans.
- The function `clover-iiif-library-northwestern-edu-response-headers` was created with the
  AWS CLI on 2026-12-10 and attached to the distribution as `viewer-response`. Terraform
  does not know it exists: an apply would try to create it, and AWS would refuse, as the
  name is taken. **Import it first** (step 3 below), once.

Once the import is done and an apply has gone through, delete this section.

## Applying

Terraform 1.7.4 wrote the state; any 1.5 or later reads it.

1. Install Terraform and sign in:

   ```bash
   brew install hashicorp/tap/terraform
   ```

   ```bash
   aws sso login --profile production
   ```

2. Set up the folder. The state is `clover-site.tfstate` in the `nulterra-state-sandbox`
   bucket (us-east-1), and the site's name comes from two variables:

   ```bash
   cd terraform && export AWS_PROFILE=production && terraform init -backend-config="bucket=nulterra-state-sandbox" -backend-config="region=us-east-1"
   ```

   ```bash
   printf 'hostname    = "clover"\ndomain_name = "iiif.library.northwestern.edu"\n' > terraform.tfvars
   ```

   `terraform.tfvars` is ignored by Git.

3. Import the function made by hand (once, see above):

   ```bash
   terraform import aws_cloudfront_function.response_headers clover-iiif-library-northwestern-edu-response-headers
   ```

4. Plan, and read it before applying:

   ```bash
   terraform plan -out=apply.tfplan
   ```

   After the import, expect at most an update to the rewrite function's code (its live copy
   differs from `rewrite.js` by one word in a comment). The distribution should show no
   change. Anything you did not expect: stop and find out why.

5. Apply that plan:

   ```bash
   terraform apply apply.tfplan
   ```

   Git ignores `*.tfplan`. The `terraform.plan` it tracks is the first apply's, from
   2026-10-28, kept as it was: never apply it.

## Check it

```bash
curl -sS -o /dev/null -D - -H "Priority: u=1, i" https://clover.iiif.library.northwestern.edu/index.txt | grep -iE "x-robots-tag|access-control"
```

It prints `x-robots-tag: noindex` and `access-control-allow-origin: *`. A page's Markdown
(`/docs/items.md`) has a `link: <…/docs/items>; rel="canonical"` header instead.
