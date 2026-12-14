terraform {
  required_version = ">= 1.5"

  backend "s3" {
    key = "clover-site.tfstate"
  }

  required_providers {
    # 6.49 or later: the MCP service's function runs on Node.js 24 (6.21), its URL is
    # given the permissions a URL open to anyone needs as it is made (6.28, `mcp.tf`),
    # the bucket's encryption reads as S3 now sets it, with no change to plan (6.40),
    # and the site's CloudFront functions take the default tags, `Component` too (6.49).
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.49"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  default_tags {
    tags = local.tags
  }
}

locals {
  environment_name = "production"
  fqdn             = "${var.hostname}.${var.domain_name}"

  # Every Clover resource carries `Component = clover`, so budgets can follow it (Mat,
  # 2026-12-14: "`clover` is the tag for all clover things, including what already
  # exists.", then "make it a rule for tag to always be `clover`"). The provider gives
  # these to every resource, merged after `tags`, which never overrides them, and no
  # resource sets `Component`: `mcp.tf` tells the MCP service apart by `Service`.
  tags = merge(
    var.tags,
    {
      Component = "clover",
      Git       = "github.com/nulib-ds/clover",
      Project   = "Clover"
    }
  )
}

data "aws_route53_zone" "site" {
  name         = var.domain_name
  private_zone = false
}

resource "aws_s3_bucket" "site" {
  bucket = local.fqdn
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket = aws_s3_bucket.site.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "site" {
  bucket = aws_s3_bucket.site.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "site" {
  bucket = aws_s3_bucket.site.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "site" {
  bucket = aws_s3_bucket.site.id

  versioning_configuration {
    status = "Enabled"
  }
}

# The bucket stays private; CloudFront reaches it through an origin access control.
resource "aws_cloudfront_origin_access_control" "site" {
  name                              = local.fqdn
  description                       = "Origin access control for ${local.fqdn}"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

data "aws_iam_policy_document" "site" {
  statement {
    sid       = "AllowCloudFrontRead"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = data.aws_iam_policy_document.site.json

  depends_on = [aws_s3_bucket_public_access_block.site]
}

resource "aws_acm_certificate" "site_certificate" {
  domain_name       = local.fqdn
  validation_method = "DNS"
}

resource "aws_route53_record" "site_certificate_validation" {
  for_each = {
    for dvo in aws_acm_certificate.site_certificate.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      type   = dvo.resource_record_type
      record = dvo.resource_record_value
    }
  }

  zone_id = data.aws_route53_zone.site.zone_id
  name    = each.value.name
  type    = each.value.type
  ttl     = 60
  records = [each.value.record]
}

resource "aws_acm_certificate_validation" "site_certificate_validation" {
  certificate_arn         = aws_acm_certificate.site_certificate.arn
  validation_record_fqdns = [for record in aws_route53_record.site_certificate_validation : record.fqdn]
}

# S3 behind an origin access control serves keys, not directories: a page's address
# has to be put back to its file. See `rewrite.js`.
resource "aws_cloudfront_function" "rewrite" {
  name    = "${replace(local.fqdn, ".", "-")}-rewrite"
  runtime = "cloudfront-js-2.0"
  comment = "Static-export URLs to S3 keys for ${local.fqdn}"
  publish = true
  code    = file("${path.module}/rewrite.js")
}

# What search engines need to know of the copies agents read: a page's Markdown names its
# HTML page as canonical, and `llms.txt` and `llms-full.txt` are noindex. The site's
# address goes before the code, so the function reads the host defined here. See
# `response-headers.js`.
resource "aws_cloudfront_function" "response_headers" {
  name    = "${replace(local.fqdn, ".", "-")}-response-headers"
  runtime = "cloudfront-js-2.0"
  comment = "Canonical and noindex headers for agent copies on ${local.fqdn}"
  publish = true
  code    = "var SITE = \"https://${local.fqdn}\";\n${file("${path.module}/response-headers.js")}"
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

# Clover's MCP service (`mcp.tf`): never cached, and handed every header a client sent
# but Host, as its function URL answers to its own.
data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_but_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

# The security headers, and CORS open to any origin: the mocks and the 3.x fixtures are
# IIIF resources published for any viewer to open, which needs CORS. The preflight
# policy, not `Managed-CORS-and-SecurityHeadersPolicy`, which sends no CORS header to a
# browser's `fetch()`. See `CORS.md`.
data "aws_cloudfront_response_headers_policy" "security" {
  name = "Managed-CORS-with-preflight-and-SecurityHeadersPolicy"
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  is_ipv6_enabled     = true
  comment             = local.fqdn
  default_root_object = var.index_document
  price_class         = var.price_class
  aliases             = [local.fqdn]

  # The MCP service's small WAF (`mcp.tf`). It is the whole distribution's, as CloudFront
  # takes one, and its rules look at `/mcp` alone, but for the addresses blocked by hand.
  web_acl_id = aws_wafv2_web_acl.mcp.arn

  origin {
    origin_id                = "s3-${aws_s3_bucket.site.id}"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  # Clover's MCP service (`mcp.tf`): its function URL, which answers only with the
  # header CloudFront adds. It has 60 seconds to answer, past the 30 the service's own
  # reads of the web give up at, and within the function's 90.
  origin {
    origin_id   = "mcp"
    domain_name = local.mcp_origin

    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "https-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 60
      origin_keepalive_timeout = 5
    }

    custom_header {
      name  = "x-clover-from-cloudfront"
      value = random_password.mcp_from_cloudfront.result
    }
  }

  default_cache_behavior {
    target_origin_id           = "s3-${aws_s3_bucket.site.id}"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.rewrite.arn
    }

    # Beside the headers policy, which it leaves as it is (CORS and security headers).
    function_association {
      event_type   = "viewer-response"
      function_arn = aws_cloudfront_function.response_headers.arn
    }
  }

  # `/mcp` alone goes to the MCP service: every method, as MCP's requests are POSTs,
  # never cached. No function and no headers policy: the site's rewrite is the site's,
  # and the service answers no browser's CORS request.
  ordered_cache_behavior {
    path_pattern             = "/mcp"
    target_origin_id         = "mcp"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = false
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_but_host.id
  }

  # The site is a static export: a missing path is served the exported 404 page,
  # which forwards URLs that moved. The MCP service seldom answers 403 or 404 (a
  # session it never opened, or a browser's origin it refuses), so its clients seldom
  # meet the page in their place.
  custom_error_response {
    error_code            = 403
    response_code         = 404
    response_page_path    = "/${var.error_document}"
    error_caching_min_ttl = 60
  }

  custom_error_response {
    error_code            = 404
    response_code         = 404
    response_page_path    = "/${var.error_document}"
    error_caching_min_ttl = 60
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate.site_certificate.arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
}

resource "aws_route53_record" "site" {
  for_each = toset(["A", "AAAA"])

  zone_id = data.aws_route53_zone.site.zone_id
  name    = local.fqdn
  type    = each.key

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}
