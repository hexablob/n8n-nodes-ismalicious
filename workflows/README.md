# Five n8n workflows for isMalicious

Import a JSON file in the n8n editor with **Import from File**, or copy its download link into **Import from URL**. These workflows use built-in nodes. Each starts inactive and contains no credentials.

| Download JSON                                                                                                                       | Trigger                              | Result                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------- |
| [Splunk alert](https://raw.githubusercontent.com/hexablob/n8n-nodes-ismalicious/main/workflows/splunk-alert.json)                   | Authenticated relay POST             | Dated JSON ticket note for distinct source and destination IPs |
| [Reported Gmail links](https://raw.githubusercontent.com/hexablob/n8n-nodes-ismalicious/main/workflows/gmail-reported-links.json)   | New mail matching a label            | One draft per eligible message with no recipient               |
| [Jira Cloud ticket](https://raw.githubusercontent.com/hexablob/n8n-nodes-ismalicious/main/workflows/jira-ticket.json)               | Authenticated issue creation request | A triage comment on the marked issue                           |
| [Google Sheets domains](https://raw.githubusercontent.com/hexablob/n8n-nodes-ismalicious/main/workflows/google-sheets-domains.json) | Manual run on a selected tab         | CSV in input order, including duplicates and skipped rows      |
| [Slack domain check](https://raw.githubusercontent.com/hexablob/n8n-nodes-ismalicious/main/workflows/slack-domain-check.json)       | Explicit command in one channel      | Thread reply with the hostname displayed as plain text         |

## Connect once

1. Open **Check reputation in isMalicious**. Create a **Header Auth** credential. Set the **Name** field to `X-API-KEY`. Paste the **X-API-KEY value** from [API credentials](https://ismalicious.com/app/account?utm_source=github&utm_medium=workflow&utm_campaign=n8n-templates) into **Value**. This is the encoded header value. A raw key alone will fail.
2. Select that credential on the HTTP Request node in each workflow. For an incoming webhook create a **different** Header Auth credential, such as a secret under `X-Relay-Token`. Never give the caller the API credential.
3. Start with a sandbox, an indicator approved for external processing and the editor's test trigger. Review the output and the destination before publishing. Replace the test URL with the production webhook URL for live events.

Each distinct lookup in a batch calls [GET /check](https://ismalicious.com/api-docs) with standard enrichment. The API receives the selected hostname or IPv4 address as a query parameter. A domain can itself disclose sensitive information. Configure exclusions for your own private suffixes and restrict who can submit requests.

The workflows retain `evidence.recommendedAction` as advice for a human. They perform no blocking. A missing recommendation, failed lookup or quota refusal becomes `unverified`. A missing `blocklistHits` count remains unknown. An `allow` recommendation does not establish that a message, attachment or destination is safe.

## Splunk alert

A [Splunk webhook](https://help.splunk.com/en/splunk-cloud-platform/alert-and-respond/alerting-manual/10.2.2510/configure-alert-actions/use-a-webhook-alert-action) includes the first search result. Use a trusted relay or custom alert action able to set the inbound header and read the JSON response. An ordinary URL-only action cannot supply this header. Allow the chosen destination in Splunk. Set the caller timeout above 30 seconds.

Send a POST with `Content-Type: application/json` and your inbound credential. For a test with no external lookup use this body.

```json
{ "result": { "src_ip": "192.0.2.5", "dest_ip": "10.0.0.8" } }
```

Expect an empty `findings` array and a `ticketNote` explaining the skip. Next, replace both fields with the same approved public IPv4. Expect one result covering both roles. Use distinct addresses to produce two results. The caller can copy `ticketNote` into an incident. The workflow does not write a ticket. Deduplicate retried events by alert ID at the relay.

## Gmail

Use a dedicated mailbox or apply the `reported-links` label on arrival with a Gmail filter. Authorize the trigger to read mail and the draft node to create drafts. Keep **Simplify** off. The trigger reads the message inside n8n. Only extracted hostnames go to the reputation service.

Deliver a new labeled message with two HTTPS links to different paths on the same permitted domain. Check **Drafts** for a single unsent note referencing the Gmail message ID. A message without eligible links creates no draft. The workflow examines the first 100,000 characters of combined text and HTML, with at most five distinct domains per message. It does not evaluate attachments, paths or redirects. Reprocessing can create another draft.

## Jira Cloud

In a restricted test project, use an **Issue created** automation with **Send web request**, POST, the separate inbound credential and **Issue data (Jira format)**. Grant the Jira node permission to browse and comment only in the intended projects. The webhook acknowledges receipt before the comment is written. Check the issue to confirm delivery.

```json
{
  "issue": {
    "key": "TEST-42",
    "fields": { "summary": "Please review [ioc:example.com]" }
  }
}
```

Replace the key with a real test issue in your project. Exactly one marker containing a domain or public IPv4 is required. Multiple markers and invalid keys are skipped. Comments inherit issue visibility. Replays can duplicate a comment, so trigger only on creation.

## Google Sheets

Select a spreadsheet with a read credential and enter the numeric tab ID (`gid`). Put `Domain` in the header row. Test with a permitted hostname, an invalid value and a repeat of the first hostname. Execute manually and download the binary file from **Download the CSV report**. Expect three rows and a single lookup.

Each run checks up to 25 distinct eligible domains. Additional domains are marked over limit. The export suppresses invalid raw values and includes the source row number when provided by Sheets. Completely empty rows can be omitted by Sheets. The workflow never writes to the workbook.

## Slack

Configure the [Slack trigger](https://docs.n8n.io/integrations/builtin/trigger-nodes/n8n-nodes-base.slacktrigger/) with the signing secret and select one channel. Grant the app access to read messages and post replies there, invite it, and configure the corresponding message event and webhook URL in Slack. Use a test channel before enabling the production URL.

Type `check example.com` or `check https://example.com/some/path`. Inspect the thread for a reply with `example[.]com`. The app ignores ordinary messages, edits, bots and malformed commands. Slack redelivery can repeat a lookup and reply.

## Verification and limits

The five exports were imported into n8n 2.50.16. Local runs used synthetic inputs and a local reputation service. The Splunk webhook was exercised with separate test credentials. Mail, ticket, spreadsheet and chat account connections require validation in your environment.

Domain checks accept ASCII hostnames with a letter-only final label. The workflows skip IPv6 and single-label hosts. Links can still contain identifying subdomains. Review proxy logs, n8n execution retention and destination visibility. Saved execution data is disabled in these exports. Manual runs still display input and output in the editor.

Share feedback through [GitHub issues](https://github.com/hexablob/n8n-nodes-ismalicious/issues) with a synthetic example, the n8n version, the expected result and the observed result. Leave out credentials, webhook URLs, customer identifiers and original alerts.
