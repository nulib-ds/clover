# Clover's MCP service: Clover for MCP servers, answering for everyone at
# https://<site>/mcp, so a person adds Clover to an assistant with the address alone
# (Mat, 2026-12-13: "do it. make sure we keep it simple and bullet proof."). One Lambda
# function behind the site's CloudFront at that one path (`main.tf`), with a small WAF
# in front of it (below): no database, no other service. The function's code is never
# Terraform's: the deploy puts each release npm has on it, and moves its alias `live`
# only once the release answers (`.github/workflows/deploy-mcp.yml`,
# `packages/clover/mcp/build/deploy.mjs`). Until the first deploy it answers 503. See
# README.md, "Clover's MCP service".

locals {
  mcp_name = "${replace(local.fqdn, ".", "-")}-mcp"

  # The service's resources are told apart by `Service`, which its budget finds its costs
  # by. The `Component = clover` every Clover resource carries comes from the provider
  # (`main.tf`), and nothing here sets it.
  mcp_tags = { Service = "mcp" }

  # The function URL's host, which CloudFront passes `/mcp` on to.
  mcp_origin = trimsuffix(trimprefix(aws_lambda_function_url.mcp.function_url, "https://"), "/")

  # What each of the WAF's rules looks at: the service's path, and any under it.
  mcp_path = "/mcp"

  # The WAF's rate rule, by the name its alarm finds its count by.
  mcp_rate_rule = "rate-per-address"
}

# The value of the header CloudFront adds to each request it passes on. The function
# answers nothing without it, so its URL, public as every function URL is, is of use
# through CloudFront alone.
resource "random_password" "mcp_from_cloudfront" {
  length  = 48
  special = false
}

# What the function runs until the first deploy: word that the service is not there
# yet. The deploy replaces it, and Terraform leaves the code the deploy put there. Its
# answer is written, then the stream ended, as `lambda.ts` does it: the runtime sends
# the status and headers ahead of the first `write`.
data "archive_file" "mcp_placeholder" {
  type        = "zip"
  output_path = "${path.module}/mcp-placeholder.zip"

  source {
    filename = "lambda.mjs"
    content  = <<-EOT
      export const handler = awslambda.streamifyResponse(async (event, stream) => {
        const answer = awslambda.HttpResponseStream.from(stream, {
          statusCode: 503,
          headers: { "content-type": "application/json" },
        });
        answer.write(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32000, message: "Service unavailable." },
            id: null,
          }),
        );
        answer.end();
      });
    EOT
  }
}

data "aws_iam_policy_document" "mcp_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "mcp" {
  name               = local.mcp_name
  assume_role_policy = data.aws_iam_policy_document.mcp_assume.json
  tags               = local.mcp_tags
}

# Its log, and nothing else of AWS: the service reads only the public web.
data "aws_iam_policy_document" "mcp_logs" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.mcp.arn}:*"]
  }
}

resource "aws_iam_role_policy" "mcp_logs" {
  name   = "logs"
  role   = aws_iam_role.mcp.id
  policy = data.aws_iam_policy_document.mcp_logs.json
}

# A line for each call, each read of the web for the viewer app and each client that
# connects, at INFO, and the service's faults, at ERROR, kept a year (Mat, 2026-12-18:
# "A log line per call", "1 year"). A line says what was asked in Clover's own words,
# and never what a client sent whole: no address but its host, no resource, no words of
# a person's but a need Clover had nothing for, cut short and dropped where it holds an
# address, an email or a long number (`packages/clover/mcp/src/record.ts`).
resource "aws_cloudwatch_log_group" "mcp" {
  name              = "/aws/lambda/${local.mcp_name}"
  retention_in_days = 365
  tags              = local.mcp_tags
}

# What the log answers: how often each tool is called and how well, what was asked, by
# which app, of which collections, and how long it took. Each is a query saved in Logs
# Insights, in its folder "Clover MCP", and a view on the dashboard Clover-MCP, over the
# last 7 days (Mat, 2026-12-18: "Dashboard and saved queries"). A field is the record's
# (`message.tool`), each listed in `record.ts`'s `FIELDS`, which a test holds these to;
# a list (what was asked, its hosts) is read by `unnest`.
locals {
  mcp_views = [
    {
      name  = "Calls an hour"
      view  = "timeSeries"
      width = 12
      query = <<-EOT
        filter message.event = "call"
        | stats count(*) as calls by bin(1h)
      EOT
    },
    {
      name  = "Calls by tool and outcome"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call"
        | fields message.tool as tool, message.outcome as outcome
        | stats count(*) as calls by tool, outcome
        | sort calls desc
      EOT
    },
    {
      name  = "What was asked"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call"
        | fields jsonParse(@message) as line
        | unnest line.message.asked into asked
        | filter ispresent(asked)
        | stats count(*) as calls by asked
        | sort calls desc
        | limit 100
      EOT
    },
    {
      name  = "Needs Clover had nothing for"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call" and message.unmatched > 0
        | fields jsonParse(@message) as line
        | unnest line.message.unmatchedWords into words
        | filter ispresent(words)
        | stats count(*) as calls by words
        | sort calls desc
        | limit 100
      EOT
    },
    {
      name  = "Resources by host"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call"
        | fields jsonParse(@message) as line
        | unnest line.message.hosts into host
        | filter ispresent(host)
        | stats count(*) as calls by host
        | sort calls desc
        | limit 100
      EOT
    },
    {
      name  = "Layouts"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call" and message.outcome = "ok" and message.tool != "clover_suggest_layout"
        | fields message.tool as tool, message.layout as layout, message.template as template
        | stats count(*) as calls by tool, layout, template
        | sort calls desc
      EOT
    },
    {
      name  = "Parts in layouts"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call" and message.outcome = "ok"
        | fields jsonParse(@message) as line
        | unnest line.message.parts into part
        | filter ispresent(part)
        | stats count(*) as calls by part
        | sort calls desc
      EOT
    },
    {
      name  = "Time taken"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call" and message.outcome = "ok"
        | fields message.tool as tool, message.ms as ms
        | stats count(*) as calls, pct(ms, 50) as median_ms, pct(ms, 95) as slowest_twentieth_ms, max(ms) as longest_ms by tool
        | sort calls desc
      EOT
    },
    {
      name  = "Failures"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call" and message.outcome != "ok"
        | fields message.tool as tool, message.outcome as outcome, message.failure as failure, message.status as status
        | stats count(*) as calls by tool, outcome, failure, status
        | sort calls desc
      EOT
    },
    {
      name  = "Calls by app"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "call"
        | fields message.client as app, message.clientVersion as version, message.apps as shows_apps
        | stats count(*) as calls by app, version, shows_apps
        | sort calls desc
      EOT
    },
    {
      name  = "Connections"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "connect"
        | fields message.client as app, message.clientVersion as version, message.revision as revision, message.apps as shows_apps
        | stats count(*) as connections by app, version, revision, shows_apps
        | sort connections desc
      EOT
    },
    {
      name  = "Reads of the web for the viewer app"
      view  = "table"
      width = 12
      query = <<-EOT
        filter message.event = "read"
        | fields message.host as host, message.outcome as outcome, message.status as status, message.refused as refused, message.again as again, message.bytesOut as sent
        | stats count(*) as reads, max(again) as longest_wait_s, sum(sent) as bytes_sent by host, outcome, status, refused
        | sort reads desc
        | limit 100
      EOT
    },
    {
      name  = "Faults"
      view  = "table"
      width = 24
      query = <<-EOT
        filter level = "ERROR"
        | fields @timestamp, @message
        | sort @timestamp desc
        | limit 50
      EOT
    },
  ]
}

# Neither can be tagged (README.md, "Tags"). Their names are the account's: one service
# to an account.
resource "aws_cloudwatch_query_definition" "mcp" {
  for_each        = { for view in local.mcp_views : view.name => view.query }
  name            = "Clover MCP/${each.key}"
  log_group_names = [aws_cloudwatch_log_group.mcp.name]
  query_string    = trimspace(each.value)
}

resource "aws_cloudwatch_dashboard" "mcp" {
  dashboard_name = "Clover-MCP"
  dashboard_body = jsonencode({
    start          = "-P7D"
    periodOverride = "inherit"
    widgets = [for view in local.mcp_views : {
      type   = "log"
      width  = view.width
      height = 6
      properties = {
        title  = view.name
        region = aws_cloudwatch_log_group.mcp.region
        view   = view.view
        query  = "SOURCE '${aws_cloudwatch_log_group.mcp.name}' | ${trimspace(view.query)}"
      }
    }]
  })
}

# Node.js 24, as the package is built and tested on, on arm64. 1,024 MB holds the most
# one request needs, a file of 16 MiB read for the viewer app and answered as base64
# (about 500 MB, measured 2026-12-13). The timeouts nest: the service's reads of the
# web give up at 30 seconds, CloudFront waits 60 for an answer (`main.tf`), and the
# function 90, so each fails where it can say why.
resource "aws_lambda_function" "mcp" {
  function_name = local.mcp_name
  description   = "Clover for MCP servers, at https://${local.fqdn}/mcp"
  role          = aws_iam_role.mcp.arn
  runtime       = "nodejs24.x"
  architectures = ["arm64"]
  handler       = "lambda.handler"
  memory_size   = 1024
  timeout       = 90
  publish       = true

  filename         = data.archive_file.mcp_placeholder.output_path
  source_code_hash = data.archive_file.mcp_placeholder.output_base64sha256

  # The ceiling on what it can cost, and its switch: 0 turns it off.
  reserved_concurrent_executions = var.mcp_concurrency

  environment {
    variables = {
      CLOVER_FROM_CLOUDFRONT = random_password.mcp_from_cloudfront.result
    }
  }

  # INFO, for a line for each call; a version keeps the level it was published with, so
  # a change here reaches `live` with the next deploy (README.md, "A change to its
  # settings"). The runtime's own lines, a start and an end for each request, stay out.
  logging_config {
    log_format            = "JSON"
    log_group             = aws_cloudwatch_log_group.mcp.name
    application_log_level = "INFO"
    system_log_level      = "WARN"
  }

  tags = local.mcp_tags

  # The code is the deploy's.
  lifecycle {
    ignore_changes = [filename, source_code_hash]
  }

  depends_on = [aws_iam_role_policy.mcp_logs]
}

# The version the public address answers with. The deploy moves it, and moves it back
# where a release does not answer; to roll back by hand is to move it. Once the deploy
# has moved it, its description names the newest release made live, which the deploy
# reads, so Terraform leaves both to it.
resource "aws_lambda_alias" "mcp_live" {
  name             = "live"
  description      = "Moved by the deploy alone"
  function_name    = aws_lambda_function.mcp.function_name
  function_version = aws_lambda_function.mcp.version

  lifecycle {
    ignore_changes = [function_version, description]
  }
}

# Streamed: Lambda holds an answer handed it whole to 6 MB, and what the viewer app
# reads through the service comes to more. A URL open to anyone needs two permissions
# on `live`, since October 2025: to invoke the URL, and to invoke the function through
# the URL alone. The provider adds both as it makes the URL (6.28 and later, as
# `FunctionURLAllowPublicAccess` and `FunctionURLAllowInvokeAction`), so they are not
# written here, where the same statement's id would clash, and they stay if the URL is
# destroyed.
resource "aws_lambda_function_url" "mcp" {
  function_name      = aws_lambda_function.mcp.function_name
  qualifier          = aws_lambda_alias.mcp_live.name
  authorization_type = "NONE"
  invoke_mode        = "RESPONSE_STREAM"
}

# Mat hears of trouble without having to look: a request that failed, one turned away
# at the ceiling (throttled, while `mcp_concurrency` is too low for the people using
# it), or a fault the service logged, each within five minutes, by email.
resource "aws_sns_topic" "mcp_alerts" {
  name = "${local.mcp_name}-alerts"
  tags = local.mcp_tags
}

resource "aws_sns_topic_subscription" "mcp_alerts" {
  topic_arn = aws_sns_topic.mcp_alerts.arn
  protocol  = "email"
  endpoint  = var.mcp_alert_email
}

resource "aws_cloudwatch_log_metric_filter" "mcp_errors" {
  name           = "${local.mcp_name}-errors"
  log_group_name = aws_cloudwatch_log_group.mcp.name
  pattern        = "{ $.level = \"ERROR\" }"

  metric_transformation {
    name      = "ErrorsLogged"
    namespace = "Clover/MCP"
    value     = "1"
  }
}

# Its actions are off while the service is: turned off, it turns every request away,
# and that is no news.
resource "aws_cloudwatch_metric_alarm" "mcp" {
  alarm_name          = "${local.mcp_name}-trouble"
  alarm_description   = "Clover's MCP service at https://${local.fqdn}/mcp failed a request, turned one away at its ceiling (mcp_concurrency), or logged a fault. Its log: ${aws_cloudwatch_log_group.mcp.name}."
  comparison_operator = "GreaterThanThreshold"
  threshold           = 0
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  actions_enabled     = var.mcp_concurrency > 0
  alarm_actions       = [aws_sns_topic.mcp_alerts.arn]
  tags                = local.mcp_tags

  metric_query {
    id          = "trouble"
    expression  = "FILL(errors, 0) + FILL(throttles, 0) + FILL(logged, 0)"
    label       = "Failed, turned away or logged"
    return_data = true
  }

  metric_query {
    id = "errors"

    metric {
      namespace   = "AWS/Lambda"
      metric_name = "Errors"
      dimensions  = { FunctionName = aws_lambda_function.mcp.function_name }
      period      = 300
      stat        = "Sum"
    }
  }

  metric_query {
    id = "throttles"

    metric {
      namespace   = "AWS/Lambda"
      metric_name = "Throttles"
      dimensions  = { FunctionName = aws_lambda_function.mcp.function_name }
      period      = 300
      stat        = "Sum"
    }
  }

  metric_query {
    id = "logged"

    metric {
      namespace   = "Clover/MCP"
      metric_name = aws_cloudwatch_log_metric_filter.mcp_errors.metric_transformation[0].name
      period      = 300
      stat        = "Sum"
    }
  }
}

# A small WAF in front of `/mcp` (Mat, 2026-12-13: "Yes, add it"). CloudFront takes one
# web ACL, for the whole distribution (`main.tf`), so its rules look at `/mcp` alone and
# the docs site is untouched, but for the addresses blocked by hand. Its rules, in the
# order they are read:
#
# 1. `blocked-addresses`: the addresses `blocked_addresses` lists, blocked from the whole
#    site, the service with it, so an address the transfer alarm or the rate alarm (both
#    below) leads to is shut out of what it pulls. None until one is listed.
# 2. `ip-reputation`: AWS's managed list (`AWSManagedRulesAmazonIpReputationList`). It
#    blocks the addresses Amazon's threat intelligence finds acting maliciously or
#    scanning AWS's resources, and counts those it finds in DDoS attacks, as it sets.
# 3. `rate-per-address`: an address past `mcp_rate_limit` requests in 5 minutes,
#    counted, never blocked, and an alarm. Claude's and ChatGPT's servers send all their
#    users' requests from a few shared addresses, so a limit that blocked would cut off
#    every one of their users at once. Its line is set from real traffic; to block past
#    it is to put `block {}` in place of its `count {}`.
#
# AWS's core rule set (`AWSManagedRulesCommonRuleSet`) is left out on purpose: it blocks
# a request body over 8 KB, which a resource handed over whole as JSON may be, and its
# cross-site scripting rules may take a layout's code for an attack. Metrics are on, as
# they cost nothing; WAF's logging and its sampled requests are off, as nothing else
# keeps the requests either. It is made in the provider's region, us-east-1, the one
# region a CloudFront web ACL is made in, as the site's certificate is. A WAF
# description takes no apostrophe.
resource "aws_wafv2_web_acl" "mcp" {
  name        = local.mcp_name
  description = "Clover MCP service at https://${local.fqdn}/mcp"
  scope       = "CLOUDFRONT"
  tags        = local.mcp_tags

  default_action {
    allow {}
  }

  rule {
    name     = "blocked-addresses"
    priority = 0

    action {
      block {}
    }

    statement {
      or_statement {
        statement {
          ip_set_reference_statement {
            arn = aws_wafv2_ip_set.mcp_blocked_v4.arn
          }
        }

        statement {
          ip_set_reference_statement {
            arn = aws_wafv2_ip_set.mcp_blocked_v6.arn
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "blocked-addresses"
      sampled_requests_enabled   = false
    }
  }

  rule {
    name     = "ip-reputation"
    priority = 1

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesAmazonIpReputationList"
        vendor_name = "AWS"

        scope_down_statement {
          byte_match_statement {
            search_string         = local.mcp_path
            positional_constraint = "STARTS_WITH"

            field_to_match {
              uri_path {}
            }

            text_transformation {
              priority = 0
              type     = "NONE"
            }
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "ip-reputation"
      sampled_requests_enabled   = false
    }
  }

  rule {
    name     = local.mcp_rate_rule
    priority = 2

    # Counted, never blocked: `block {}` in its place blocks an address past the line.
    action {
      count {}
    }

    statement {
      rate_based_statement {
        limit                 = var.mcp_rate_limit
        aggregate_key_type    = "IP"
        evaluation_window_sec = 300

        scope_down_statement {
          byte_match_statement {
            search_string         = local.mcp_path
            positional_constraint = "STARTS_WITH"

            field_to_match {
              uri_path {}
            }

            text_transformation {
              priority = 0
              type     = "NONE"
            }
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = local.mcp_rate_rule
      sampled_requests_enabled   = false
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = local.mcp_name
    sampled_requests_enabled   = false
  }
}

# The addresses blocked by hand, in two sets, as WAF keeps IPv4 and IPv6 apart (the
# distribution answers both): each empty until `blocked_addresses` lists one.
resource "aws_wafv2_ip_set" "mcp_blocked_v4" {
  name               = "${local.mcp_name}-blocked-v4"
  description        = "Addresses the site and its MCP service refuse, from blocked_addresses"
  scope              = "CLOUDFRONT"
  ip_address_version = "IPV4"
  addresses          = [for address in var.blocked_addresses : address if !strcontains(address, ":")]
  tags               = local.mcp_tags
}

resource "aws_wafv2_ip_set" "mcp_blocked_v6" {
  name               = "${local.mcp_name}-blocked-v6"
  description        = "Addresses the site and its MCP service refuse, from blocked_addresses"
  scope              = "CLOUDFRONT"
  ip_address_version = "IPV6"
  addresses          = [for address in var.blocked_addresses : address if strcontains(address, ":")]
  tags               = local.mcp_tags
}

# Mat hears of an address past the rate rule's line, which counts and blocks nothing:
# so the line can be set from real traffic, and an address that should not be there
# blocked by hand (README.md). For a CloudFront web ACL, WAF's metrics are found by the
# web ACL's metric name and the rule's, with no Region. Off while the service is, as
# the other alarm is.
resource "aws_cloudwatch_metric_alarm" "mcp_rate" {
  alarm_name          = "${local.mcp_name}-rate"
  alarm_description   = "An address sent Clover's MCP service at https://${local.fqdn}/mcp more than ${var.mcp_rate_limit} requests in 5 minutes: counted by its WAF, not blocked. terraform/README.md (Its WAF) says how to list such addresses, block one (blocked_addresses) or set the line (mcp_rate_limit)."
  namespace           = "AWS/WAFV2"
  metric_name         = "CountedRequests"
  dimensions          = { WebACL = local.mcp_name, Rule = local.mcp_rate_rule }
  statistic           = "Sum"
  period              = 300
  comparison_operator = "GreaterThanThreshold"
  threshold           = 0
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  actions_enabled     = var.mcp_concurrency > 0
  alarm_actions       = [aws_sns_topic.mcp_alerts.arn]
  tags                = local.mcp_tags
}

# What the site's distribution sends (Mat, 2026-12-14: "Yes, make them"), so a stranger
# pulling large files from it is heard of: CloudFront's costs are the site's, and in no
# budget. CloudFront counts what it sends in answer to GET and HEAD alone
# (`BytesDownloaded`): every page and file of the site, its mocks and their 34.5 MB
# model among them, and none of the MCP service's answers, which come back to POSTs.
# By the hour, as a bill grows: at its line's default, 2 GB, a script pulling the model
# every minute is heard of within the hour, and a few dozen people opening it together
# are not. It stays on while the service is off, as what it watches is the site's, which
# the service's off switch does not change. CloudFront's metrics are in us-east-1, the
# provider's region, by the distribution and the Region `Global`.
resource "aws_cloudwatch_metric_alarm" "transfer" {
  alarm_name          = "${replace(local.fqdn, ".", "-")}-transfer"
  alarm_description   = "The site at https://${local.fqdn} sent more than ${var.transfer_alarm_gb} GB in an hour, in answer to GET and HEAD. terraform/README.md (What the site sends) says how to see what and who, and to shut an address out (blocked_addresses)."
  namespace           = "AWS/CloudFront"
  metric_name         = "BytesDownloaded"
  dimensions          = { DistributionId = aws_cloudfront_distribution.site.id, Region = "Global" }
  statistic           = "Sum"
  period              = 3600
  comparison_operator = "GreaterThanThreshold"
  threshold           = var.transfer_alarm_gb * 1000000000
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.mcp_alerts.arn]
  tags                = local.mcp_tags
}

# What it costs, found by its tag, `Service`, which must be active as a cost allocation
# tag (README.md). CloudFront's share is the site's, and not in it.
resource "aws_budgets_budget" "mcp" {
  name         = local.mcp_name
  budget_type  = "COST"
  limit_amount = tostring(var.mcp_monthly_budget)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  tags         = local.mcp_tags

  cost_filter {
    name   = "TagKeyValue"
    values = [format("user:Service$%s", local.mcp_tags.Service)]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.mcp_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.mcp_alert_email]
  }
}

# The deploy's own role, which Deploy MCP alone takes: by GitHub's OpenID Connect
# token, for nulib-ds/clover's `mcp` environment, which only `main` may deploy to
# (README.md, "Its first apply"). The docs' deploy takes another role, in
# `production`, in a job that installs packages and builds the site: nothing it installs
# can take this one, or replace the function behind /mcp.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "mcp_deploy_assume" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    # The repository as its tokens name it: GitHub's immutable subject, its owner's
    # and its own IDs beside their names, so a repository made again under the same
    # name is refused. Renamed or moved, it has another: read it, put it here and apply.
    #   gh api repos/nulib-ds/clover/actions/oidc/customization/sub --jq .sub_claim_prefix
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:nulib-ds@79535802/clover@407293674:environment:mcp"]
    }
  }
}

resource "aws_iam_role" "mcp_deploy" {
  name               = "${local.mcp_name}-deploy"
  assume_role_policy = data.aws_iam_policy_document.mcp_deploy_assume.json
  tags               = local.mcp_tags
}

# What the deploy needs, on this function and its versions alone, and nothing else.
data "aws_iam_policy_document" "mcp_deploy" {
  statement {
    actions = [
      "lambda:GetAlias",
      "lambda:GetFunction",
      "lambda:GetFunctionConcurrency",
      "lambda:GetFunctionConfiguration",
      "lambda:InvokeFunction",
      "lambda:PublishVersion",
      "lambda:UpdateAlias",
      "lambda:UpdateFunctionCode",
    ]
    resources = [aws_lambda_function.mcp.arn, "${aws_lambda_function.mcp.arn}:*"]
  }
}

resource "aws_iam_role_policy" "mcp_deploy" {
  name   = "${local.mcp_name}-deploy"
  role   = aws_iam_role.mcp_deploy.id
  policy = data.aws_iam_policy_document.mcp_deploy.json
}
