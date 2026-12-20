import ProjectDatesUpdate from './main';

import dayjs, { Dayjs } from 'dayjs';
import minMax from 'dayjs/plugin/minMax';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import dayjsBusinessDays from 'dayjs-business-days2';

// Minimal mock for App and Manifest interfaces
import {
	WorkspaceLeaf,
	Vault,
	MetadataCache,
	Scope,
	Keymap,
} from 'obsidian';


interface MockApp {
	workspace: {
		getLeavesOfType: (viewType: string) => WorkspaceLeaf[];
	};
	vault: Vault;
	metadataCache: MetadataCache;
	scope: Scope;
	keymap: Keymap;
}

interface MockManifest {
	id: string;
	name: string;
	version: string;
	minAppVersion: string;
	description: string;
	author: string;
	isDesktopOnly: boolean;
}

dayjs.extend(minMax);
dayjs.extend(dayjsBusinessDays);
dayjs.extend(customParseFormat);

dayjs.extend(minMax);
dayjs.extend(dayjsBusinessDays);
dayjs.extend(customParseFormat);

describe('calculate_new_dates', () => {
	let plugin: ProjectDatesUpdate;
	let mockApp: MockApp;
	let mockManifest: MockManifest;

	beforeEach(() => {
		mockApp = {
			workspace: {
				getLeavesOfType: () => [],
			},
		};
		mockManifest = {
			id: 'test-plugin',
			name: 'Test Plugin',
			version: '1.0.0',
			minAppVersion: '1.0.0',
			description: 'Test',
			author: 'Test',
			isDesktopOnly: false,
		};
		plugin = new ProjectDatesUpdate(mockApp, mockManifest);
	});

	it('should use frontmatter start_date when no upstream dependencies', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-06');
	});

	it('should use max upstream dependency end date + 1 day as start_date', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates: Dayjs[] = [
			dayjs('2026-01-10'),
			dayjs('2026-01-08'),
			dayjs('2026-01-12'),
		];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-12');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-17');
	});

	it('should calculate end_date as start_date + duration_wd days', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 10,
			end_date: '2026-01-10',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(10);
		expect(result.duration_total).toBe(10);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-11');
	});

	it('should use end_to_start dates to calculate start_date when present', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			end_to_start: ['2026-01-10', '2026-01-08'],
		};
		const upstream_dep_end_dates: Dayjs[] = [
			dayjs('2026-01-10'),
			dayjs('2026-01-08'),
		];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-10');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-15');
	});

	it('should ignore frontmatter start_date when end_to_start dates exist', async () => {
		// if there are dependencies, the start_date of the current phase
		// is not considered as it should be determined from the deps
		const frontmatter = {
			start_date: '2026-01-20',
			duration_wd: 3,
			end_date: '2026-01-22',
			end_to_start: ['2026-01-10', '2026-01-15'],
		};
		const upstream_dep_end_dates: Dayjs[] = [
			dayjs('2026-01-10'),
			dayjs('2026-01-15'),
		];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-15');
		expect(result.duration_wd).toBe(3);
		expect(result.duration_total).toBe(3);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-18');
	});

	it('should handle empty end_to_start array', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			end_to_start: [],
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-06');
	});

	it('should recalculate dates when new dependency added', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates: Dayjs[] = [dayjs('2026-01-10')];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-10');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-15');

		// Add new dependency with later date
		const newUpstreamDeps: Dayjs[] = [
			...upstream_dep_end_dates,
			dayjs('2026-01-15'),
		];
		const newResult = plugin.calculate_new_dates(
			frontmatter,
			newUpstreamDeps,
		);

		expect(newResult.start_date.format('YYYY-MM-DD')).toBe('2026-01-15');
		expect(newResult.duration_wd).toBe(5);
		expect(newResult.duration_total).toBe(5);
		expect(newResult.end_date.format('YYYY-MM-DD')).toBe('2026-01-20');
	});
});

describe('calculate_new_dates with holidays and personal absences', () => {
	let plugin: ProjectDatesUpdate;
	let mockApp: MockApp;
	let mockManifest: MockManifest;

	beforeEach(() => {
		mockApp = {
			workspace: {
				getLeavesOfType: () => [],
			},
		};
		mockManifest = {
			id: 'test-plugin',
			name: 'Test Plugin',
			version: '1.0.0',
			minAppVersion: '1.0.0',
			description: 'Test',
			author: 'Test',
			isDesktopOnly: false,
		};
		plugin = new ProjectDatesUpdate(mockApp, mockManifest);
	});

	it('should exclude holiday_dates when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-09'),
		]); // Fri Jan 2 and Fri Jan 9
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 10,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(10);
		expect(result.duration_total).toBe(12);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-13');
	});

	it('should exclude personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([dayjs('2026-01-02')]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-03'), dayjs('2026-01-04')])], // Sat Jan 3 and Sun Jan 4
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(8); // 5 working days + 1 holiday + 2 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-09');
	});

	it('should exclude both holidays and personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-09'),
		]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-03')])], // Sat Jan 3
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(13); // 5 working days + 2 holidays + 1 personal absence + 5 weekend days
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-14');
	});
});

describe('calculate_new_dates with limited working_days', () => {
	let plugin: ProjectDatesUpdate;
	let mockApp: MockApp;
	let mockManifest: MockManifest;

	beforeEach(() => {
		mockApp = {
			workspace: {
				getLeavesOfType: () => [],
			},
		};
		mockManifest = {
			id: 'test-plugin',
			name: 'Test Plugin',
			version: '1.0.0',
			minAppVersion: '1.0.0',
			description: 'Test',
			author: 'Test',
			isDesktopOnly: false,
		};
		plugin = new ProjectDatesUpdate(mockApp, mockManifest);
	});

	it('should exclude holiday_dates when calculating business days', async () => {
		plugin.working_days = [1, 2, 3]; // Only Monday, Tuesday, Wednesday
		plugin.holiday_dates = new Set([
			dayjs('2026-01-05'), // Tuesday
		]);
		const frontmatter = {
			start_date: '2026-01-01', // Thursday
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(9); // 5 working days + 4 weekend days
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-09');
	});

	it('should exclude personal absences when calculating business days', async () => {
		plugin.working_days = [1, 2, 3, 4, 5];
		plugin.personal_calendar_dates = new Map([
			['JANE', new Set([dayjs('2026-01-07'), dayjs('2026-01-14')])], // Wed Jan 7 and Wed Jan 14
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'jane',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(10); // 5 working days + 5 personal absence days
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-10');
	});

	it('should exclude both holidays and personal absences when calculating business days', async () => {
		plugin.working_days = [1, 2, 3]; // Only Monday, Tuesday, Wednesday
		plugin.holiday_dates = new Set([
			dayjs('2026-01-05'), // Tuesday
		]);
		plugin.personal_calendar_dates = new Map([
			['BOB', new Set([dayjs('2026-01-07')])], // Thursday (not a working day anyway)
		]);
		const frontmatter = {
			start_date: '2026-01-01', // Thursday
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'bob',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(14); // 5 working days + 9 weekend days
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-14');
	});

	it('should push start_date to first working day if it falls on non-working day', async () => {
		plugin.working_days = [1, 2, 3]; // Only Monday, Tuesday, Wednesday
		const frontmatter = {
			start_date: '2026-01-01', // Thursday
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'bob',
		};
		const upstream_dep_end_dates: Dayjs[] = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-05'); // Next Monday
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-09');
	});
});
