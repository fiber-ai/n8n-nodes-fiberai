import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';

type Getter = (record: IDataObject) => unknown;

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : undefined);
const get = (record: IDataObject, path: string): unknown =>
	path.split('.').reduce<unknown>((acc, key) => {
		if (acc === null || acc === undefined || typeof acc !== 'object') return undefined;
		return (acc as IDataObject)[key];
	}, record);

// Ten most useful company fields, flattened. Field names follow Fiber's response.
const companyFields: Record<string, Getter> = {
	name: (r) => r.preferred_name ?? first(r.names),
	domain: (r) => first(r.domains),
	linkedin_url: (r) =>
		r.linkedin_primary_slug ? `https://www.linkedin.com/company/${r.linkedin_primary_slug}` : undefined,
	industry: (r) => (first(r.li_industries) as IDataObject | undefined)?.name,
	employee_count_min: (r) => get(r, 'employee_count_consensus.gte'),
	employee_count_max: (r) => get(r, 'employee_count_consensus.lte'),
	headquarters: (r) => r.location_name,
	founded_on: (r) => r.founded_on_consensus,
	total_funding_usd: (r) => r.total_funding_consensus,
	description: (r) => r.short_description ?? r.li_headline,
};

// Ten most useful person fields, flattened.
const personFields: Record<string, Getter> = {
	name: (r) => r.name,
	headline: (r) => r.headline,
	linkedin_url: (r) => r.url ?? (r.primary_slug ? `https://www.linkedin.com/in/${r.primary_slug}` : undefined),
	linkedin_slug: (r) => r.primary_slug,
	location: (r) => r.locality,
	current_title: (r) => get(r, 'current_job.title'),
	current_company: (r) => get(r, 'current_job.company_name'),
	current_company_linkedin_id: (r) => get(r, 'current_job.linkedin_company_id'),
	has_work_email_on_file: (r) => r.has_work_email_on_file,
	has_phone_on_file: (r) => r.has_phone_on_file,
};

const isCompany = (record: IDataObject): boolean =>
	'linkedin_primary_slug' in record || 'preferred_name' in record || 'li_org_id' in record;

function simplify(record: IDataObject): IDataObject {
	const fields = isCompany(record) ? companyFields : personFields;
	const result: IDataObject = {};
	for (const [key, getter] of Object.entries(fields)) {
		const value = getter(record);
		result[key] = value === undefined ? null : (value as IDataObject[keyof IDataObject]);
	}
	return result;
}

function pick(record: IDataObject, paths: string[]): IDataObject {
	// Always keep an identifier so results can be matched back to Fiber.
	const idPath = isCompany(record) ? 'linkedin_primary_slug' : 'primary_slug';
	const result: IDataObject = {};
	for (const path of [idPath, ...paths.filter((p) => p !== idPath)]) {
		const value = get(record, path);
		result[path] = value === undefined ? null : (value as IDataObject[keyof IDataObject]);
	}
	return result;
}

/** Shape company or person records according to the node's 'Output' parameter. */
export function formatRecords(
	records: IDataObject[],
	output: string,
	selectedFields: string,
): INodeExecutionData[] {
	if (output === 'raw') return records.map((json) => ({ json }));
	if (output === 'selected') {
		const paths = selectedFields
			.split(',')
			.map((p) => p.trim())
			.filter(Boolean);
		return records.map((record) => ({ json: pick(record, paths) }));
	}
	return records.map((record) => ({ json: simplify(record) }));
}

/** 'Output' and 'Fields' parameters, shown for the given resource. */
export function outputProperties(show: Record<string, string[]>): INodeProperties[] {
	return [
		{
			displayName: 'Output',
			name: 'output',
			type: 'options',
			default: 'simplified',
			displayOptions: { show },
			options: [
				{
					name: 'Raw',
					value: 'raw',
					description: 'Return every field Fiber sends back',
				},
				{
					name: 'Selected Fields',
					value: 'selected',
					description: 'Return only the fields you list',
				},
				{
					name: 'Simplified',
					value: 'simplified',
					description: 'Return the 10 most useful fields, flattened',
				},
			],
		},
		{
			displayName: 'Fields',
			name: 'fields',
			type: 'string',
			default: '',
			required: true,
			placeholder: 'e.g. name, headline, current_job.title',
			description:
				'Comma-separated field names to return. Use dots for nested fields. The LinkedIn slug is always included.',
			displayOptions: { show: { ...show, output: ['selected'] } },
		},
	];
}

/** postReceive for enrich operations: one item per match in output.data, shaped by 'Output'. */
export async function formatEnrichResponse(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const output = this.getNodeParameter('output', 'simplified') as string;
	const selectedFields = output === 'selected' ? (this.getNodeParameter('fields', '') as string) : '';
	const records: IDataObject[] = [];
	for (const item of items) {
		const data = ((item.json.output ?? {}) as IDataObject).data;
		if (Array.isArray(data)) records.push(...(data as IDataObject[]));
	}
	return formatRecords(records, output, selectedFields);
}
