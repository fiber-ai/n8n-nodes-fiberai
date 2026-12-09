# @fiberai/n8n-nodes-fiberai

This is an n8n community node. It lets you use [Fiber AI](https://fiber.ai) in your n8n workflows.

Fiber AI is a B2B data platform for finding companies and people, enriching them, and revealing verified emails and phone numbers.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and install `@fiberai/n8n-nodes-fiberai`.

## Operations

| Resource | Operation | Fiber endpoint | Cost |
|---|---|---|---|
| Search | Natural Language | `POST /v1/nlp-search/run` | 2 credits per query + 1 per result |
| Search | Companies | `POST /v1/company-search` | 1 credit per result |
| Search | People | `POST /v1/people-search` | 1 credit per result |
| Company | Enrich (by domain, LinkedIn URL or name) | `POST /v1/kitchen-sink/company` | 2 credits |
| Person | Enrich (by LinkedIn URL, email, or name + domain) | `POST /v1/kitchen-sink/person` | 2 credits (+2 with live fetch) |
| Contact | Reveal (work email, personal email, phone) | `POST /v1/contact-details/single` | 2 to 5 credits |
| Account | Get Credits | `GET /v1/get-org-credits` | free |

Every result is its own n8n item:

- **Search:** set a **Limit**, or turn on **Return All** to follow Fiber's pages until there are no more. Return All uses one credit per result, so use it with care.
- **Search, Company → Enrich, Person → Enrich:** pick an **Output**:
  - **Simplified** (default): the 10 most useful fields, flattened, such as `name`, `domain`, `linkedin_url` and `current_title`
  - **Raw**: every field Fiber returns
  - **Selected Fields**: only the fields you list, such as `headline, current_job.title`. The LinkedIn slug is always included.
- **Contact → Reveal:** returns the person's `emails` and `phoneNumbers`. It stops with a message, before spending credits, if none of the three reveal options is on.

Company filters and people filters differ, so each filter search has its own **Filters (JSON)** field with a working example. Every filter is listed in [Fiber's API docs](https://api.fiber.ai/ai-docs/index.md).

The node is marked `usableAsTool`, so it also works inside n8n AI Agent workflows.

## Usage

1. Add the **Fiber AI** node to a workflow and pick a resource and operation.
2. Select your **Fiber AI API** credential (see below).
3. Map fields from earlier nodes with expressions, for example `{{ $json.domain }}` for Company → Enrich.

Each operation costs Fiber credits (see the table above). Keep **Limit** small while testing.

## Example workflow

[`examples/find-and-reveal.json`](examples/find-and-reveal.json) finds people with a natural-language search, then reveals a work email for each one:

**Manual Trigger → Fiber AI (Search → Natural Language) → Fiber AI (Contact → Reveal)**

To use it, open n8n, create a new workflow, open the **⋯** menu, choose **Import from File**, pick the JSON file, then select your Fiber AI credential on both Fiber AI nodes.

## Credentials

1. Create an API key at [fiber.ai/app/api](https://fiber.ai/app/api). Keys start with `sk_live_`.
2. In n8n, add a **Fiber AI API** credential and paste the key.

The key is sent as the `x-api-key` header. The credential test calls the free credits endpoint.

## Compatibility

Built with `@n8n/node-cli` 0.56 (n8nNodesApiVersion 1).

## Resources

* [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
* [Fiber AI API docs for agents](https://api.fiber.ai/llms.txt)
* [Fiber AI operation index](https://api.fiber.ai/ai-docs/index.md)

## Version history

### 0.1.1

First version: search, company and person enrichment, contact reveal, credit balance.
