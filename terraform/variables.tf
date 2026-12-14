variable "hostname" {
  description = "Host portion of the site's name (e.g. \"clover\" for clover.example.edu)."
  type        = string
}

variable "domain_name" {
  description = "Domain the site lives in. A Route 53 public hosted zone for it must already exist."
  type        = string
}

variable "index_document" {
  description = "Object served for the site root."
  type        = string
  default     = "index.html"
}

variable "error_document" {
  description = "Object served when a path is not found. The docs site exports 404.html."
  type        = string
  default     = "404.html"
}

variable "price_class" {
  description = "CloudFront price class."
  type        = string
  default     = "PriceClass_100"
}

variable "tags" {
  description = "Tags added to every resource, beside Component, Git and Project, which they never override."
  type        = map(string)
  default     = {}

  # Every Clover resource is tagged `Component = clover`, always (Mat, 2026-12-14), and
  # `main.tf` merges these first, so one named here would be dropped without a word.
  validation {
    condition     = !contains([for key in keys(var.tags) : lower(key)], "component")
    error_message = "Every Clover resource is tagged Component = clover, which the provider gives and nothing overrides (terraform/README.md, Tags): leave Component out of tags."
  }
}

variable "mcp_concurrency" {
  description = "How many requests Clover's MCP service answers at once, its function's reserved concurrency: the ceiling on what it can cost. 0 turns it off."
  type        = number
  default     = 10

  validation {
    condition     = var.mcp_concurrency >= 0 && floor(var.mcp_concurrency) == var.mcp_concurrency
    error_message = "mcp_concurrency is a whole number, 0 or more."
  }
}

variable "mcp_alert_email" {
  description = "The address that hears of the MCP service's trouble (its alarm) and of what it costs (its budget)."
  type        = string
}

variable "mcp_monthly_budget" {
  description = "What the MCP service may cost in a month, in US dollars, before its budget says so."
  type        = number
  default     = 20
}

variable "mcp_rate_limit" {
  description = "How many requests one address may send Clover's MCP service in 5 minutes before its WAF's rate rule counts them and the alarm emails. Counted, never blocked: Claude's and ChatGPT's servers send all their users' requests from a few shared addresses."
  type        = number
  default     = 1000

  validation {
    condition     = var.mcp_rate_limit >= 10 && var.mcp_rate_limit <= 2000000000 && floor(var.mcp_rate_limit) == var.mcp_rate_limit
    error_message = "mcp_rate_limit is a whole number from 10 to 2,000,000,000, as WAF takes."
  }
}

variable "blocked_addresses" {
  description = "Addresses the WAF refuses, for the whole site and its MCP service, each in CIDR notation, as 203.0.113.7/32 or 2001:db8::7/128. None by default."
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for address in var.blocked_addresses : can(cidrhost(address, 0)) && !endswith(address, "/0")])
    error_message = "Each of blocked_addresses is an address or a range in CIDR notation, as 203.0.113.7/32, and never /0, which WAF refuses."
  }
}

variable "transfer_alarm_gb" {
  description = "How many gigabytes the site's distribution may send in an hour, in answer to GET and HEAD, before an alarm emails mcp_alert_email: set above its busiest ordinary hour, the 34.5 MB model of its mocks among what it sends."
  type        = number
  default     = 2

  validation {
    condition     = var.transfer_alarm_gb > 0
    error_message = "transfer_alarm_gb is a number of gigabytes more than 0."
  }
}
