output "site_url" {
  description = "Public URL of the site."
  value       = "https://${local.fqdn}"
}

output "fqdn" {
  description = "Fully qualified host name of the site."
  value       = local.fqdn
}

output "bucket_name" {
  description = "Name of the S3 bucket holding the built site."
  value       = aws_s3_bucket.site.id
}

output "bucket_arn" {
  description = "ARN of the S3 bucket holding the built site."
  value       = aws_s3_bucket.site.arn
}

output "distribution_id" {
  description = "CloudFront distribution id, for cache invalidation after a deploy."
  value       = aws_cloudfront_distribution.site.id
}

output "distribution_domain_name" {
  description = "CloudFront's own domain name for the distribution."
  value       = aws_cloudfront_distribution.site.domain_name
}

output "zone_id" {
  description = "Route 53 hosted zone the record was written to."
  value       = data.aws_route53_zone.site.zone_id
}

output "mcp_url" {
  description = "The address of Clover's MCP service."
  value       = "https://${local.fqdn}/mcp"
}

output "mcp_function_name" {
  description = "The MCP service's function: the repository's MCP_FUNCTION_NAME, which the deploy reads."
  value       = aws_lambda_function.mcp.function_name
}

output "mcp_deploy_role_arn" {
  description = "The role Deploy MCP takes, in the repository's mcp environment: the repository's MCP_AWS_ROLE_ARN."
  value       = aws_iam_role.mcp_deploy.arn
}

output "mcp_web_acl_id" {
  description = "The MCP service's WAF, by its id, which a list of the addresses past its rate rule's line asks for."
  value       = aws_wafv2_web_acl.mcp.id
}

output "mcp_alerts_topic_arn" {
  description = "The topic the MCP service's alarm tells, whose email subscription must be confirmed."
  value       = aws_sns_topic.mcp_alerts.arn
}

output "mcp_log_group" {
  description = "The MCP service's log: a line for each call, read of the web and client that connects, and its faults (README.md, \"What it records\")."
  value       = aws_cloudwatch_log_group.mcp.name
}

output "mcp_dashboard_url" {
  description = "The MCP service's dashboard in the AWS console, its last 7 days, once signed in to the account."
  value       = "https://${aws_cloudwatch_log_group.mcp.region}.console.aws.amazon.com/cloudwatch/home?region=${aws_cloudwatch_log_group.mcp.region}#dashboards/dashboard/${aws_cloudwatch_dashboard.mcp.dashboard_name}"
}
