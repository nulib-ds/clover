# The docs site's infrastructure

The docs site is an S3 bucket behind CloudFront, at `clover.iiif.library.northwestern.edu`,
in the AWS account the `production` profile signs in to. Terraform describes all of it:
the bucket, the certificate, the DNS record, the distribution and its two functions,
`rewrite.js` and `response-headers.js`, and, at `/mcp` on the same distribution, Clover's
MCP service (`mcp.tf`, below). The site's files are deployed by GitHub Actions
(`.github/workflows/deploy-s3.yml`), and so is the service's code
(`.github/workflows/deploy-mcp.yml`), never by Terraform.

## Applying

Terraform 1.7.4 wrote the state; any 1.5 or later reads it.

1. Install Terraform and sign in with the production account's Administrator role. Its
   Power User role, which the `production` profile takes, can make everything here but
   IAM roles, which the MCP service has two of, and a plan cannot even read them with it
   (2026-12-17: `iam:ListOpenIDConnectProviders` refused). A `production-admin` profile
   takes the same account's `AWSAdministratorAccess`; the second command adds it, once,
   from the `production` profile:

   ```bash
   brew install hashicorp/tap/terraform
   ```

   ```bash
   for key in sso_start_url sso_region sso_account_id region; do aws configure set $key "$(aws configure get $key --profile production)" --profile production-admin; done && aws configure set sso_role_name AWSAdministratorAccess --profile production-admin
   ```

   ```bash
   aws sso login --profile production-admin
   ```

2. Set up the folder. The state is `clover-site.tfstate` in the `nulterra-state-sandbox`
   bucket (us-east-1). `-upgrade` takes the providers `main.tf` names, which the lock
   file then records: commit `.terraform.lock.hcl` after.

   ```bash
   cd terraform && export AWS_PROFILE=production-admin && terraform init -upgrade -backend-config="bucket=nulterra-state-sandbox" -backend-config="region=us-east-1"
   ```

   The site's name comes from two variables, and the MCP service's alerts go to an
   address of your choosing. Put yours in place of `you@example.edu`. The command writes
   `terraform.tfvars` only where there is none, as it holds the MCP service's off switch,
   the addresses you block and the rate rule's line too: change one that is there by
   hand.

   ```bash
   [ -f terraform.tfvars ] || printf 'hostname        = "clover"\ndomain_name     = "iiif.library.northwestern.edu"\nmcp_alert_email = "you@example.edu"\n' > terraform.tfvars
   ```

   `terraform.tfvars` is ignored by Git.

3. Plan, and read it before applying:

   ```bash
   terraform plan -out=apply.tfplan
   ```

   With nothing changed here since the last apply, it says `No changes.` Otherwise it
   lists what your change makes. Where the distribution changes, the bucket's policy,
   which names the distribution, is listed as known after apply: the apply finds it the
   same and leaves it (2026-12-17: 4 changes planned, 3 made). Anything else you did not
   expect: stop and find out why.

4. Apply that plan:

   ```bash
   terraform apply apply.tfplan
   ```

   Git ignores `*.tfplan`. The `terraform.plan` it tracks is the first apply's, from
   2026-10-28, kept as it was: never apply it.

## Check it

```bash
curl -sS -o /dev/null -D - -H "Origin: https://example.org" -H "Priority: u=1, i" https://clover.iiif.library.northwestern.edu/index.txt | grep -iE "x-robots-tag|access-control"
```

It prints `x-robots-tag: noindex` and `access-control-allow-origin: *`, the second only
for a request with an `Origin`, as a browser's has. A page's Markdown
(`/docs/items.md`) has a `link: <…/docs/items>; rel="canonical"` header instead.

## Tags

Every Clover resource in AWS carries `Component = clover`, the docs site's and the MCP
service's, made by Terraform or by hand, and nothing overrides it (Mat, 2026-12-14: "be
sure we are tagging things so I can watch budgets later. `clover` is the tag for all
clover things, including what already exists.", then "make it a rule for tag to always be
`clover`").

- Here, the provider gives it, with `Git` and `Project`, to every resource AWS can tag:
  the bucket, the certificate, the distribution and its two functions, and the MCP
  service's function, its two roles (the function's and the deploy's), log group,
  topic, alarms, WAF, address lists and budget. AWS cannot tag two things here, the
  service's dashboard and its saved queries ("What it records"), so no budget counts
  them: a saved query costs nothing, and the dashboard nothing as one of the account's
  first three, then $3 a month. The
  `tags` of `terraform.tfvars` are merged before it, so they never override it, and one
  named `Component` is refused. No resource sets `Component`: the MCP service is told
  apart by another key, `Service = mcp`. `docs/lib/terraform-tags.test.ts` holds this.
- What existed already took it at the MCP service's first apply (2026-12-17): the two
  CloudFront functions (the provider tags a function since 6.49), the response-headers
  function among them, imported first. What is added here takes it as it is made.
- What is made outside this Terraform is tagged by hand. One thing is Clover's: the docs
  site's deploy role, the one the repository's `AWS_ROLE_ARN` names, if it is Clover's
  alone. Where it is managed, or by hand, its name in place of `ROLE`:

  ```bash
  aws iam tag-role --role-name ROLE --tags Key=Component,Value=clover
  ```

  The DNS zone, the state's bucket and GitHub's identity provider are NUL's, shared, and
  keep their own tags.

To watch what Clover costs, activate `Component` as a cost allocation tag, in Billing
under cost allocation tags, from the account that pays if NUL's accounts are an
organization. A key shows there up to a day after a resource carries it, and is active up
to a day after it is chosen. Then:

- In Cost Explorer, filter by the tag `Component`, `clover`, and group by Service to see
  each AWS service's share: the site's CloudFront and S3, the MCP service's Lambda and
  WAF.
- Or make a budget with that filter, as `mcp.tf` makes the service's own by `Service`
  (`user:Component$clover` in place of `user:Service$mcp`).

The distribution's costs are among them: what it sends, the MCP service's answers
included, which no alarm counts ("What the site sends").

## Clover's MCP service

Clover for MCP servers answers for everyone at
`https://clover.iiif.library.northwestern.edu/mcp`, so a person adds Clover to an
assistant with that address alone (Mat, 2026-12-13: "do it. make sure we keep it simple
and bullet proof."). It is `mcp.tf`, and a few lines of `main.tf`:

- One Lambda function, on Node.js 24 and arm64, with 1,024 MB. It runs a release that
  npm has, its own `dist/mcp/lambda.mjs`, with the library and PDF.js's files beside it,
  which the viewer app asks for once a PDF is shown: the deploy
  (`.github/workflows/deploy-mcp.yml`) puts each release on it once the Release workflow
  publishes it. Until the first deploy it answers 503.
- Its alias, `live`, is the version the address answers with. The deploy moves it only
  once a release answers, and moves it back if the address then does not. After a
  Release run it moves it only to a release newer than the newest it has made live,
  which the alias's description records, and otherwise checks that the address answers.
- Its function URL, on `live`, streams its answers, as what the viewer app reads through
  the service comes to more than the 6 MB Lambda holds an answer to. It answers only
  requests with the header CloudFront adds (`x-clover-from-cloudfront`, a secret Terraform
  makes), so it is of use through CloudFront alone.
- On the site's distribution, an origin for that URL and a cache behavior for `/mcp`:
  every method, never cached, every header the client sent but Host.
- A request to it may be 6 MB at the most, Lambda's limit, which streaming lifts for
  answers alone. The tools take a resource given whole, as JSON, of up to 8,000,000
  bytes, so one past about 6 MB never reaches the service: Lambda answers 413 itself,
  with no JSON-RPC answer, and the client hears only that the request was too large.
  For such a resource, run the server yourself (`packages/clover/mcp/README.md`).
- The deploy's own role, which Deploy MCP alone takes, by GitHub's OpenID Connect token
  for the repository's `mcp` environment, which only `main` may deploy to. It can do
  nothing but deploy this function (`lambda:` on it and its versions). The docs'
  deploy, which installs packages and builds the site in `production`, has another
  role, with no rights here, so nothing it installs can replace the function.
- A small WAF in front of `/mcp`, whose rules look at `/mcp` alone, but for the
  addresses you block (below, "Its WAF").
- The timeouts nest: the service's reads of the web give up at 30 seconds, CloudFront
  waits 60 for an answer, the function 90.
- The distribution's custom error responses, the site's, answer for `/mcp` too: the
  service's 404 reaches a client as the site's 404 page, its status kept, and its 403 as
  the same page with 404. A client goes by the status, so a session it lost is still a
  404, and it opens another. What the service said in such an answer never reaches it:
  an MCP method the 2026-07-28 revision does not know, which the SDK answers with 404,
  comes as an address not found, and a page refused for its `Origin` as a 404 too, which
  the service's log says once. Checking `/mcp` by hand, read the status, not the body.
- Its reserved concurrency, `mcp_concurrency` (10), is how many requests it answers at
  once: the ceiling on what it can cost. The viewer app reads up to six things at once
  through the service, so 10 serves one or two people viewing at a time. Past that,
  requests are turned away (throttled), and the alarm says so: raise it then.
- Its log keeps a line for each call to a tool, with what was asked in Clover's own
  words, and the service's faults, for a year ("What it records").
- An alarm emails `mcp_alert_email` when, in five minutes, a request failed, one was
  turned away, or the service logged a fault. A budget emails the same address when the
  month's cost passes 80% of `mcp_monthly_budget` (20 US dollars), or is forecast past
  all of it. CloudFront's share is the site's, not in the budget, and under
  `Component = clover` with the rest of Clover's costs ("Tags"). The WAF is in it,
  tagged `Service = mcp`, though it looks at every request to the site: its own cost,
  about $8 a month, and its charge for each of the site's requests count against the
  budget, about 40% of the $20 before the service answers a request ("Its WAF").

### Its first apply

1. Plan and apply, as above, with `mcp_alert_email` in `terraform.tfvars`.
2. AWS emails that address to confirm the alarm's subscription. Until the link in it is
   followed, the alarm tells no one. Check it says a subscription's ARN, not
   `PendingConfirmation`:

   ```bash
   aws sns list-subscriptions-by-topic --topic-arn "$(terraform output -raw mcp_alerts_topic_arn)"
   ```

3. The budget finds the service's costs by the tag `Service` (`mcp` on each of its
   resources). In Billing, under cost allocation tags, activate `Service` and
   `Component`, from the account that pays, if NUL's accounts are an organization.
   `Service` shows there up to a day after the apply, and is active up to a day after it
   is chosen: until then, the budget sees nothing. `Component` is for what all of Clover
   costs ("Tags").
4. Check, once, that the deploy can read a version's answer. It asks each version
   directly (`aws lambda invoke`), and reads what comes back as the function URL reads
   it, its status and headers, eight NUL bytes, then its body, or else as one object
   holding them (`readAnswer`). Which of the two AWS gives back for a function that
   streams is not settled, so ask the placeholder, before the release that carries the
   function merges. From `terraform/`, an event as the function URL hands one over, the
   placeholder asked with it, and its answer read as the deploy reads it:

   ```bash
   node --input-type=module -e 'import { functionUrlEvent } from "../packages/clover/mcp/build/function-url.mjs"; process.stdout.write(JSON.stringify(functionUrlEvent({ headers: { "content-type": "application/json" }, body: "{}" })))' > event.json
   ```

   ```bash
   aws lambda invoke --function-name "$(terraform output -raw mcp_function_name)" --qualifier live --payload fileb://event.json answer.bin
   ```

   ```bash
   node --input-type=module -e 'import { readFileSync } from "node:fs"; import { readAnswer } from "../packages/clover/mcp/build/deploy.mjs"; console.log(readAnswer(readFileSync("answer.bin")))'
   ```

   It prints `status: 503` and the placeholder's JSON, "Service unavailable.". An error
   instead means the deploy cannot read a version's answer: every deploy would stop
   before moving `live`, safe but blocked. Stop there, and keep `answer.bin` for the fix
   to `readAnswer` (`packages/clover/mcp/build/deploy.mjs`). Otherwise remove both files:

   ```bash
   rm event.json answer.bin
   ```

5. Give Deploy MCP its environment, `mcp`, which only `main` may deploy to. The deploy's
   role trusts that environment alone, and the workflow's own guard is no bound, as a
   branch could edit it away; the environment's rule it cannot:

   ```bash
   gh api -X PUT repos/nulib-ds/clover/environments/mcp -F "deployment_branch_policy[protected_branches]=false" -F "deployment_branch_policy[custom_branch_policies]=true"
   ```

   ```bash
   gh api -X POST repos/nulib-ds/clover/environments/mcp/deployment-branch-policies -f name=main -f type=branch
   ```

   Check it lists `main` alone, and that the repository's tokens still name it as the
   role's trust does (`mcp.tf`): by GitHub's immutable subject,
   `repo:nulib-ds@79535802/clover@407293674`, its owner's and its own IDs beside their
   names. A repository renamed or moved has another, and one made again under the same
   name other IDs: put what this gives in `mcp.tf` and apply before it deploys.

   ```bash
   gh api repos/nulib-ds/clover/environments/mcp/deployment-branch-policies --jq ".branch_policies[].name"
   ```

   ```bash
   gh api repos/nulib-ds/clover/actions/oidc/customization/sub --jq .sub_claim_prefix
   ```

6. Name the function and the deploy's role for the deploy, as the repository's variables
   `MCP_FUNCTION_NAME` and `MCP_AWS_ROLE_ARN`: the repository's, not the environment's,
   as the workflow's guard reads them before the job takes its environment. Until both
   are set, the deploy does nothing:

   ```bash
   gh variable set MCP_FUNCTION_NAME --repo nulib-ds/clover --body "$(terraform output -raw mcp_function_name)"
   ```

   ```bash
   gh variable set MCP_AWS_ROLE_ARN --repo nulib-ds/clover --body "$(terraform output -raw mcp_deploy_role_arn)"
   ```

7. From then on, the deploy puts each release on the function as the Release workflow
   publishes it, from the first release that carries the function, the one after
   4.15.0. If that release is out already, run the deploy by hand, which puts npm's
   latest release on the function:

   ```bash
   gh workflow run deploy-mcp.yml --repo nulib-ds/clover
   ```

### Check it

```bash
curl -sS https://clover.iiif.library.northwestern.edu/mcp -H "content-type: application/json" -H "accept: application/json, text/event-stream" -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'
```

It prints the server's name, `clover-mcp`, and the release it runs. Every deploy asks the
same, of the release directly and then at this address.

### What it records

The service keeps a line in its log for each call to a tool, each read of the web it
makes for the viewer app and each app that connects, beside its faults (Mat,
2026-12-18: "A log line per call"), to show what is asked of it, how often and how
well. A call's line says:

- the tool, how it went (`ok`, or `failed` and why, as a status a server answered with
  or a layout that does not hold, `error`, or `cancelled`), how long it took, and how
  many bytes it was sent and answered with;
- the app that called it, by the name and version it gives itself, the MCP revision it
  speaks, whether it shows MCP Apps, and Clover's release;
- what was asked, in Clover's own words: the capabilities, parts and templates a need
  matched (`3d`, `transcripts`, `Items`, `Gallery template`), and of a need that matched
  nothing its first 40 characters, unless they hold an address, an email or a long
  number (Mat: "Unmatched, cut short");
- each resource by its host alone (`iiif.example.org`), never one on a private network,
  and how many were given whole, as JSON;
- what a layout was made of, its parts, template or fitted shape, and how many
  annotations or places it showed.

It never keeps a resource, an address's path or query, an annotation's or a search's
words, a styling, an IP address, or anything else that tells who asked. Each field is
listed in `packages/clover/mcp/src/record.ts` (`FIELDS`). A read's line gives its host,
status, media type and size, and how long a site asked to be left where it answered
429 or 503 (`again`, in seconds), which the dashboard's reads show by host and status. A
read of one of the viewer app's own files, PDF.js's, gives the file's name in place of a
host. The lines are kept a year, the faults with them (Mat: "1
year").

To read them, sign in to the account (Applying, step 1; the `production` profile reads
them too):

- The dashboard, Clover-MCP, shows the last 7 days: calls an hour, calls by tool and
  outcome, what was asked, needs Clover had nothing for, resources by host, layouts and
  their parts, time taken, failures, calls by app, connections, reads of the web for the
  viewer app, and faults. `terraform output -raw mcp_dashboard_url` gives its address.
- The same views are queries saved in Logs Insights, in the folder Clover MCP, for any
  time range.
- To watch calls as they come:

  ```bash
  aws logs tail /aws/lambda/clover-iiif-library-northwestern-edu-mcp --follow --format short --filter-pattern '{ $.message.event = "call" }'
  ```

Recording starts with the first release that has it, deployed after the apply that sets
the log's level to INFO, as a version keeps the level it was published with ("A change
to its settings"). If that release went out first, run the deploy again.

What it costs: a line is a few hundred bytes, so 10,000 calls come to a few MB, a cent
or two to take in and keep a year. A look at the dashboard runs its 13 queries over the
week's lines, at half a cent for each GB they read.

### Turn it off

Set `mcp_concurrency = 0` in `terraform.tfvars`, and apply. It then turns every request
away, the deploy leaves it alone, and the alarm is quiet. In a hurry, without Terraform:

```bash
aws lambda put-function-concurrency --function-name clover-iiif-library-northwestern-edu-mcp --reserved-concurrent-executions 0
```

Then set the variable to match, or the next apply turns it back on. While it is off this
way, the alarm emails as requests are turned away.

### Roll back

Move `live` to an earlier version. The deploy describes each version it publishes as
the release it holds (`@nulib/clover 4.15.0`), so the list says which to go back to, 7
below. One described as the function ("Clover for MCP servers, at …") is a version
Terraform published for a change of settings: rather than go back to one, run the
deploy by hand with the release you want (below).

```bash
aws lambda list-versions-by-function --function-name clover-iiif-library-northwestern-edu-mcp --query "Versions[].[Version, Description]" --output text
```

```bash
aws lambda update-alias --function-name clover-iiif-library-northwestern-edu-mcp --name live --function-version 7
```

Or run the deploy by hand with that release's version
(`gh workflow run deploy-mcp.yml --repo nulib-ds/clover -f version=4.15.0`). Either way
it holds until the next release: the deploy after a Release run moves `live` only to a
release newer than the newest it has made live.

### A change to its settings

A change to the function's memory, timeout or environment reaches `live` with the next
deploy, as each version keeps the settings it was published with. To bring it at once,
run the deploy again by hand. It deploys npm's latest release, or, where `live` was
rolled back, the one `-f version=` names:

```bash
gh workflow run deploy-mcp.yml --repo nulib-ds/clover -f again=true
```

`mcp_concurrency` is the function's own, not a version's: an apply changes it at once.

The value of CloudFront's header is a version's setting too, so a new one (Terraform
makes one only if `random_password.mcp_from_cloudfront` is replaced) reaches CloudFront
at the apply, and `live` only with that deploy: until then every request is refused,
and the alarm emails, as the service reports a request with the header and another
value. Run the deploy again right after such an apply.

### Its WAF

A small WAF stands in front of `/mcp` (Mat, 2026-12-13: "Yes, add it"). CloudFront takes
one web ACL for a whole distribution, so its rules look at `/mcp` alone, and the docs
site is untouched, but for the addresses you block. WAF reads them in this order:

1. `blocked-addresses` blocks the addresses `blocked_addresses` lists, from the whole
   site, the service with it: none until you list one.
2. `ip-reputation` is AWS's managed IP reputation list
   (`AWSManagedRulesAmazonIpReputationList`). It blocks the addresses Amazon's threat
   intelligence finds acting maliciously or scanning AWS's resources, and counts those it
   finds in DDoS attacks.
3. `rate-per-address` counts the requests of an address past `mcp_rate_limit` (1,000) in
   5 minutes, and blocks none. Claude's and ChatGPT's servers send all their users'
   requests from a few shared addresses, so a limit that blocked would cut off every one
   of their users at once. When an address passes the line, the alarm `…-mcp-rate`
   emails `mcp_alert_email`, so the line can be set from real traffic.

AWS's core rule set (`AWSManagedRulesCommonRuleSet`) is left out on purpose: it blocks a
request body over 8 KB, which a resource handed over whole as JSON may be, and its
cross-site scripting rules may take a layout's code for an attack. Each rule's counts are
in CloudWatch (`AWS/WAFV2`). WAF's logging and its sampled requests are off, as nothing
else keeps the requests either. A request WAF blocks is answered 403, which the
distribution answers as it does every 403, with the site's 404 page.

It costs, at AWS's prices of 2026-12-13, $5 a month for the web ACL and $1 for each of
its three rules, and $0.60 for each million requests: the docs site's count too, as the
web ACL is on the whole distribution. From February 2027, AWS charges about $7.30 a month
for the distribution in place of the web ACL's and the rules'. Tagged `Service = mcp`, it
is in the service's budget: about $8 of the $20 before a request.

The deploy checks the address from GitHub's runners, through the WAF. Should the IP
reputation list ever hold a runner's address, the deploy finds the address answering 404,
moves `live` back and fails: run it again, from another runner.

To block an address, from the site and the service alike, list it in `terraform.tfvars`,
in CIDR notation, and apply. Take it out and apply again to let it back in. An address
many people share, a campus's or a company's, is blocked for every one of them:

```hcl
blocked_addresses = ["203.0.113.7/32", "2001:db8::7/128"]
```

To see the addresses past the rate rule's line while they are past it, which WAF keeps
and nothing else does:

```bash
aws wafv2 get-rate-based-statement-managed-keys --scope CLOUDFRONT --region us-east-1 --web-acl-name clover-iiif-library-northwestern-edu-mcp --web-acl-id "$(terraform output -raw mcp_web_acl_id)" --rule-name rate-per-address
```

To have the rate rule block, set its line first (`mcp_rate_limit`), from what the alarm
has shown. Then, in `mcp.tf`, put `block {}` in place of the rule's `count {}`, and apply.
An address past the line is then refused until its rate falls back under it, and if it
is Claude's or ChatGPT's, so is every one of their users:

```hcl
    action {
      block {}
    }
```

If an assistant's users cannot connect while the `ip-reputation` rule's blocked count
rises (`BlockedRequests`, its `Rule` dimension `ip-reputation`), AWS may have listed that
assistant's servers. Put `count {}` in place of `none {}` in the rule's
`override_action`, and apply: the list then counts and blocks nothing.

### What the site sends

An alarm, `…-transfer`, emails `mcp_alert_email` when the site's distribution sends
more than `transfer_alarm_gb` (2) gigabytes in an hour (Mat, 2026-12-14: "Yes, make
them"). CloudFront's costs are in no budget but one made for all of Clover ("Tags"),
and billing comes hours late, so this is how a stranger pulling large files from the
site is heard of. It goes by the hour, as a bill grows: at
2 GB, a script pulling the 34.5 MB model of the `esu-shrine` mock every minute is heard
of within the hour, and a few dozen people opening it together are not. Set the line a
few times above the busiest hour the distribution's `BytesDownloaded` has shown
(CloudWatch, `AWS/CloudFront`, its sum by the hour). It stays on while the MCP service
is off, as what it watches is the site's.

CloudFront counts what it sends in answer to GET and HEAD alone (`BytesDownloaded`):
every page and file of the site, and none of the MCP service's answers, which come back
to POSTs. What the service sends is in no alarm: it is 16 MiB an answer at the most and
`mcp_concurrency` answers at once, an address sending it too many requests is heard of
by the rate alarm ("Its WAF"), and `mcp_concurrency = 0` stops it ("Turn it off"). What
it costs is in the distribution's costs, under `Component = clover` ("Tags").

When it emails:

1. CloudFront's Popular objects report, in the console, says what was sent most.
2. To see who asks for it, turn on the web ACL's sampled requests in WAF's console: from
   then on, it shows a sample of the requests of the last 3 hours, each with its
   address. The next apply turns them off again.
3. List the address in `blocked_addresses` ("Its WAF") and apply: it is shut out of the
   site, the service with it.
