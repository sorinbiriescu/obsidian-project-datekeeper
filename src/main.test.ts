import ProjectDatesUpdate, {
	ProjectDatesUpdate as ProjectDatesUpdateType,
} from './main';

import dayjs from 'dayjs';
import minMax from 'dayjs/plugin/minMax';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import dayjsBusinessDays from 'dayjs-business-days2';

import ProjectPhase from './phase';

dayjs.extend(minMax);
dayjs.extend(dayjsBusinessDays);
dayjs.extend(customParseFormat);

describe('ProjectPhase parsing', () => {
	it('should parse valid frontmatter with all fields', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			end_date: '2024-01-10',
			duration_wd: 5,
			end_to_start: ['[[dep1]]', '[[dep2]]'],
		};

		const phase = new ProjectPhase(file_path, frontmatter);

		expect(phase.file_path).toBe(file_path);
		expect(phase.start_date_strfmt).toBe('2024-01-01');
		expect(phase.end_date_strfmt).toBe('2024-01-10');
		expect(phase.duration_wd).toBe(5);
		expect(phase.end_to_start).toEqual(['[[dep1]]', '[[dep2]]']);
	});

	it('should parse valid frontmatter with only start_date and duration_wd', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			duration_wd: 5,
		};

		const phase = new ProjectPhase(file_path, frontmatter);

		expect(phase.file_path).toBe(file_path);
		expect(phase.start_date_strfmt).toBe('2024-01-01');
		expect(phase.duration_wd).toBe(5);
	});

	it('should parse valid frontmatter with only start_date and end_date', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			end_date: '2024-01-10',
		};

		const phase = new ProjectPhase(file_path, frontmatter);

		expect(phase.file_path).toBe(file_path);
		expect(phase.start_date_strfmt).toBe('2024-01-01');
		expect(phase.end_date_strfmt).toBe('2024-01-10');
	});

	it('should parse valid frontmatter with only duration_wd and end_date', () => {
		const file_path = 'test.md';
		const frontmatter = {
			duration_wd: 5,
			end_date: '2024-01-10',
		};

		const phase = new ProjectPhase(file_path, frontmatter);

		expect(phase.file_path).toBe(file_path);
		expect(phase.duration_wd).toBe(5);
		expect(phase.end_date_strfmt).toBe('2024-01-10');
	});

	it('should throw error when frontmatter is empty', () => {
		const file_path = 'test.md';
		const frontmatter = {};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Project phase has no frontmatter: ${file_path}`,
		);
	});

	it('should throw error when start_date is invalid', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: 'invalid-date',
			duration_wd: 5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed on start date for file: ${file_path}`,
		);
	});

	it('should throw error when start_date is empty string', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '',
			duration_wd: 5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed on start date for file: ${file_path}`,
		);
	});

	it('should throw error when end_date is invalid', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			end_date: 'invalid-date',
			duration_wd: 5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed on end date for file: ${file_path}`,
		);
	});

	it('should throw error when duration_wd is zero', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			duration_wd: 0,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed for duration for file: ${file_path}`,
		);
	});

	it('should throw error when duration_wd is negative', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			duration_wd: -5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed for duration for file: ${file_path}`,
		);
	});

	it('should throw error when end_to_start is not an array', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			end_to_start: 'not-an-array',
			duration_wd: 5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed on end_to_start property type for file: ${file_path}`,
		);
	});

	it('should throw error when end_to_start contains non-string entry', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			end_to_start: ['[[dep1]]', 123],
			duration_wd: 5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed on end_to_start entry, not a string, for file: ${file_path}`,
		);
	});

	it('should throw error when end_to_start entry is not in wiki format', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			end_to_start: ['[[dep1]]', 'invalid-link-format'],
			duration_wd: 5,
		};

		expect(() => new ProjectPhase(file_path, frontmatter)).toThrow(
			`Validation failed on end_to_start_entry on link format, not in wiki format, for file: ${file_path}`,
		);
	});

	it('should handle optional end_to_start gracefully', () => {
		const file_path = 'test.md';
		const frontmatter = {
			start_date: '2024-01-01',
			duration_wd: 5,
		};

		const phase = new ProjectPhase(file_path, frontmatter);

		expect(phase.end_to_start).toEqual([]);
	});
});

describe('calculate_new_dates', () => {
	let plugin;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate();
		plugin.registerView = jest.fn();
		plugin.working_days = [0, 1, 2, 3, 4, 5, 6];
		await plugin.onload();
	});

	it('should use frontmatter start_date when no upstream dependencies', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates = [];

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
		const upstream_dep_end_dates = [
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
		const upstream_dep_end_dates = [];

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
		const upstream_dep_end_dates = [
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
		const upstream_dep_end_dates = [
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
		const upstream_dep_end_dates = [];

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
		const upstream_dep_end_dates = [dayjs('2026-01-10')];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-10');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-15');

		// Add new dependency with later date
		const newUpstreamDeps = [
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
	let plugin;
	let upstream_dep_end_dates;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate({}, {});
		plugin.registerView = jest.fn();
		plugin.working_days = [0, 1, 2, 3, 4, 5, 6];
		await plugin.onload();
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
		const upstream_dep_end_dates = [];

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
		const upstream_dep_end_dates = [];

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
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(7); // 5 working days + 1 holidays + 1 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-08');
	});
});

describe('calculate_new_dates with limited working_days', () => {
	let plugin;
	let upstream_dep_end_dates;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate({}, {});
		plugin.registerView = jest.fn();
		plugin.working_days = [1, 2, 3, 4, 5];
		await plugin.onload();
	});

	it('should exclude holiday_dates when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-05'),
		]); // Fri Jan 2 and Mon Jan 5
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 10,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(10);
		expect(result.duration_total).toBe(18);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-19');
	});

	it('should exclude personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-05'), dayjs('2026-01-06')])], // Sat Jan 3 and Sun Jan 4
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(11); // 5 working days + 2 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-12');
	});

	it('should exclude both holidays and personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-05'),
		]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-06')])], // Sat Jan 3
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(12); // 5 working days + 1 holidays + 1 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-13');
	});

	it('should push start_date to first working day if it falls on non-working day', async () => {
		plugin.holiday_dates = new Set([]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-05')])], // Sat Jan 3
		]);

		// Saturday Jan 3 2026
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 1,
			end_date: '2026-01-02',
			responsible: 'john',
		};
		const upstream_dep_end_dates = [dayjs('2026-01-05')];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-06'); // Monday Jan 5
		expect(result.duration_wd).toBe(1);
		expect(result.duration_total).toBe(1);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-07');
	});
});

describe('validate_file edge cases', () => {
	let plugin;
	let file_path;
	let data;
	let cache;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate({}, {});
		plugin.registerView = jest.fn();
		await plugin.onload();
	});

	beforeEach(() => {
		file_path = 'test.md';
		cache = { frontmatter: {} };
		plugin.required_properties = [
			'start_date',
			'end_date',
			'duration_wd',
			'end_to_start',
		];
	});


	it('should return false if file_cache is null', () => {
		cache = null;
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if file_cache.frontmatter is null', () => {
		cache.frontmatter = null;
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if file_cache.frontmatter is undefined', () => {
		cache.frontmatter = undefined;
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});
});

describe('deep_equality_check', () => {
	let plugin: ProjectDatesUpdateType;

	beforeEach(() => {
		plugin = new ProjectDatesUpdate();
	});

	it('should return true for identical strings', () => {
		// @ts-ignore - accessing private method for testing
		const result = plugin.deep_equality_check('value', 'value');
		expect(result).toBe(true);
	});

	it('should return false for different strings', () => {
		// @ts-ignore
		const result = plugin.deep_equality_check('value', 'other');
		expect(result).toBe(false);
	});

	it('should return true for empty strings', () => {
		// @ts-ignore
		const result = plugin.deep_equality_check('', '');
		expect(result).toBe(true);
	});

	it('should return false when comparing empty with non-empty', () => {
		// @ts-ignore
		const result = plugin.deep_equality_check('', 'value');
		expect(result).toBe(false);
	});
});

describe('deep_array_equality_check', () => {
	let plugin: ProjectDatesUpdateType;

	beforeEach(() => {
		plugin = new ProjectDatesUpdate();
	});

	it('should return true for identical arrays', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'b', 'c'],
			['a', 'b', 'c'],
		);
		expect(result).toBe(true);
	});

	it('should return true for arrays with same elements in different order', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'b', 'c'],
			['c', 'b', 'a'],
		);
		expect(result).toBe(true);
	});

	it('should return false for arrays with different lengths', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'b'],
			['a', 'b', 'c'],
		);
		expect(result).toBe(false);
	});

	it('should return false for arrays with different elements', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(['a', 'b'], ['a', 'c']);
		expect(result).toBe(false);
	});

	it('should return true for empty arrays', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check([], []);
		expect(result).toBe(true);
	});

	it('should return false when comparing empty with non-empty array', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check([], ['a']);
		expect(result).toBe(false);
	});

	it('should return true for arrays with duplicate values', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'a', 'b'],
			['a', 'b', 'a'],
		);
		expect(result).toBe(true);
	});
});

describe('dependency graphs', () => {
	let mockApp: any;
	let mockMetadataCache: any;
	let mockRefreshSidebar: jest.Mock;
	let mockNotice: jest.Mock;
	let plugin = new ProjectDatesUpdate();

	beforeEach(() => {
		mockApp = {
			vault: {},
			metadataCache: {
				getCachedFiles: jest.fn(),
				getFileCache: jest.fn(),
				getCache: jest.fn(),
				getFirstLinkpathDest: jest.fn(),
			},
		};
		mockRefreshSidebar = jest.fn();
		mockNotice = jest.fn();

		plugin = new ProjectDatesUpdate();
		plugin.app = mockApp;
		plugin.refresh_sidebar = mockRefreshSidebar;
		plugin.notice = mockNotice;

		mockMetadataCache = mockApp.metadataCache;
	});

	describe('build_dependency_graph', () => {
		it('should build empty graph when no files present', () => {
			mockMetadataCache.getCachedFiles.mockReturnValue([]);
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(0);
		});

		it('should build graph with single file and no dependencies', () => {
			const file1 = { path: 'file1.md' };
			const caches = {
				'file1.md': {
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				},
			};

			mockMetadataCache.getCachedFiles.mockReturnValue(['file1.md']);
			mockMetadataCache.getFileCache.mockImplementation(
				(file) => caches[file],
			);
			mockMetadataCache.getCache.mockImplementation(
				(file) => caches[file],
			);
			mockMetadataCache.getFirstLinkpathDest.mockReturnValueOnce(file1)

			plugin.generate_snapshots();
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(1);
			expect(plugin.dependency_graph.get('file1.md')).toEqual([]);
		});

		it('should build graph with single dependency', () => {
			const file1 = { path: 'file1.md' };
			const file2 = { path: 'file2.md' };
			const caches = {
				'file1.md': {
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				},
				'file2.md': {
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: ['[[file1.md]]'],
					},
					frontmatterLinks: [
						{
							key: 'end_to_start',
							link: 'file1',
							original: '[[file1.md]]',
						},
					],
				},
			};

			mockMetadataCache.getCachedFiles.mockReturnValue([
				'file1.md',
				'file2.md',
			]);
			mockMetadataCache.getFileCache.mockImplementation(
				(file) => caches[file],
			);
			mockMetadataCache.getCache.mockImplementation(
				(file) => caches[file],
			);
			mockMetadataCache.getFirstLinkpathDest
				.mockReturnValueOnce(file1)
				.mockReturnValueOnce(file2);

			plugin.generate_snapshots();
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(2);
			expect(plugin.dependency_graph.get('file2.md')).toEqual([
				'file1.md',
			]);
		});

		it('should build graph with multiple dependencies', () => {
			const file1 = { path: 'file1.md' };
			const file2 = { path: 'file2.md' };
			const file3 = { path: 'file3.md' };
			const caches = {
				'file1.md': {
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				},
				'file2.md': {
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: ['[[file1.md]]', '[[file3.md]]'],
					},
					frontmatterLinks: [
						{
							key: 'end_to_start',
							link: 'file1',
							original: '[[file1.md]]',
						},
						{
							key: 'end_to_start',
							link: 'file3',
							original: '[[file3.md]]',
						},
					],
				},
				'file3.md': {
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 1,
						end_to_start: [],
					},
					frontmatterLinks: [],
				},
			};

			mockMetadataCache.getCachedFiles.mockReturnValue([
				'file1.md',
				'file2.md',
				'file3.md',
			]);
			mockMetadataCache.getFileCache.mockImplementation(
				(file) => caches[file],
			);
			mockMetadataCache.getCache.mockImplementation(
				(file) => caches[file],
			);
			mockMetadataCache.getFirstLinkpathDest
				.mockReturnValueOnce(file1)
				.mockReturnValueOnce(file3)
				.mockReturnValueOnce(file2);

			plugin.generate_snapshots();
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(3);
			expect(plugin.dependency_graph.get('file2.md')).toEqual([
				'file1.md',
				'file3.md',
			]);
		});

		it('should skip files with invalid frontmatter', () => {
			const file1 = { path: 'file1.md' };
			const caches = {
				'file1.md': {
					frontmatter: {
						start_date: '',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				},
			};

			mockMetadataCache.getCachedFiles.mockReturnValue(['file1.md']);
			mockMetadataCache.getFileCache.mockImplementation(
				(file) => caches[file.path],
			);
			mockMetadataCache.getCache.mockImplementation(
				(file) => caches[file.path],
			);

			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(0);
		});

		it('should skip files with missing frontmatter', () => {
			const file1 = { path: 'file1.md' };
			const caches = {
				'file1.md': null,
			};

			mockMetadataCache.getCachedFiles.mockReturnValue(['file1.md']);
			mockMetadataCache.getFileCache.mockImplementation(
				(file) => caches[file.path],
			);
			mockMetadataCache.getCache.mockImplementation(
				(file) => caches[file.path],
			);

			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(0);
		});
	});

	describe('build_dependents_graph', () => {
		it('should build empty graph when dependency graph is empty', () => {
			plugin.dependency_graph = new Map();
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(0);
		});

		it('should build graph with single dependent', () => {
			plugin.dependency_graph = new Map([['file2.md', ['file1.md']]]);
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(1);
			expect(plugin.dependents_graph.get('file1.md')).toEqual([
				'file2.md',
			]);
		});

		it('should build graph with multiple dependents', () => {
			plugin.dependency_graph = new Map([
				['file2.md', ['file1.md']],
				['file3.md', ['file1.md']],
				['file4.md', ['file2.md']],
			]);

			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(2);
			expect(plugin.dependents_graph.get('file1.md')).toEqual([
				'file2.md',
				'file3.md',
			]);
			expect(plugin.dependents_graph.get('file2.md')).toEqual([
				'file4.md',
			]);
		});

		it('should handle multiple dependencies for same file', () => {
			plugin.dependency_graph = new Map();
			plugin.dependency_graph.set('file3.md', ['file1.md', 'file2.md']);
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(2);
			expect(plugin.dependents_graph.get('file1.md')).toEqual([
				'file3.md',
			]);
			expect(plugin.dependents_graph.get('file2.md')).toEqual([
				'file3.md',
			]);
		});
	});
});

describe('DAG cycle detection', () => {
	let mockApp: any;
	let mockVault: any;
	let mockMetadataCache: any;
	let plugin = new ProjectDatesUpdate();

	beforeEach(() => {
		mockApp = {
			vault: {},
			metadataCache: {
				getCachedFiles: jest.fn(),
				getFileCache: jest.fn(),
				getFirstLinkpathDest: jest.fn(),
				getCache: jest.fn(),
			},
		};
		mockRefreshSidebar = jest.fn();
		mockNotice = jest.fn();

		plugin = new ProjectDatesUpdate();
		plugin.app = mockApp;
		plugin.dag_lock = false;
		plugin.dag_audit_results = [];
		plugin.refresh_sidebar = mockRefreshSidebar;
		plugin.notice = mockNotice;
	});

	it('should not raise error when graph is acyclical', () => {
		const files = [
			{ path: 'a.md' },
			{ path: 'b.md' },
			{ path: 'c.md' },
			{ path: 'd.md' },
		];
		const caches = {
			'a.md': {
				frontmatter: {
					start_date: '2023-01-01',
					end_date: '2023-01-05',
					duration_wd: 5,
					end_to_start: ['[[b.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'b.md' }],
			},
			'b.md': {
				frontmatter: {
					start_date: '2023-01-02',
					end_date: '2023-01-04',
					duration_wd: 3,
					end_to_start: ['[[c.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'c.md' }],
			},
			'c.md': {
				frontmatter: {
					start_date: '2023-01-03',
					end_date: '2023-01-04',
					duration_wd: 2,
					end_to_start: ['[[d.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'd.md' }],
			},
			'd.md': {
				frontmatter: {
					start_date: '2023-01-04',
					end_date: '2023-01-04',
					duration_wd: 1,
					end_to_start: [],
				},
				frontmatterLinks: [],
			},
		};

		mockApp.metadataCache.getCachedFiles.mockReturnValue([
			'a.md',
			'b.md',
			'c.md',
			'd.md',
		]);
		mockApp.metadataCache.getFileCache.mockImplementation(
			(file) => caches[file.path],
		);
		mockApp.metadataCache.getCache.mockImplementation(
			(file) => caches[file.path],
		);
		mockApp.metadataCache.getFirstLinkpathDest.mockImplementation(
			(link) => {
				return files.find((f) => f.path === link) || null;
			},
		);

		plugin.build_dependency_graph();
		const result = plugin.run_dag_test();
		expect(result).toBe(true);
		expect(plugin.dag_audit_results).toEqual([]);
	});

	it('should handle complex cyclic graph', () => {
		const files = [
			{ path: 'a.md' },
			{ path: 'b.md' },
			{ path: 'c.md' },
			{ path: 'd.md' },
		];
		const caches = {
			'a.md': {
				frontmatter: {
					start_date: '2023-01-01',
					end_date: '2023-01-05',
					duration_wd: 5,
					end_to_start: ['[[b.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'b.md' }],
			},
			'b.md': {
				frontmatter: {
					start_date: '2023-01-02',
					end_date: '2023-01-04',
					duration_wd: 3,
					end_to_start: ['[[c.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'c.md' }],
			},
			'c.md': {
				frontmatter: {
					start_date: '2023-01-03',
					end_date: '2023-01-04',
					duration_wd: 2,
					end_to_start: ['[[d.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'd.md' }],
			},
			'd.md': {
				frontmatter: {
					start_date: '2023-01-04',
					end_date: '2023-01-04',
					duration_wd: 1,
					end_to_start: ['[[a.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'a.md' }],
			},
		};

		mockApp.metadataCache.getCachedFiles.mockReturnValue([
			'a.md',
			'b.md',
			'c.md',
			'd.md',
		]);
		mockApp.metadataCache.getFileCache.mockImplementation(
			(file) => caches[file.path],
		);
		mockApp.metadataCache.getCache.mockImplementation(
			(file) => caches[file],
		);
		mockApp.metadataCache.getFirstLinkpathDest.mockImplementation(
			(link) => {
				return files.find((f) => f.path === link) || null;
			},
		);

		plugin.generate_snapshots();
		plugin.build_dependency_graph();
		const result = plugin.run_dag_test();
		expect(result).toBe(false);
		expect(plugin.dag_audit_results).toEqual([
			'a.md > b.md > c.md > d.md > a.md',
		]);
	});
});

export {};
