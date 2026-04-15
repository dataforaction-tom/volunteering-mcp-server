# Volunteering MCP Server

A [Model Context Protocol](https://modelcontextprotocol.io/) server for the [Volunteering Open Data API](https://api.volunteeringdata.io/). Gives LLMs the ability to search and explore volunteering activities, organisations, causes, and requirements from the open volunteering data infrastructure.

## What it does

This MCP server wraps the Volunteering Open Data API — a SPARQL-backed linked-data service — into 22 tools that an LLM can call:

### Activities
- **volunteering_list_activities** — List all activity IDs and labels
- **volunteering_list_all_activities** — All activities with full details
- **volunteering_list_activity_ids** — Simple flat list of all activity IDs
- **volunteering_get_activity** — Single activity by ID with sessions, locations, causes
- **volunteering_search_activities_by_name** — Name-based search (Lucene syntax)
- **volunteering_search_activities** — Full-text search across labels and descriptions
- **volunteering_activities_near_location** — Geo search by lat/lon/radius (full graph)
- **volunteering_activities_near_location_list** — Geo search returning flat tabular results
- **volunteering_activities_near_location_details** — Geo search with cause details (flat tabular)
- **volunteering_count_activities** — Total count

### Organisations
- **volunteering_get_organisation** — Single organisation by ID with activities, roles, requirements
- **volunteering_list_organisations** — All organisations with their activities
- **volunteering_list_organisation_ids** — Simple flat list of all organisation IDs
- **volunteering_search_organisations_by_name** — Name-based search (Lucene syntax)
- **volunteering_search_organisations** — Full-text search across names, descriptions, purposes
- **volunteering_count_organisations** — Total count

### Taxonomy
- **volunteering_list_causes** — Charitable cause categories
- **volunteering_list_requirements** — Requirements (DBS check, driving licence, etc.)
- **volunteering_list_taxonomy** — Full classification taxonomy

### Utility
- **volunteering_describe** — Bounded description of any resource by ID
- **volunteering_search** — Combined activity + organisation search
- **volunteering_get_schema** — The Volunteering & Social Action Data Model / Ontology

## Setup

```bash
npm install
npm run build
```

## Usage

### With Claude Desktop

Add to your Claude Desktop config (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "volunteering": {
      "command": "node",
      "args": ["dist/index.js"],
      "cwd": "/path/to/volunteering-mcp-server"
    }
  }
}
```

### With the remote MCP endpoint

The API also exposes an MCP endpoint directly. You can use it without running this server locally:

```json
{
  "mcpServers": {
    "volunteering": {
      "command": "npx",
      "args": ["mcp-remote", "https://api.volunteeringdata.io/mcp"]
    }
  }
}
```

### Testing with MCP Inspector

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

## Data model

The API uses the [Volunteering and Social Action Data Model](https://model.volunteeringdata.io/), an RDF ontology. Key types:

- **Activity** — a volunteering opportunity with title, description, sessions, causes
- **Organisation** — a volunteer-involving organisation with activities, causes, charity number
- **Session** — a time/place instance of an activity, with location and schedule
- **Role** — a specific volunteer role within an activity, with requirements and apply links
- **Location** — a physical place with address, lat/lon
- **Cause** — a charitable cause category (e.g. environment, health)
- **Requirement** — something a volunteer needs (e.g. DBS check)

Search endpoints support [Lucene query syntax](https://lucene.apache.org/core/2_9_4/queryparsersyntax.html) — append `~` for fuzzy matching, use `AND`/`OR` for boolean queries.

## Related

- [Volunteering Open Data Infrastructure](https://github.com/volunteeringdata/open-data-infrastructure)
- [Skeleton MCP server](https://github.com/volunteeringdata/mcp-server)
- [API Swagger UI](https://api.volunteeringdata.io/swagger)
- [SPARQL endpoint](https://api.volunteeringdata.io/sparql)

## License

MIT
