import {
	NodeOperationError,
	type DeclarativeRestApiSettings,
	type IDataObject,
	type IExecutePaginationFunctions,
	type INodeExecutionData,
	type INodeProperties,
} from 'n8n-workflow';
import { formatRecords, outputProperties } from '../shared/output';

const showForSearch = { resource: ['search'] };

// Fiber accepts up to 1000 results per page on all three searches.
const MAX_PAGE_SIZE = 1000;
// Page size used when 'Return All' is on, to keep each request quick.
const RETURN_ALL_PAGE_SIZE = 100;
const SEARCH_TIMEOUT_MS = 60000;

function parseSearchParams(this: IExecutePaginationFunctions, operation: string): IDataObject {
	const name = operation === 'companies' ? 'companySearchParams' : 'peopleSearchParams';
	const raw = this.getNodeParameter(name, {}) as unknown;
	if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as IDataObject;
	try {
		const parsed = JSON.parse(String(raw)) as unknown;
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as IDataObject;
	} catch {
		// handled below
	}
	throw new NodeOperationError(this.getNode(), "'Filters (JSON)' isn't a valid JSON object", {
		description:
			'Check the brackets, quotes and commas, or start from the example. Every filter is listed at https://api.fiber.ai/ai-docs/index.md.',
	});
}

/**
 * Runs a Fiber search and follows its cursor for 'Return All' or until 'Limit' is reached.
 * Natural-language search pages with nextPageToken/pageToken, filter searches with nextCursor/cursor.
 */
async function paginateSearch(
	this: IExecutePaginationFunctions,
	requestData: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	const operation = this.getNodeParameter('operation') as string;
	const returnAll = this.getNodeParameter('returnAll', false) as boolean;
	const limit = returnAll ? Number.POSITIVE_INFINITY : (this.getNodeParameter('limit', 50) as number);
	const output = this.getNodeParameter('output', 'simplified') as string;
	const selectedFields = output === 'selected' ? (this.getNodeParameter('fields', '') as string) : '';
	const isNaturalLanguage = operation === 'naturalLanguage';

	const body: IDataObject = { ...((requestData.options.body as IDataObject) ?? {}) };
	if (!isNaturalLanguage) body.searchParams = parseSearchParams.call(this, operation);

	const records: IDataObject[] = [];
	let cursor: string | undefined;
	do {
		const remaining = limit - records.length;
		body.pageSize = returnAll ? RETURN_ALL_PAGE_SIZE : Math.min(remaining, MAX_PAGE_SIZE);
		if (cursor) body[isNaturalLanguage ? 'pageToken' : 'cursor'] = cursor;

		const [page] = await this.makeRoutingRequest({
			...requestData,
			options: { ...requestData.options, body: { ...body } },
		});
		const responseOutput = ((page?.json ?? {}) as IDataObject).output as IDataObject | undefined;

		let rows: IDataObject[];
		if (isNaturalLanguage) {
			const results = (responseOutput?.results ?? {}) as IDataObject;
			rows = (results.companies ?? results.people ?? []) as IDataObject[];
			cursor = (responseOutput?.nextPageToken as string | null | undefined) ?? undefined;
		} else {
			rows = (responseOutput?.data ?? []) as IDataObject[];
			cursor = (responseOutput?.nextCursor as string | null | undefined) ?? undefined;
		}
		records.push(...rows);
		// Stop on an empty page even if a cursor came back, so a bad cursor can't loop forever.
		if (rows.length === 0) break;
	} while (cursor && records.length < limit);

	return formatRecords(records.slice(0, limit), output, selectedFields);
}

const searchRouting = (url: string) => ({
	request: { method: 'POST' as const, url, timeout: SEARCH_TIMEOUT_MS },
	operations: { pagination: paginateSearch },
});

export const searchDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showForSearch },
		options: [
			{
				name: 'Companies',
				value: 'companies',
				action: 'Search companies with filters',
				description: 'Find companies that match a set of filters',
				routing: searchRouting('/v1/company-search'),
			},
			{
				name: 'Natural Language',
				value: 'naturalLanguage',
				action: 'Search companies or people in plain words',
				description: 'Describe who you are looking for and Fiber turns it into filters',
				routing: searchRouting('/v1/nlp-search/run'),
			},
			{
				name: 'People',
				value: 'people',
				action: 'Search people with filters',
				description: 'Find people that match a set of filters',
				routing: searchRouting('/v1/people-search'),
			},
		],
		default: 'naturalLanguage',
	},

	// Natural language
	{
		displayName: 'Query',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Senior product managers at Series A fintech startups in New York',
		description: 'Describe the companies or people to find. Fiber returns one or the other, never both.',
		typeOptions: { rows: 3 },
		displayOptions: { show: { ...showForSearch, operation: ['naturalLanguage'] } },
		routing: { send: { type: 'body', property: 'query' } },
	},

	// Filter-based search. Company and people filters differ, so each has its own field and example.
	{
		displayName: 'Filters (JSON)',
		name: 'companySearchParams',
		type: 'json',
		required: true,
		default: '{\n  "industriesV2": { "anyOf": ["Software Development"] }\n}',
		description:
			'Company filters as JSON. See <a href="https://api.fiber.ai/ai-docs/companySearch.md" target="_blank">every company filter</a>.',
		displayOptions: { show: { ...showForSearch, operation: ['companies'] } },
	},
	{
		displayName: 'Filters (JSON)',
		name: 'peopleSearchParams',
		type: 'json',
		required: true,
		default:
			'{\n  "jobTitleV2": { "anyOf": [{ "type": "static-groups", "groups": ["founder"] }] }\n}',
		description:
			'People filters as JSON. See <a href="https://api.fiber.ai/ai-docs/peopleSearch.md" target="_blank">every people filter</a>.',
		displayOptions: { show: { ...showForSearch, operation: ['people'] } },
	},

	// Shared
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: showForSearch },
		routing: { send: { paginate: true } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1, maxValue: MAX_PAGE_SIZE },
		description: 'Max number of results to return',
		displayOptions: { show: { ...showForSearch, returnAll: [false] } },
	},
	{
		displayName: 'Return All uses one credit per result and keeps going until Fiber has no more results',
		name: 'returnAllNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: { ...showForSearch, returnAll: [true] } },
	},
	...outputProperties(showForSearch),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForSearch },
		options: [
			{
				displayName: 'Company Exclusion List IDs',
				name: 'companyExclusionListIDs',
				type: 'string',
				default: '',
				placeholder: 'e.g. list_123, list_456',
				description: 'Comma-separated IDs of company exclusion lists. Matching companies are left out.',
				routing: {
					send: {
						type: 'body',
						property: 'companyExclusionListIDs',
						value: '={{ $value.split(",").map(s => s.trim()).filter(Boolean) }}',
					},
				},
			},
		],
	},
	{
		displayName: 'Natural Language Options',
		name: 'naturalLanguageOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { ...showForSearch, operation: ['naturalLanguage'] } },
		options: [
			{
				displayName: 'Detailed Education',
				name: 'getDetailedEducation',
				type: 'boolean',
				default: false,
				description: 'Whether to add school details to each person. Slower. Defaults to false.',
				routing: { send: { type: 'body', property: 'getDetailedEducation' } },
			},
			{
				displayName: 'Detailed Work Experience',
				name: 'getDetailedWorkExperience',
				type: 'boolean',
				default: false,
				description: 'Whether to add employer details to each job. Slower. Defaults to false.',
				routing: { send: { type: 'body', property: 'getDetailedWorkExperience' } },
			},
		],
	},
];
