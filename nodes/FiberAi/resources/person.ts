import type { INodeProperties } from 'n8n-workflow';
import { formatEnrichResponse, outputProperties } from '../shared/output';

const showForPerson = { resource: ['person'] };
const showForLookup = (lookupBy: string) => ({ ...showForPerson, lookupBy: [lookupBy] });

export const personDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showForPerson },
		options: [
			{
				name: 'Enrich',
				value: 'enrich',
				action: 'Enrich a person',
				description: 'Look up a person by LinkedIn URL, email, or name and company',
				routing: {
					request: { method: 'POST', url: '/v1/kitchen-sink/person', timeout: 60000 },
					output: { postReceive: [formatEnrichResponse] },
				},
			},
		],
		default: 'enrich',
	},
	{
		displayName: 'Lookup By',
		name: 'lookupBy',
		type: 'options',
		default: 'linkedinUrl',
		displayOptions: { show: showForPerson },
		options: [
			{ name: 'Email', value: 'email' },
			{ name: 'LinkedIn URL', value: 'linkedinUrl' },
			{ name: 'Name and Company Domain', value: 'nameAndDomain' },
		],
	},
	{
		displayName: 'LinkedIn URL',
		name: 'linkedinUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://www.linkedin.com/in/williamhgates',
		displayOptions: { show: showForLookup('linkedinUrl') },
		routing: {
			send: {
				type: 'body',
				property: 'profileIdentifier',
				value: '={{ { identifier: "linkedinUrl", value: $value.trim() } }}',
			},
		},
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		displayOptions: { show: showForLookup('email') },
		routing: { send: { type: 'body', property: 'emailAddress', value: '={{ $value.trim() }}' } },
	},
	{
		displayName: 'Full Name',
		name: 'personName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Jane Doe',
		displayOptions: { show: showForLookup('nameAndDomain') },
		routing: { send: { type: 'body', property: 'personName.value' } },
	},
	{
		displayName: 'Company Domain',
		name: 'companyDomain',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. fiber.ai',
		displayOptions: { show: showForLookup('nameAndDomain') },
		routing: {
			send: {
				type: 'body',
				property: 'companyDomain.value',
				value:
					'={{ $value.trim().replace(/^https?:\\/\\//i, "").replace(/^www\\./i, "").split(/[\\/?#]/)[0].toLowerCase() }}',
			},
		},
	},
	...outputProperties(showForPerson),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForPerson },
		options: [
			{
				displayName: 'Detailed Education',
				name: 'getDetailedEducation',
				type: 'boolean',
				default: false,
				description: 'Whether to add school details to each education entry. Defaults to false.',
				routing: { send: { type: 'body', property: 'getDetailedEducation' } },
			},
			{
				displayName: 'Detailed Work Experience',
				name: 'getDetailedWorkExperience',
				type: 'boolean',
				default: false,
				description: 'Whether to add company domain, size and revenue to each job. Defaults to false.',
				routing: { send: { type: 'body', property: 'getDetailedWorkExperience' } },
			},
			{
				displayName: 'Live Fetch',
				name: 'liveFetch',
				type: 'boolean',
				default: false,
				description:
					'Whether to fetch the profile from LinkedIn in real time. Costs 2 extra credits. Defaults to false.',
				routing: { send: { type: 'body', property: 'liveFetch' } },
			},
			{
				displayName: 'Max Results',
				name: 'numProfiles',
				type: 'number',
				default: 1,
				typeOptions: { minValue: 1, maxValue: 10 },
				description: 'Max number of matches to return. Each match is its own item. Defaults to 1.',
				routing: { send: { type: 'body', property: 'numProfiles' } },
			},
		],
	},
];
