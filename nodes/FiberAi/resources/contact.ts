import {
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
	type INodeProperties,
} from 'n8n-workflow';

const showForContact = { resource: ['contact'] };

/** Stop before spending credits when nothing would be revealed, and drop an empty company domain. */
async function validateReveal(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body = (requestOptions.body ?? {}) as IDataObject;
	const types = (body.enrichmentType ?? {}) as IDataObject;
	if (!types.getWorkEmails && !types.getPersonalEmails && !types.getPhoneNumbers) {
		throw new NodeOperationError(this.getNode(), 'Nothing selected to reveal', {
			description:
				"Turn on at least one of 'Get Work Emails', 'Get Personal Emails' or 'Get Phone Numbers'.",
		});
	}
	const company = body.company as IDataObject | undefined;
	if (company && !String(company.value ?? '').trim()) delete body.company;
	return requestOptions;
}

export const contactDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showForContact },
		options: [
			{
				name: 'Reveal',
				value: 'reveal',
				action: 'Reveal emails and phone numbers for a person',
				description: 'Get work email, personal email and phone for a LinkedIn profile',
				routing: {
					send: { preSend: [validateReveal] },
					request: { method: 'POST', url: '/v1/contact-details/single', timeout: 120000 },
					output: {
						postReceive: [{ type: 'rootProperty', properties: { property: 'output.profile' } }],
					},
				},
			},
		],
		default: 'reveal',
	},
	{
		displayName: 'LinkedIn URL',
		name: 'linkedinUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://www.linkedin.com/in/williamhgates',
		description: 'Profile URL, slug, Sales Navigator URN or numeric user ID',
		displayOptions: { show: showForContact },
		routing: { send: { type: 'body', property: 'linkedinUrl', value: '={{ $value.trim() }}' } },
	},
	{
		displayName: 'Get Work Emails',
		name: 'getWorkEmails',
		type: 'boolean',
		default: true,
		description: 'Whether to look for work emails. Costs 2 credits.',
		displayOptions: { show: showForContact },
		routing: { send: { type: 'body', property: 'enrichmentType.getWorkEmails' } },
	},
	{
		displayName: 'Get Personal Emails',
		name: 'getPersonalEmails',
		type: 'boolean',
		default: false,
		description: 'Whether to look for personal emails. Costs 2 credits.',
		displayOptions: { show: showForContact },
		routing: { send: { type: 'body', property: 'enrichmentType.getPersonalEmails' } },
	},
	{
		displayName: 'Get Phone Numbers',
		name: 'getPhoneNumbers',
		type: 'boolean',
		default: false,
		description: 'Whether to look for phone numbers. Costs 3 credits.',
		displayOptions: { show: showForContact },
		routing: { send: { type: 'body', property: 'enrichmentType.getPhoneNumbers' } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForContact },
		options: [
			{
				displayName: 'Current Company Domain',
				name: 'companyDomain',
				type: 'string',
				default: '',
				placeholder: 'e.g. openai.com',
				description:
					"Work emails that don't match this company are returned separately, in 'unmatchedWorkEmails'",
				routing: {
					send: {
						type: 'body',
						property: 'company',
						value: '={{ { identifier: "domain", value: $value.trim() } }}',
					},
				},
			},
			{
				displayName: 'Validation Patience',
				name: 'patience',
				type: 'options',
				default: 'MEDIUM',
				description: 'How long to spend checking that emails are deliverable. Higher is slower but more accurate.',
				options: [
					{ name: 'Extreme', value: 'EXTREME' },
					{ name: 'High', value: 'HIGH' },
					{ name: 'Low', value: 'LOW' },
					{ name: 'Maximum', value: 'MAXIMUM' },
					{ name: 'Medium', value: 'MEDIUM' },
					{ name: 'Minimum', value: 'MINIMUM' },
				],
				routing: { send: { type: 'body', property: 'patience' } },
			},
		],
	},
];
