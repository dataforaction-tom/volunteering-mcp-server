# Using the Volunteering MCP Server

A practical guide to querying volunteering opportunities and organisations through the MCP server, with worked examples and data quality notes.

## Quick start

Once the server is connected (see [README.md](../README.md) for setup), you can ask an LLM natural-language questions and it will call the right tools. But understanding what's available — and what's missing — will help you get better results.

## Finding opportunities by location

The most useful starting point is a geo search. You need a lat/lon and a radius in metres.

### Tool: `volunteering_activities_near_location`

Returns full graph data — activity details, organisations, roles, requirements, sessions, locations. Rich but large responses.

```
lat: 54.978    # Newcastle city centre
lon: -1.618
distance: 10000  # 10km radius
```

### Tool: `volunteering_activities_near_location_list`

Returns a flat tabular list — activity ID, name, description, lat/lon, distance, org name. Much lighter. Use this when you want an overview before drilling into specifics.

Same parameters as above.

### Tool: `volunteering_activities_near_location_details`

Like the list version but includes the organisation's causes. Good for filtering by theme without fetching the full graph.

> **Note:** As of April 2026, the `_details` endpoint returns 404. Use the full `activities_near_location` tool instead and extract causes from there.

### Choosing a radius

| Radius | Use case |
|--------|----------|
| 1000m (1km) | Walking distance, city-centre only |
| 5000m (5km) | Urban area, bus-accessible |
| 10000m (10km) | City and suburbs |
| 25000m (25km) | Regional, includes surrounding towns |

Smaller radii return faster and smaller responses. Start narrow and widen if needed.

### Common UK city centres

| City | Lat | Lon |
|------|-----|-----|
| London | 51.509 | -0.118 |
| Manchester | 53.483 | -2.244 |
| Birmingham | 52.480 | -1.890 |
| Newcastle | 54.978 | -1.618 |
| Edinburgh | 55.953 | -3.189 |
| Leeds | 53.801 | -1.549 |
| Bristol | 51.455 | -2.588 |
| Cardiff | 51.481 | -3.179 |

## Searching by topic

### Tool: `volunteering_search_activities`

Full-text search across activity titles and descriptions. Returns IDs and labels sorted by relevance.

```
query: "mental health"
```

Useful queries:
- `"food"` — food banks, community meals, cooking
- `"environment"` or `"conservation"` — green volunteering
- `"children"` or `"youth"` — working with young people
- `"elderly"` or `"loneliness"` — supporting older adults

### Tool: `volunteering_search_activities_by_name`

Searches only the activity title/label. Supports Lucene query syntax:
- `garden~` — fuzzy match (finds "gardening", "gardens", etc.)
- `food AND bank` — boolean
- `"community meals"` — exact phrase

## Looking up specific records

### Tool: `volunteering_get_activity`

Fetch a single activity by its ID (the last segment of its URI):

```
id: "68f792b0bf48f6d5969d0ead"
```

> **Note:** Some activity IDs return empty results via this endpoint but work fine with `volunteering_describe`. If you get an empty response, try `describe` instead.

### Tool: `volunteering_describe`

Returns all properties directly attached to any resource ID — works for activities, organisations, sessions, locations, roles. The most reliable way to inspect a single record.

```
id: "68f0db6bdcaea2f0f11264bd"
```

### Tool: `volunteering_get_organisation`

Fetch a single organisation with all its activities, roles, sessions, locations, and causes.

```
id: "684059665d271835a2253c9d"
```

## Browsing the full dataset

| Tool | Returns |
|------|---------|
| `volunteering_list_activities` | All activity IDs and labels |
| `volunteering_list_all_activities` | All activities with full details (large response) |
| `volunteering_list_activity_ids` | Flat list of IDs only |
| `volunteering_count_activities` | Total count |
| `volunteering_list_organisations` | All orgs with their activity IDs and titles |
| `volunteering_list_organisation_ids` | Flat list of org IDs |
| `volunteering_count_organisations` | Total count |

## Taxonomy and classification

### Tool: `volunteering_list_causes`

Returns charitable cause categories (e.g. environment, health, education). These can be linked to organisations.

### Tool: `volunteering_list_requirements`

Returns requirement types (e.g. DBS check, driving licence) that can be linked to roles.

### Tool: `volunteering_list_taxonomy`

The full classification vocabulary used to categorise activities.

### Tool: `volunteering_get_schema`

Returns the OWL ontology — the complete data model. Useful for understanding what properties exist and how types relate. Very large response.

## Combined search

### Tool: `volunteering_search`

Searches both activities and organisations simultaneously. Both parameters are required — use `*` as a wildcard if you only care about one dimension.

```
activityQuery: "cooking"
organisationQuery: "*"
```

## Resolving organisation names

The geo search tools sometimes return organisation references as IDs rather than inline names. This happens because the RDF graph only includes the name once per organisation, not on every activity.

**Strategy:** Build a lookup map from the results. Scan all activities for any that have the org name populated, then use that to resolve the others sharing the same org ID.

```python
# Build org ID -> name map
org_names = {}
for activity in results['activities']:
    org = activity.get('organisation', {})
    if org.get('name'):
        org_names[org['id']] = org['name']

# Resolve any activity's org
def get_org_name(activity):
    org = activity.get('organisation', {})
    return org.get('name') or org_names.get(org.get('id'), 'Unknown')
```

## Inferring creation dates

The API has no created/modified timestamps. However, record IDs are MongoDB ObjectIDs, which encode a creation timestamp in their first 8 hex characters:

```python
from datetime import datetime

def created_date(record_id):
    """Extract creation date from a MongoDB ObjectID."""
    hex_timestamp = record_id[:8]
    unix_ts = int(hex_timestamp, 16)
    return datetime.utcfromtimestamp(unix_ts)

# Example
created_date("68f0db6bdcaea2f0f11264bd")
# → 2025-10-16
```

This is the only way to gauge data freshness.

## Data quality: what to know

These are findings from analysing the Newcastle dataset (71 activities, 14 organisations, 10km radius, April 2026). Other regions may differ but the structural issues are API-wide.

### What's present

- **Titles and descriptions** — 100% populated, generally good quality
- **Locations with coordinates** — 100% of geo-search results (by definition)
- **Organisation names** — resolvable for 100% of records (see strategy above)
- **Apply links** — ~69% of activities have a URL to apply

### What's missing

| Field | Status | Impact |
|-------|--------|--------|
| Active/inactive status | Not in the data model | Cannot filter out closed opportunities |
| Created/modified date | Not exposed (infer from ObjectID) | Cannot sort by freshness |
| Session dates/times | In the ontology, unpopulated | Cannot show when sessions run |
| Requirements (DBS etc.) | In the model, rarely populated | Cannot filter by accessibility |
| Remote participation | Always `false` | Likely incomplete, not a real signal |
| Causes on activities | Sparsely linked | Theme filtering is unreliable |

### Concentration bias

In the Newcastle sample, two organisations (FoodCycle and MS Society) accounted for 79% of all listings. The data reflects **who publishes to this API**, not the actual volunteering landscape. Many organisations operating locally don't appear at all.

### Stale listings

With no status field or expiry date, past events (e.g. a September 2025 run) persist indefinitely in search results. There is no API-side mechanism to filter these out. As of April 2026, the newest records in the system date from October 2025.

### Recommendations for consumers

1. **Treat results as leads, not live listings** — always verify with the organisation before committing
2. **Use ObjectID dates to deprioritise old records** — anything older than 6-12 months is more likely stale
3. **Don't rely on absence of requirements** — an empty requirements list usually means unpopulated, not "no requirements"
4. **Check apply links** — a working apply link is the strongest signal that a listing is still active
5. **Cross-reference with the organisation's own website** — the org description often contains a URL
