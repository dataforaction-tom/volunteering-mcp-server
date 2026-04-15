import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { apiGet, errorContent, jsonContent } from "./api.js";

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: "volunteering-mcp-server",
  version: "1.0.0",
});

// All tools in this server are read-only queries against a public API
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

/** Wraps an API call in the standard MCP response/error format. */
async function handleApiCall(path: string, params?: Record<string, string>) {
  try {
    const data = await apiGet(path, params);
    return jsonContent(data);
  } catch (error) {
    return errorContent(error);
  }
}

// Reusable schema for geo-search tools
const geoSchema = {
  lat: z.number().min(-90).max(90).describe("Latitude of the search centre, e.g. 51.509"),
  lon: z.number().min(-180).max(180).describe("Longitude of the search centre, e.g. -0.118"),
  distance: z.number().int().positive().describe("Search radius in metres, e.g. 5000 for 5 km"),
};

function geoParams(p: { lat: number; lon: number; distance: number }) {
  return { lat: String(p.lat), lon: String(p.lon), distance: String(p.distance) };
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

server.registerTool(
  "volunteering_list_activities",
  {
    title: "List volunteering activities",
    description:
      "Returns a list of all volunteering activity identifiers and their labels. Use this for a high-level overview of what activities exist in the system.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/activity")
);

server.registerTool(
  "volunteering_list_all_activities",
  {
    title: "List all activities with full details",
    description:
      "Returns all volunteering activities with all available details — descriptions, sessions, locations, organisations, causes. Warning: this can be a large response.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/activity_all")
);

server.registerTool(
  "volunteering_get_activity",
  {
    title: "Get activity by ID",
    description:
      "Retrieve a single volunteering activity with full details (description, sessions, locations, organisation, causes) by its identifier.",
    inputSchema: {
      id: z
        .string()
        .describe(
          "The activity identifier — the local part of its URI, e.g. '68f792b0bf48f6d5969d0ead'"
        ),
    },
    annotations: READ_ONLY,
  },
  ({ id }) => handleApiCall("/activity_by_id", { id })
);

server.registerTool(
  "volunteering_search_activities_by_name",
  {
    title: "Search activities by name",
    description:
      "Find volunteering activities whose label matches a given name. Supports Lucene query syntax (e.g. append ~ for fuzzy matching).",
    inputSchema: {
      name: z
        .string()
        .min(1)
        .describe("The name or search term to match against activity labels. Supports Lucene syntax, e.g. 'Childbirth' or 'garden~'"),
    },
    annotations: READ_ONLY,
  },
  ({ name }) => handleApiCall("/activity_by_name", { name })
);

server.registerTool(
  "volunteering_search_activities",
  {
    title: "Search activities by text",
    description:
      "Full-text search across activity labels and descriptions. Returns identifiers and labels sorted by relevance. Better than name search when looking for activities by topic or keyword.",
    inputSchema: {
      query: z
        .string()
        .min(1)
        .describe("Free-text search query, e.g. 'biodiversity' or 'mental health'"),
    },
    annotations: READ_ONLY,
  },
  ({ query }) => handleApiCall("/activity_search", { query })
);

server.registerTool(
  "volunteering_activities_near_location",
  {
    title: "Find activities near a location",
    description:
      "Find volunteering activities with sessions near a geographical point. Returns activities with full details (organisation, roles, requirements, locations) ordered by distance. Distance is in metres.",
    inputSchema: geoSchema,
    annotations: READ_ONLY,
  },
  (params) => handleApiCall("/activity_by_location", geoParams(params))
);

server.registerTool(
  "volunteering_activities_near_location_list",
  {
    title: "List activities near a location (flat/tabular)",
    description:
      "A lighter-weight alternative to volunteering_activities_near_location. Returns a flat tabular list of activities near a geographical point — with activity ID, name, description, lat/lon, distance in metres, and organisation name. Faster and simpler when you don't need the full nested structure (roles, requirements, sessions). Distance is in metres.",
    inputSchema: geoSchema,
    annotations: READ_ONLY,
  },
  (params) => handleApiCall("/activity_by_location_list", geoParams(params))
);

server.registerTool(
  "volunteering_activities_near_location_details",
  {
    title: "List activities near a location with cause details (flat/tabular)",
    description:
      "Like volunteering_activities_near_location_list but also includes the organisation's causes (concatenated). Returns a flat tabular list with activity ID, name, description, lat/lon, distance in metres, organisation name/description, and causes. Good for filtering by cause without fetching full graph data.",
    inputSchema: geoSchema,
    annotations: READ_ONLY,
  },
  (params) => handleApiCall("/activity_by_location_list_details", geoParams(params))
);

server.registerTool(
  "volunteering_count_activities",
  {
    title: "Count activities",
    description: "Returns the total number of volunteering activities in the system.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/activity_count")
);

server.registerTool(
  "volunteering_list_activity_ids",
  {
    title: "List all activity IDs",
    description:
      "Returns a simple flat list of all activity identifiers in the system. Lightweight — no labels or details, just IDs. Useful for enumeration or counting.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/activity_list")
);

// ---------------------------------------------------------------------------
// Organisations
// ---------------------------------------------------------------------------

server.registerTool(
  "volunteering_get_organisation",
  {
    title: "Get organisation by ID",
    description:
      "Retrieve detailed information about a volunteer-involving organisation by its identifier — including its activities, roles, sessions, locations, causes, and requirements.",
    inputSchema: {
      id: z
        .string()
        .describe(
          "The organisation identifier — the local part of its URI, e.g. '684059665d271835a2253c9d'"
        ),
    },
    annotations: READ_ONLY,
  },
  ({ id }) => handleApiCall("/organisation", { id })
);

server.registerTool(
  "volunteering_list_organisations",
  {
    title: "List all organisations",
    description:
      "Returns all volunteer-involving organisations with their identifiers, plus the identifiers and titles of their activities.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/organisations")
);

server.registerTool(
  "volunteering_search_organisations_by_name",
  {
    title: "Search organisations by name",
    description:
      "Find volunteer-involving organisations whose name matches a given term. Supports Lucene query syntax (e.g. append ~ for fuzzy matching).",
    inputSchema: {
      name: z
        .string()
        .min(1)
        .describe("The name to match, e.g. 'green~' for fuzzy matching"),
    },
    annotations: READ_ONLY,
  },
  ({ name }) => handleApiCall("/organisation_by_name", { name })
);

server.registerTool(
  "volunteering_search_organisations",
  {
    title: "Search organisations by text",
    description:
      "Full-text search across organisation names, descriptions, and purposes. Returns identifiers and labels sorted by relevance.",
    inputSchema: {
      query: z
        .string()
        .min(1)
        .describe("Free-text search query, e.g. 'technology' or 'community network'"),
    },
    annotations: READ_ONLY,
  },
  ({ query }) => handleApiCall("/organisation_search", { query })
);

server.registerTool(
  "volunteering_count_organisations",
  {
    title: "Count organisations",
    description:
      "Returns the total number of volunteer-involving organisations in the system.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/organisation_count")
);

server.registerTool(
  "volunteering_list_organisation_ids",
  {
    title: "List all organisation IDs",
    description:
      "Returns a simple flat list of all organisation identifiers in the system. Lightweight — no names or details, just IDs. Useful for enumeration or counting.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/organisation_list")
);

// ---------------------------------------------------------------------------
// Taxonomy (causes, requirements)
// ---------------------------------------------------------------------------

server.registerTool(
  "volunteering_list_causes",
  {
    title: "List causes",
    description:
      "Returns the list of charitable causes that can be linked to volunteering activities and organisations. Useful for filtering or understanding what cause categories exist.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/cause")
);

server.registerTool(
  "volunteering_list_requirements",
  {
    title: "List requirements",
    description:
      "Returns the list of requirements (e.g. DBS check, driving licence) that can be linked to volunteering activities and organisations.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/requirement")
);

server.registerTool(
  "volunteering_list_taxonomy",
  {
    title: "List taxonomy",
    description:
      "Returns categories and concepts related to volunteering activities — the full taxonomy used to classify activities.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/taxonomy")
);

// ---------------------------------------------------------------------------
// Cross-cutting / utility
// ---------------------------------------------------------------------------

server.registerTool(
  "volunteering_describe",
  {
    title: "Describe any resource by ID",
    description:
      "Returns a concise bounded description of any single identified resource in the system — all the properties directly attached to that identifier, without traversing to linked resources. Useful when you have an ID but don't know what type of thing it is.",
    inputSchema: {
      id: z
        .string()
        .describe("The identifier of any resource in the system, e.g. '68f5406090268edd4a86435a'"),
    },
    annotations: READ_ONLY,
  },
  ({ id }) => handleApiCall("/describe", { id })
);

server.registerTool(
  "volunteering_search",
  {
    title: "Combined search (activities + organisations)",
    description:
      "Free-text search that simultaneously queries both activities and organisations. Both search terms are required — use a broad term like '*' if you only want to search one dimension.",
    inputSchema: {
      activityQuery: z
        .string()
        .min(1)
        .describe("Search query for activities, e.g. 'training' or '*' for all"),
      organisationQuery: z
        .string()
        .min(1)
        .describe("Search query for organisations, e.g. 'community' or '*' for all"),
    },
    annotations: READ_ONLY,
  },
  ({ activityQuery, organisationQuery }) =>
    handleApiCall("/search", { activityQuery, organisationQuery })
);

server.registerTool(
  "volunteering_get_schema",
  {
    title: "Get the volunteering data model",
    description:
      "Returns the Volunteering and Social Action Data Model / Ontology — the vocabulary used to describe activities, organisations, and volunteering management systems. Useful for understanding the data structure and what properties/types exist.",
    inputSchema: {},
    annotations: READ_ONLY,
  },
  () => handleApiCall("/schema")
);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

const transport = new StdioServerTransport();
try {
  await server.connect(transport);
} catch (err) {
  process.stderr.write(
    JSON.stringify({ ts: new Date().toISOString(), level: "error", message: String(err) }) + "\n"
  );
  process.exit(1);
}
